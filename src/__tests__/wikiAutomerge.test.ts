const { run, eligibility, checksBlocker, VALIDATION } = require('../../scripts/autoMergeWikiData.cjs');

const repository = 'NapoSky/11eLogiTemplateBuilder';
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const head = 'a'.repeat(40), base = 'b'.repeat(40);
const pr = () => ({
  number: 23, state: 'open', draft: false, user: { login: 'github-actions[bot]', type: 'Bot' },
  head: { sha: head, ref: 'chore/wiki-data-update', repo: { full_name: repository } },
  base: { sha: base, ref: 'main', repo: { full_name: repository } },
  changed_files: 1, labels: [] as Array<{ name: string }>, mergeable: true, mergeable_state: 'blocked',
});
const sourceRun = () => ({ id: 100, path: '.github/workflows/wiki-data.yml', head_sha: base, head_branch: 'main', event: 'schedule', status: 'completed', conclusion: 'success' });
const fixture = () => ({
  pr: pr(), files: [{ filename: 'scripts/data/wiki.snapshot.json', status: 'modified' }], baseSha: base,
  comparison: { ahead_by: 1, behind_by: 0 },
  checks: ['test', 'build', 'lint', 'Analyze (actions)', 'Analyze (javascript-typescript)', 'CodeQL'].map((name, id) => ({
    id: id + 1, name, head_sha: head, status: 'completed', conclusion: 'success',
    app: { id: name === 'CodeQL' ? 57789 : 15368, slug: name === 'CodeQL' ? 'github-advanced-security' : 'github-actions' },
  })),
  statuses: [{ id: 1, context: VALIDATION, state: 'success', creator: { login: 'github-actions[bot]' }, target_url: `https://github.com/${repository}/actions/runs/100` }],
  runs: [
    { id: 200, workflow_id: 1, path: '.github/workflows/test.yml', head_sha: head, status: 'completed', conclusion: 'success', head_branch: 'chore/wiki-data-update', event: 'pull_request', repository: { full_name: repository }, pull_requests: [{ number: 23 }] },
    { id: 201, workflow_id: 2, path: 'dynamic/github-code-scanning/codeql', head_sha: head, status: 'completed', conclusion: 'success' },
  ],
  reviews: [] as Array<{ id: number; user: { login: string }; state: string; commit_id?: string }>,
});

function client(data = fixture()) {
  const methods = {
    pulls: {
      list: jest.fn(), listFiles: jest.fn(), listReviews: jest.fn(),
      get: jest.fn(async () => ({ data: clone(data.pr) })),
      createReview: jest.fn(async () => { data.pr.mergeable_state = 'clean'; return { data: {} }; }),
      merge: jest.fn(async () => ({ data: { merged: true, sha: 'c'.repeat(40) } })),
    },
    git: { getRef: jest.fn(async () => ({ data: { object: { sha: data.baseSha } } })) },
    repos: { listCommitStatusesForRef: jest.fn(), compareCommitsWithBasehead: jest.fn(async () => ({ data: clone(data.comparison) })) },
    checks: { listForRef: jest.fn() },
    actions: { listWorkflowRunsForRepo: jest.fn(), getWorkflowRun: jest.fn(async () => ({ data: sourceRun() })), approveWorkflowRun: jest.fn(async () => ({})) },
    users: { getAuthenticated: jest.fn(async () => ({ data: { login: 'NapoSky' } })) },
  };
  const github = { rest: methods, paginate: jest.fn(async (method: unknown) => {
    if (method === methods.pulls.list) return [clone(data.pr)];
    if (method === methods.pulls.listFiles) return clone(data.files);
    if (method === methods.pulls.listReviews) return clone(data.reviews);
    if (method === methods.repos.listCommitStatusesForRef) return clone(data.statuses);
    if (method === methods.checks.listForRef) return clone(data.checks);
    if (method === methods.actions.listWorkflowRunsForRepo) return clone(data.runs);
    throw new Error('Unexpected paginated request');
  }) };
  return { github, methods, args: { github, context: { repo: { owner: 'NapoSky', repo: '11eLogiTemplateBuilder' }, serverUrl: 'https://github.com' }, core: { info: jest.fn() }, dryRun: false } };
}

