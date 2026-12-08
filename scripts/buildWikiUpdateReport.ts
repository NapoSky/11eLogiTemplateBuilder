import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWikiCatalog } from '../src/services/wikiCatalog.ts';
import { compareWikiCatalogs, renderWikiUpdateReport, renderWikiUpdatePrBody } from '../src/services/wikiUpdateReport.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const options: Record<string, string> = {};
for (let i = 0; i < args.length; i += 2) {
  if (!['--base', '--head', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--') || options[args[i]]) {
    throw new Error('Usage: buildWikiUpdateReport.ts --base <snapshot> [--head <snapshot>] [--output <directory>]');
  }
  options[args[i]] = args[i + 1];
}
if (!options['--base']) throw new Error('A base snapshot is required (--base).');
const output = resolve(options['--output'] ?? resolve(root, 'data/wiki-preview'));
if (['public', 'scripts/data'].some(path => output === resolve(root, path) || output.startsWith(`${resolve(root, path)}/`))) {
  throw new Error('Report output must not overwrite application data or source snapshots');
}
const json = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const [before, after, mapping, compatibility] = await Promise.all([
  json(resolve(options['--base'])), json(resolve(options['--head'] ?? resolve(root, 'scripts/data/wiki.snapshot.json'))),
  json(resolve(root, 'scripts/data/iconMapping.legacy.json')), json(resolve(root, 'scripts/data/wiki.compatibility.json')),
]);
const catalog = (snapshot: unknown) => buildWikiCatalog(snapshot, mapping, compatibility.assetOverrides, compatibility.assetAnnotations);
const report = compareWikiCatalogs(catalog(before), catalog(after));
const runUrl = process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
  ? `${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : undefined;
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'update.md'), renderWikiUpdateReport(report, { runUrl }));
await writeFile(resolve(output, 'pr-body.md'), renderWikiUpdatePrBody(report, runUrl));
console.log(`Wiki update report: ${resolve(output, 'update.md')}`);
