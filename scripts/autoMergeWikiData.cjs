/* Runs only from trusted main code. Pull request contents are never executed here. */
const BRANCH = 'chore/wiki-data-update';
const VALIDATION = 'wiki-data/validated';
const DATA_FILES = new Set([
  'scripts/data/wiki.snapshot.json', 'public/mpfData.json', 'public/iconMapping.json',
  'public/itemData.json', 'public/facilitiesData.json',
]);
const REQUIRED_CHECKS = [
  ['test', 'github-actions'], ['build', 'github-actions'], ['lint', 'github-actions'],
  ['Analyze (actions)', 'github-actions'], ['Analyze (javascript-typescript)', 'github-actions'],
  ['CodeQL', 'github-advanced-security'],
];
const REQUIRED_WORKFLOWS = ['.github/workflows/test.yml', 'dynamic/github-code-scanning/codeql'];
const pathOf = run => (run.path ?? '').split('@')[0];
const latest = (entries, key, order = (a, b) => a.id - b.id) => [...entries.reduce((map, entry) => {
  const identity = key(entry);
  if (!map.has(identity) || order(map.get(identity), entry) < 0) map.set(identity, entry);
  return map;
}, new Map()).values()];
// Re-running an older workflow keeps its run ID but starts a new attempt.
const latestRuns = entries => latest(entries, run => run.workflow_id, (a, b) =>
  (Date.parse(a.run_started_at || a.created_at) || 0) - (Date.parse(b.run_started_at || b.created_at) || 0) || a.id - b.id);

function eligibility(pr, files, repository) {
  if (pr.state !== 'open' || pr.draft || pr.user?.login !== 'github-actions[bot]' || pr.user?.type !== 'Bot' ||
      pr.head?.ref !== BRANCH || pr.base?.ref !== 'main' || pr.head?.repo?.full_name !== repository || pr.base?.repo?.full_name !== repository) {
    return 'Not an open, non-draft wiki bot PR in this repository';
  }
  if (pr.labels?.some(label => ['no-automerge', 'do-not-merge', 'manual-review'].includes(label.name))) return 'Manual review requested by label';
  if (!files.length || files.length !== pr.changed_files || files.some(file => !DATA_FILES.has(file.filename) || file.status !== 'modified' || file.previous_filename)) {
    return 'Changes are not exclusively modifications to the five generated wiki datasets';
  }
  return null;
}

function checksBlocker(snapshot) {
  const { pr, baseSha, comparison, checks, statuses, runs, reviews } = snapshot;
  if (pr.base.sha !== baseSha || comparison.behind_by !== 0 || !Number.isInteger(comparison.ahead_by) || comparison.ahead_by < 1) return 'PR must be refreshed against current main';
  if (pr.mergeable !== true || !['clean', 'blocked'].includes(pr.mergeable_state)) return 'Mergeability is not confirmed';
  const reviewerStates = new Map();
  for (const review of reviews.slice().sort((a, b) => a.id - b.id)) {
    if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED', 'PENDING'].includes(review.state)) reviewerStates.set(review.user.login, review.state);
  }
  if ([...reviewerStates.values()].some(state => state === 'CHANGES_REQUESTED' || state === 'PENDING')) return 'A review is pending or requests changes';
  const currentChecks = latest(checks, check => `${check.app?.id}:${check.name}`);
  for (const [name, app] of REQUIRED_CHECKS) {
    if (!currentChecks.some(check => check.name === name && check.app?.slug === app && check.head_sha === pr.head.sha && check.status === 'completed' && check.conclusion === 'success')) {
      return `Required successful check missing: ${name} (${app})`;
    }
  }
  if (currentChecks.some(check => check.head_sha !== pr.head.sha || check.status !== 'completed' || check.conclusion !== 'success')) return 'A check is pending, failed, cancelled or skipped';
  const currentStatuses = latest(statuses, status => status.context);
  if (!currentStatuses.some(status => status.context === VALIDATION && status.state === 'success' && status.creator?.login === 'github-actions[bot]')) return 'Trusted wiki validation is missing';
  if (currentStatuses.some(status => status.state !== 'success')) return 'A commit status is not successful';
  const applicableRuns = runs.filter(run => pathOf(run) !== '.github/workflows/wiki-automerge.yml');
  if (applicableRuns.some(run => run.status !== 'completed')) return 'A workflow is still pending';
  const currentRuns = latestRuns(applicableRuns);
  for (const path of REQUIRED_WORKFLOWS) {
    if (!currentRuns.some(run => pathOf(run) === path && run.head_sha === pr.head.sha && run.status === 'completed' && run.conclusion === 'success')) return `Required workflow not successful: ${path}`;
  }
  if (currentRuns.some(run => run.head_sha !== pr.head.sha || run.status !== 'completed' || run.conclusion !== 'success')) return 'A workflow is pending or not successful';
  return null;
}

