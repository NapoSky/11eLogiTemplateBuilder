import type { MaterialCost, WikiCatalog, WikiCatalogItem, WikiMpfRecipe } from './wikiCatalog';
import type { ProductionRecipe } from './productionData';
import { normalizeGameName } from './gameData.ts';

type Fields = Record<string, string>;
export interface WikiUpdateChange {
  name: string;
  type: 'added' | 'removed' | 'changed';
  fields: Array<{ property: string; before: string; after: string }>;
}
export interface WikiUpdateSection {
  title: string;
  changes: WikiUpdateChange[];
  metadata?: boolean;
}
export interface WikiUpdateReport {
  beforeDate: string;
  afterDate: string;
  sections: WikiUpdateSection[];
}

const compare = (a: string, b: string) => a.localeCompare(b, 'en');
const unknown = 'Unknown';
const value = (input: string | number | null | undefined) => input == null ? unknown : String(input);
const cost = (input: MaterialCost) => Object.entries(input).sort(([a], [b]) => compare(a, b))
  .map(([material, amount]) => `${amount} ${{ bmat: 'Bmats', rmat: 'Rmats', emat: 'Emats', hemat: 'HEmats' }[material] ?? material}`).join(', ');
const factions = (input: WikiCatalogItem) => input.factions?.slice().sort(compare).join(', ') || unknown;
const category = (input: WikiMpfRecipe) => value(input.productionCategory === 'Resources' ? 'Supplies' : input.productionCategory);

function change(name: string, before: Fields | undefined, after: Fields | undefined): WikiUpdateChange | null {
  const properties = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  const fields = properties.filter(property => before?.[property] !== after?.[property])
    .map(property => ({ property, before: before?.[property] ?? '—', after: after?.[property] ?? '—' }));
  return fields.length ? { name, type: !before ? 'added' : !after ? 'removed' : 'changed', fields } : null;
}

/** Match exact identities first, then an unambiguous rename on the same page/codename. */
function pair<T>(before: T[], after: T[], exact: (item: T) => string, identities: Array<(item: T) => string>): Array<[T | undefined, T | undefined]> {
  const remaining = new Set(after);
  const pairs: Array<[T | undefined, T | undefined]> = [];
  let unmatched: T[] = [];
  for (const old of before) {
    const matches = [...remaining].filter(item => exact(old) === exact(item));
    if (matches.length === 1) {
      remaining.delete(matches[0]);
      pairs.push([old, matches[0]]);
    } else unmatched.push(old);
  }
  for (const identity of identities) {
    const pending: T[] = [];
    for (const old of unmatched) {
      const matches = [...remaining].filter(item => identity(old) === identity(item));
      if (matches.length === 1 && unmatched.filter(item => identity(item) === identity(old)).length === 1) {
        remaining.delete(matches[0]);
        pairs.push([old, matches[0]]);
      } else pending.push(old);
    }
    unmatched = pending;
  }
  pairs.push(...unmatched.map(item => [item, undefined] as [T, undefined]));
  return [...pairs, ...[...remaining].map(item => [undefined, item] as [undefined, T])];
}

function mpf(item: WikiCatalogItem | undefined): Fields | undefined {
  const recipe = item?.mpf;
  return item && recipe ? {
    'Cost per crate (before MPF discounts)': cost(recipe.baseCostPerCrate),
    'Units per crate': value(recipe.unitsPerCrate), 'Max crates per order': value(recipe.maxCratesPerOrder),
    Category: category(recipe), Factions: factions(item), Source: recipe.source,
    'Source cost basis': recipe.sourceBasis,
  } : undefined;
}

function factory(item: WikiCatalogItem | undefined): Fields | undefined {
  const recipe = item?.factory;
  return recipe ? {
    'Cost per crate': cost(recipe.baseCostPerCrate), 'Units per crate': value(recipe.unitsPerCrate),
    'Max crates per order': value(recipe.maxCratesPerOrder),
  } : undefined;
}