test('only accepts generated JSON modifications in an open, same-repository wiki bot PR', () => {
  const data = fixture();
  expect(eligibility(data.pr, data.files, repository)).toBeNull();
  const variants = [
    { ...data.pr, draft: true }, { ...data.pr, state: 'closed' },
    { ...data.pr, user: { login: 'NapoSky', type: 'User' } },
    { ...data.pr, head: { ...data.pr.head, ref: 'other' } },
    { ...data.pr, head: { ...data.pr.head, repo: { full_name: 'other/fork' } } },
    { ...data.pr, base: { ...data.pr.base, ref: 'develop' } },
    { ...data.pr, changed_files: 2 }, { ...data.pr, labels: [{ name: 'no-automerge' }] },
  ];
  for (const variant of variants) expect(eligibility(variant, data.files, repository)).toBeTruthy();
  for (const file of [
    { filename: 'package.json', status: 'modified' }, { ...data.files[0], status: 'removed' },
    { ...data.files[0], status: 'added' }, { ...data.files[0], previous_filename: 'src/main.ts' },
  ]) expect(eligibility(data.pr, [file], repository)).toBeTruthy();
  expect(eligibility(data.pr, [], repository)).toBeTruthy();
});

test.each(['queued', 'in_progress', 'failure', 'cancelled', 'skipped', 'neutral', 'timed_out', 'action_required'])('blocks non-successful checks: %s', conclusion => {
  const data = fixture(); data.checks[0].conclusion = conclusion;
  expect(checksBlocker(data)).toBeTruthy();
});

test('requires every named CI and CodeQL check from its expected provider on the exact commit', () => {
  const data = fixture(); expect(checksBlocker(data)).toBeNull();
  for (let i = 0; i < data.checks.length; i++) {
    const missing = clone(data); missing.checks.splice(i, 1);
    expect(checksBlocker(missing)).toBeTruthy();
  }
  data.checks[0].app.slug = 'other-app'; expect(checksBlocker(data)).toBeTruthy();
  data.checks[0].app.slug = 'github-actions'; data.checks[0].head_sha = 'old';
  expect(checksBlocker(data)).toBeTruthy();
});

test('new failed reruns supersede old successes and unrelated pending checks/statuses also block', () => {
  const data = fixture();
  data.runs.push({ ...data.runs[0], id: 999, status: 'in_progress', conclusion: '' });
  expect(checksBlocker(data)).toBeTruthy();
  data.runs.pop(); data.checks.push({ ...data.checks[0], id: 999, conclusion: 'failure' });
  expect(checksBlocker(data)).toBeTruthy();
  data.checks.pop(); data.checks.push({ ...data.checks[0], id: 999, name: 'Another security check', conclusion: 'skipped' });
  expect(checksBlocker(data)).toBeTruthy();
  data.checks.pop(); data.statuses.push({ ...data.statuses[0], id: 999, state: 'pending', context: 'external' });
  expect(checksBlocker(data)).toBeTruthy();
  data.statuses = []; expect(checksBlocker(data)).toBeTruthy();
});

test('a newer attempt of an older run still blocks despite a successful run with a higher ID', () => {
  const data = fixture();
  Object.assign(data.runs[0], { run_started_at: '2026-12-08T10:00:00Z' });
  data.runs.push({ ...data.runs[0], id: 100, run_started_at: '2026-12-08T12:00:00Z', conclusion: 'failure' } as never);
  expect(checksBlocker(data)).toBeTruthy();
  data.runs.pop();
  data.runs.push({ ...data.runs[0], id: 100, run_started_at: '2026-12-08T09:00:00Z', status: 'queued', conclusion: '' } as never);
  expect(checksBlocker(data)).toBeTruthy();
});

test('rejects stale bases, conflicts and outstanding reviews, while allowing a later approval to resolve a request', () => {
  const data = fixture(); data.comparison.behind_by = 1; expect(checksBlocker(data)).toBeTruthy();
  data.comparison.behind_by = 0; data.pr.mergeable_state = 'dirty'; expect(checksBlocker(data)).toBeTruthy();
  data.pr.mergeable_state = 'blocked';
  data.reviews.push({ id: 1, user: { login: 'reviewer' }, state: 'CHANGES_REQUESTED' });
  expect(checksBlocker(data)).toBeTruthy();
  data.reviews.push({ id: 2, user: { login: 'reviewer' }, state: 'COMMENTED' });
  expect(checksBlocker(data)).toBeTruthy();
  data.reviews.push({ id: 3, user: { login: 'reviewer' }, state: 'APPROVED' });
  expect(checksBlocker(data)).toBeNull();
});