async function run({ github, writer = github, context, core, dryRun = true }) {
  const repo = context.repo;
  const repository = `${repo.owner}/${repo.repo}`;
  const results = [];
  const record = (pr, action, reason) => {
    const result = { pr: pr.number, action, reason };
    results.push(result);
    core.info(JSON.stringify(result));
  };
  const candidates = await github.paginate(github.rest.pulls.list, { ...repo, state: 'open', base: 'main', head: `${repo.owner}:${BRANCH}`, per_page: 100 });
  for (const candidate of candidates) {
    const getPr = async () => (await github.rest.pulls.get({ ...repo, pull_number: candidate.number })).data;
    let pr = await getPr();
    const files = await github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number: pr.number, per_page: 100 });
    const excluded = eligibility(pr, files, repository);
    if (excluded) { record(pr, 'skip', excluded); continue; }
    const head = pr.head.sha;
    const baseSha = (await github.rest.git.getRef({ ...repo, ref: 'heads/main' })).data.object.sha;
    const statuses = await github.paginate(github.rest.repos.listCommitStatusesForRef, { ...repo, ref: head, per_page: 100 });
    const validation = latest(statuses, status => status.context).find(status => status.context === VALIDATION);
    const prefix = `${context.serverUrl || 'https://github.com'}/${repository}/actions/runs/`;
    const runId = validation?.target_url?.startsWith(prefix) ? validation.target_url.slice(prefix.length) : '';
    if (!validation || validation.state !== 'success' || validation.creator?.login !== 'github-actions[bot]' || !/^\d+$/.test(runId)) {
      record(pr, 'wait', 'No trusted wiki validation for this exact commit'); continue;
    }
    const sourceRun = (await github.rest.actions.getWorkflowRun({ ...repo, run_id: Number(runId) })).data;
    if (pathOf(sourceRun) !== '.github/workflows/wiki-data.yml' || sourceRun.head_branch !== 'main' ||
        sourceRun.head_sha !== baseSha || sourceRun.status !== 'completed' || sourceRun.conclusion !== 'success' ||
        !['schedule', 'workflow_dispatch'].includes(sourceRun.event)) {
      record(pr, 'wait', 'Wiki validation must succeed against current main'); continue;
    }
    const comparison = (await github.rest.repos.compareCommitsWithBasehead({ ...repo, basehead: `${baseSha}...${head}` })).data;
    if (pr.base.sha !== baseSha || comparison.behind_by !== 0) { record(pr, 'wait', 'PR must be regenerated against current main'); continue; }
    const runs = await github.paginate(github.rest.actions.listWorkflowRunsForRepo, { ...repo, head_sha: head, per_page: 100 });
    const approvals = latestRuns(runs).filter(entry =>
      pathOf(entry) === '.github/workflows/test.yml' && entry.event === 'pull_request' &&
      entry.head_sha === head && entry.head_branch === BRANCH && entry.repository?.full_name === repository &&
      entry.pull_requests?.some(pull => pull.number === pr.number) &&
      (entry.status === 'action_required' || entry.status === 'waiting' || entry.conclusion === 'action_required'));
    if (approvals.length) {
      pr = await getPr();
      if (pr.head.sha !== head || pr.base.sha !== baseSha || eligibility(pr, files, repository) ||
          (await github.rest.git.getRef({ ...repo, ref: 'heads/main' })).data.object.sha !== baseSha) {
        record(pr, 'wait', 'Head or base changed before workflow approval'); continue;
      }
      for (const approval of approvals) {
        if (!dryRun) await writer.rest.actions.approveWorkflowRun({ ...repo, run_id: approval.id });
      }
      record(pr, dryRun ? 'would-approve-workflows' : 'approved-workflows', 'Wait for CI completion before considering merge');
      continue;
    }
    const loadChecks = async currentPr => {
      const [checks, currentStatuses, currentRuns, reviews] = await Promise.all([
        github.paginate(github.rest.checks.listForRef, { ...repo, ref: head, filter: 'latest', per_page: 100 }),
        github.paginate(github.rest.repos.listCommitStatusesForRef, { ...repo, ref: head, per_page: 100 }),
        github.paginate(github.rest.actions.listWorkflowRunsForRepo, { ...repo, head_sha: head, per_page: 100 }),
        github.paginate(github.rest.pulls.listReviews, { ...repo, pull_number: pr.number, per_page: 100 }),
      ]);
      return { pr: currentPr, baseSha, comparison, checks, statuses: currentStatuses, runs: currentRuns, reviews };
    };
    let snapshot = await loadChecks(pr);
    let blocker = checksBlocker(snapshot);
    if (blocker) { record(pr, 'wait', blocker); continue; }
    if (dryRun) { record(pr, 'would-merge', 'All checks are successful on the validated wiki commit'); continue; }
    // Re-fetch metadata, files and checks immediately before either approval or merge.
    pr = await getPr();
    const refreshedFiles = await github.paginate(github.rest.pulls.listFiles, { ...repo, pull_number: pr.number, per_page: 100 });
    if (pr.head.sha !== head || pr.base.sha !== baseSha || eligibility(pr, refreshedFiles, repository) ||
        (await github.rest.git.getRef({ ...repo, ref: 'heads/main' })).data.object.sha !== baseSha) {
      record(pr, 'wait', 'Head, base or scope changed before merge'); continue;
    }
    snapshot = await loadChecks(pr);
    blocker = checksBlocker(snapshot);
    if (blocker) { record(pr, 'wait', blocker); continue; }
    const reviewer = (await writer.rest.users.getAuthenticated()).data.login;
    if (reviewer === pr.user.login) throw new Error('WIKI_AUTOMERGE_TOKEN must belong to an identity different from the wiki PR author.');
    const approval = latest(snapshot.reviews.filter(review => review.state !== 'COMMENTED'), review => review.user.login)
      .find(review => review.user.login === reviewer);
    if (approval?.state !== 'APPROVED' || approval.commit_id !== head) {
      await writer.rest.pulls.createReview({ ...repo, pull_number: pr.number, commit_id: head, event: 'APPROVE',
        body: 'Validated wiki data only; all CI, build, type checks and CodeQL checks succeeded on this commit.' });
    }
    // A reviewer or workflow can change state while the approval request is being processed.
    pr = await getPr();
    snapshot = await loadChecks(pr);
    blocker = checksBlocker(snapshot);
    const finalValidation = (await github.rest.actions.getWorkflowRun({ ...repo, run_id: Number(runId) })).data;
    if (pr.head.sha !== head || eligibility(pr, refreshedFiles, repository) ||
        (await github.rest.git.getRef({ ...repo, ref: 'heads/main' })).data.object.sha !== baseSha ||
        finalValidation.status !== 'completed' || finalValidation.conclusion !== 'success' || finalValidation.head_sha !== baseSha || blocker) {
      record(pr, 'wait', blocker || 'Head, base, scope or wiki validation changed after approval'); continue;
    }
    if (pr.mergeable_state !== 'clean') {
      record(pr, 'wait', 'GitHub branch protections have not cleared after review'); continue;
    }
    const merged = (await writer.rest.pulls.merge({ ...repo, pull_number: pr.number, sha: head, merge_method: 'squash',
      commit_title: `chore(data): update Foxhole wiki snapshot (#${pr.number})` })).data;
    if (!merged.merged) throw new Error(`Wiki PR merge refused: ${merged.message}`);
    record(pr, 'merged', `Verified commit ${head}; merge commit ${merged.sha}`);
    break;
  }
  if (core.summary) {
    await core.summary.addHeading('Wiki data auto-merge').addRaw(dryRun ? 'Read-only mode.\n\n' : 'Live mode.\n\n')
      .addTable([['PR', 'Action', 'Reason'], ...results.map(result => [String(result.pr), result.action, result.reason])])
      .addRaw(results.length ? '' : 'No open wiki data PR.').write();
  }
  return results;
}

module.exports = { run, eligibility, checksBlocker, VALIDATION };