function production(recipe: ProductionRecipe | undefined): Fields | undefined {
  if (!recipe) return undefined;
  const output = recipe.output;
  return {
    Inputs: recipe.inputs.map(input => input.kind === 'crate'
      ? `${input.amount} crate(s) of ${input.name}${input.crateCapacity ? ` (${input.crateCapacity} per crate)` : ''}`
      : `${input.amount}${input.unit ? ` ${input.unit}` : ''} ${input.name}${input.kind === 'vehicle' ? ' (base vehicle)' : input.kind === 'part' ? ' (part)' : ''}`).sort(compare).join('; ') || 'None',
    Output: `${output.amount}${output.high === undefined ? '' : `–${output.high}`} ${output.unit ?? (output.crated ? 'crate(s)' : 'unit(s)')}`,
    Packaging: output.crated ? 'Crated' : 'Uncrated',
    'Crate capacity': value(output.crateCapacity),
    'Power (MW)': value(recipe.power),
    Byproducts: recipe.byproducts?.map(item => `${item.amount} ${item.unit ?? 'unit(s)'} of ${item.name}`).sort(compare).join('; ') || 'None',
    Category: recipe.category ?? 'None', Status: recipe.status ?? 'None',
  };
}

function metadata(item: WikiCatalogItem | undefined): Fields | undefined {
  return item ? {
    Name: item.name, Kind: item.kind, Factions: factions(item),
    'Declared units per crate': value(item.declaredCrateCapacity), Unit: value(item.unit),
    Image: value(item.image), 'Image override': value(item.imageOverride),
    Status: value(item.status), Codename: value(item.codename), 'Wiki page': item.pageName,
    'Wiki MPF category': item.mpf ? value(item.mpf.productionCategory) : 'Not MPF eligible',
  } : undefined;
}

/** Semantic comparison: collection dates, Cargo IDs and row/input/property order are ignored. */
export function compareWikiCatalogs(before: WikiCatalog, after: WikiCatalog): WikiUpdateReport {
  const sections: WikiUpdateSection[] = [
    { title: 'MPF recipes', changes: [] }, { title: 'Factory recipes', changes: [] },
    { title: 'Other production recipes (including Facilities)', changes: [] },
    { title: 'Equipment and wiki metadata', changes: [], metadata: true },
    { title: 'Local icon bindings', changes: [], metadata: true },
  ];
  const add = (section: number, entry: WikiUpdateChange | null) => { if (entry) sections[section].changes.push(entry); };
  const identity = (item: WikiCatalogItem) => JSON.stringify([item.kind, item.pageId, item.codename]);
  for (const [old, current] of pair(before.items, after.items, item => item.sourceKey, [
    identity, item => JSON.stringify([item.kind, item.pageId, item.name]),
    item => JSON.stringify([item.kind, item.pageId]),
  ])) {
    const name = normalizeGameName(current?.name ?? old!.name);
    add(0, change(name, mpf(old), mpf(current)));
    add(1, change(name, factory(old), factory(current)));
    add(3, change(name, metadata(old), metadata(current)));
    const recipeKey = (recipe: ProductionRecipe) => JSON.stringify([recipe.source, recipe.rank, recipe.category ?? '']);
    for (const [oldRecipe, newRecipe] of pair(old?.production ?? [], current?.production ?? [], recipeKey,
      [recipe => JSON.stringify([recipe.source, recipe.rank])])) {
      const recipe = newRecipe ?? oldRecipe!;
      const label = `${name} — ${recipe.source}${recipe.category ? ` / ${recipe.category}` : ''} / recipe ${recipe.rank}`;
      add(2, change(label, production(oldRecipe), production(newRecipe)));
    }
  }
  const bindingFields = (catalog: WikiCatalog, filename: string): Fields | undefined => {
    const asset = catalog.assets.find(item => item.iconFilename === filename);
    return asset ? {
      Equipment: catalog.items.find(item => item.sourceKey === asset.itemSourceKey)?.name ?? asset.annotation?.displayName ?? 'Unresolved',
      Match: asset.match,
      Candidates: asset.candidateSourceKeys.map(key => catalog.items.find(item => item.sourceKey === key)?.name ?? key).sort(compare).join(', ') || 'None',
    } : undefined;
  };
  for (const filename of new Set([...before.assets, ...after.assets].map(asset => asset.iconFilename))) {
    add(4, change(filename, bindingFields(before, filename), bindingFields(after, filename)));
  }
  sections.forEach(section => section.changes.sort((a, b) => compare(a.name, b.name) || compare(a.type, b.type) || compare(JSON.stringify(a.fields), JSON.stringify(b.fields))));
  return { beforeDate: before.capturedOn, afterDate: after.capturedOn, sections };
}