test('approves and merges only after successful validated checks, with the expected SHA passed to the merge API', async () => {
  const { args, methods } = client();
  expect(await run(args)).toEqual([expect.objectContaining({ action: 'merged' })]);
  expect(methods.pulls.createReview).toHaveBeenCalledWith(expect.objectContaining({ commit_id: head, event: 'APPROVE' }));
  expect(methods.pulls.merge).toHaveBeenCalledWith(expect.objectContaining({ sha: head, merge_method: 'squash' }));
  expect(methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
  expect(methods.pulls.get.mock.calls.length).toBeGreaterThanOrEqual(3);
});

test('dry-run mode never mutates workflows, reviews or merges', async () => {
  const { args, methods } = client(); args.dryRun = true;
  expect(await run(args)).toEqual([expect.objectContaining({ action: 'would-merge' })]);
  expect(methods.pulls.createReview).not.toHaveBeenCalled(); expect(methods.pulls.merge).not.toHaveBeenCalled();
  expect(methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
});

test('reads checks with the built-in token while using the personal token only for identity and writes', async () => {
  const reader = client(), writer = client();
  writer.methods.pulls.createReview.mockImplementation(async () => {
    reader.methods.pulls.get.mockResolvedValue({ data: { ...pr(), mergeable_state: 'clean' } });
    return { data: {} };
  });
  await run({ ...reader.args, writer: writer.github });
  expect(reader.methods.pulls.merge).not.toHaveBeenCalled();
  expect(reader.methods.pulls.createReview).not.toHaveBeenCalled();
  expect(reader.methods.users.getAuthenticated).not.toHaveBeenCalled();
  expect(writer.github.paginate).not.toHaveBeenCalled();
  expect(writer.methods.pulls.createReview).toHaveBeenCalled();
  expect(writer.methods.pulls.merge).toHaveBeenCalled();
});

test('authorizes only the waiting Tests CI run attached to the validated wiki head, and waits before merging', async () => {
  const data = fixture(); data.runs[0].status = 'completed'; data.runs[0].conclusion = 'action_required';
  const { args, methods } = client(data);
  expect(await run(args)).toEqual([expect.objectContaining({ action: 'approved-workflows' })]);
  expect(methods.actions.approveWorkflowRun).toHaveBeenCalledWith(expect.objectContaining({ run_id: 200 }));
  expect(methods.pulls.createReview).not.toHaveBeenCalled(); expect(methods.pulls.merge).not.toHaveBeenCalled();
  data.runs[0].pull_requests = [{ number: 999 }];
  const other = client(data); await run(other.args);
  expect(other.methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
});

test('waiting workflow approvals are also read-only in a dry run and refuse a changed head', async () => {
  const data = fixture(); data.runs[0].conclusion = 'action_required';
  const preview = client(data); preview.args.dryRun = true;
  expect(await run(preview.args)).toEqual([expect.objectContaining({ action: 'would-approve-workflows' })]);
  expect(preview.methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
  const changed = client(data);
  changed.methods.pulls.get.mockResolvedValueOnce({ data: clone(data.pr) })
    .mockResolvedValue({ data: { ...clone(data.pr), head: { ...data.pr.head, sha: 'new' } } });
  await run(changed.args); expect(changed.methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
});

test('does not execute a privileged operation for an out-of-scope PR even when every check succeeds', async () => {
  const data = fixture(); data.files[0].filename = 'scripts/autoMergeWikiData.cjs';
  const { args, methods } = client(data);
  expect(await run(args)).toEqual([expect.objectContaining({ action: 'skip' })]);
  expect(methods.actions.getWorkflowRun).not.toHaveBeenCalled();
  expect(methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
  expect(methods.pulls.createReview).not.toHaveBeenCalled(); expect(methods.pulls.merge).not.toHaveBeenCalled();
});

test('never approves a workflow or merges without trusted successful wiki validation on current main', async () => {
  for (const edit of [
    (data: ReturnType<typeof fixture>) => { data.statuses = []; },
    (data: ReturnType<typeof fixture>) => { data.statuses[0].creator.login = 'NapoSky'; },
    (data: ReturnType<typeof fixture>) => { data.statuses[0].target_url = 'https://evil.example/actions/runs/100'; },
  ]) {
    const data = fixture(); edit(data);
    const { args, methods } = client(data); await run(args);
    expect(methods.pulls.merge).not.toHaveBeenCalled(); expect(methods.actions.approveWorkflowRun).not.toHaveBeenCalled();
  }
  for (const override of [{ conclusion: 'failure' }, { head_sha: 'old' }, { path: '.github/workflows/other.yml' }, { event: 'pull_request' }]) {
    const { args, methods } = client(); methods.actions.getWorkflowRun.mockResolvedValue({ data: { ...sourceRun(), ...override } });
    await run(args); expect(methods.pulls.merge).not.toHaveBeenCalled();
  }
});

test.each(['head', 'base', 'scope', 'checks', 'label'])('revalidates %s immediately before approval or merge', async reason => {
  const data = fixture(); const { args, methods, github } = client(data);
  methods.pulls.get.mockImplementation(async () => {
    if (methods.pulls.get.mock.calls.length > 1) {
      if (reason === 'head') data.pr.head.sha = 'new';
      if (reason === 'base') data.baseSha = 'new';
      if (reason === 'scope') data.files[0].filename = 'package.json';
      if (reason === 'checks') data.checks[0].conclusion = 'failure';
      if (reason === 'label') data.pr.labels = [{ name: 'manual-review' }];
    }
    return { data: clone(data.pr) };
  });
  await run(args);
  expect(methods.pulls.merge).not.toHaveBeenCalled(); expect(methods.pulls.createReview).not.toHaveBeenCalled();
  expect(github.paginate).toHaveBeenCalled();
});

test('a change request arriving during automatic approval prevents merging', async () => {
  const data = fixture(); const { args, methods } = client(data);
  methods.pulls.createReview.mockImplementation(async () => {
    data.reviews.push({ id: 100, user: { login: 'reviewer' }, state: 'CHANGES_REQUESTED' });
    return { data: {} };
  });
  await run(args); expect(methods.pulls.merge).not.toHaveBeenCalled();
});

test('a head update during approval prevents merging, and a dismissed automation review is renewed', async () => {
  const data = fixture();
  data.reviews.push({ id: 1, user: { login: 'NapoSky' }, state: 'APPROVED', commit_id: head },
    { id: 2, user: { login: 'NapoSky' }, state: 'DISMISSED', commit_id: head });
  const { args, methods } = client(data);
  methods.pulls.createReview.mockImplementation(async () => { data.pr.head.sha = 'new'; return { data: {} }; });
  await run(args);
  expect(methods.pulls.createReview).toHaveBeenCalled(); expect(methods.pulls.merge).not.toHaveBeenCalled();
});

test('a rerun of wiki validation started during review prevents merging until validation succeeds again', async () => {
  const { args, methods } = client();
  methods.actions.getWorkflowRun.mockResolvedValueOnce({ data: sourceRun() })
    .mockResolvedValue({ data: { ...sourceRun(), status: 'in_progress', conclusion: '' } });
  await run(args); expect(methods.pulls.merge).not.toHaveBeenCalled();
});

test('does not bypass branch protection when GitHub still reports a blocked merge after approval', async () => {
  const { args, methods } = client();
  methods.pulls.createReview.mockImplementation(async () => ({ data: {} }));
  expect(await run(args)).toEqual([expect.objectContaining({ action: 'wait', reason: expect.stringContaining('branch protections') })]);
  expect(methods.pulls.merge).not.toHaveBeenCalled();
});

test('does not claim success if GitHub rejects the merge, and cannot self-approve with the creator identity', async () => {
  const rejected = client(); rejected.methods.pulls.merge.mockResolvedValue({ data: { merged: false, sha: '', message: 'Protected branch' } } as never);
  await expect(run(rejected.args)).rejects.toThrow('merge refused');
  const self = client(); self.methods.users.getAuthenticated.mockResolvedValue({ data: { login: 'github-actions[bot]' } });
  await expect(run(self.args)).rejects.toThrow('identity different');
  expect(self.methods.pulls.merge).not.toHaveBeenCalled();
});