/** Wiki text is untrusted: prevent tables, mentions, images or HTML from altering the report. */
function markdown(input: string, limit: number): string {
  const text = input.length > limit ? `${input.slice(0, limit)}… [shortened]` : input;
  // Encode Markdown punctuation and backslashes together: no input character can
  // cancel another escape, and generated entities are not escaped a second time.
  return text.replace(/[&<>\\|@`\[\]*_!]/g, character => {
    if (character === '&') return '&amp;';
    if (character === '<') return '&lt;';
    if (character === '>') return '&gt;';
    return `&#${character.charCodeAt(0)};`;
  }).replace(/[\r\n]+/g, ' ');
}

export function renderWikiUpdateReport(report: WikiUpdateReport, options: { maxRows?: number; maxCellLength?: number; runUrl?: string } = {}): string {
  const maxRows = options.maxRows ?? Infinity;
  const cell = (text: string) => markdown(text, options.maxCellLength ?? Infinity);
  const output = [
    '# Foxhole wiki data update', '',
    `Accepted snapshot: **${cell(report.beforeDate)}** → proposed snapshot: **${cell(report.afterDate)}**.`, '',
    '| Area | Added | Modified | Removed |', '| --- | ---: | ---: | ---: |',
    ...report.sections.map(section => `| ${section.title} | ${section.changes.filter(c => c.type === 'added').length} | ${section.changes.filter(c => c.type === 'changed').length} | ${section.changes.filter(c => c.type === 'removed').length} |`), '',
    'Counts refer to wiki equipment records or recipes, not JSON lines. Costs are per crate before MPF discounts where indicated.', '',
  ];
  for (const section of report.sections) {
    if (section.metadata) output.push('<details>', `<summary>${section.title} (${section.changes.length} affected entries)</summary>`, '');
    else output.push(`## ${section.title}`, '');
    const rows = section.changes.flatMap(entry => entry.type === 'changed'
      ? entry.fields.map(field => `| ${cell(entry.name)} | ${cell(field.property)} | ${cell(field.before)} | ${cell(field.after)} |`)
      : [`| ${cell(entry.name)} | ${entry.type === 'added' ? 'Added' : 'Removed'} | ${entry.type === 'removed' ? entry.fields.map(field => `${cell(field.property)}: ${cell(field.before)}`).join('<br>') : '—'} | ${entry.type === 'added' ? entry.fields.map(field => `${cell(field.property)}: ${cell(field.after)}`).join('<br>') : '—'} |`]);
    if (!rows.length) output.push('No changes.', '');
    else {
      output.push('| Equipment / recipe | Property | Before | After |', '| --- | --- | --- | --- |', ...rows.slice(0, maxRows), '');
      if (rows.length > maxRows) output.push(`Showing ${maxRows} of ${rows.length} rows. See the complete report in the workflow artifact.`, '');
    }
    if (section.metadata) output.push('</details>', '');
  }
  output.push('Collection timestamps, Cargo row IDs and ordering changes are omitted.', '',
    'The workflow runs the test suite and production build before proposing the update.', '',
    options.runUrl ? `[Workflow checks and complete report artifact](${options.runUrl}).` : 'The complete Markdown report is included in the wiki-data-comparison workflow artifact.', '',
    'Data provenance: [Foxhole Wiki](https://foxhole.wiki.gg) (CC BY-NC-SA 4.0).', '');
  return output.join('\n');
}

/** Keep the PR below GitHub's body limit; the artifact always retains the full report. */
export function renderWikiUpdatePrBody(report: WikiUpdateReport, runUrl?: string): string {
  const complete = renderWikiUpdateReport(report, { runUrl });
  if (complete.length <= 60_000) return complete;
  let maxRows = 50;
  let body: string;
  do {
    body = renderWikiUpdateReport(report, { maxRows, maxCellLength: 300, runUrl });
    maxRows = Math.floor(maxRows / 2);
  } while (body.length > 60_000 && maxRows > 0);
  return body.length <= 60_000 ? body : renderWikiUpdateReport(report, { maxRows: 0, maxCellLength: 300, runUrl });
}
