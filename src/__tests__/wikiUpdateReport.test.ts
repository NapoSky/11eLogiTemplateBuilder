import { readFileSync } from 'node:fs';
import { buildWikiCatalog } from '../services/wikiCatalog';
import type { WikiCatalog } from '../services/wikiCatalog';
import { compareWikiCatalogs, renderWikiUpdateReport, renderWikiUpdatePrBody } from '../services/wikiUpdateReport';

const snapshot = JSON.parse(readFileSync('src/__tests__/fixtures/wiki-core.snapshot.json', 'utf8'));
const original = buildWikiCatalog(snapshot, {});
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const maintenance = (catalog: WikiCatalog) => catalog.items.find(item => item.name === 'Maintenance Supplies')!;

test('ignores collection dates, Cargo row IDs, recipe input order and object key order', () => {
  const updated = clone(original);
  updated.capturedOn = '2099-01-01';
  updated.items.reverse();
  for (const item of updated.items) {
    item.production.reverse();
    for (const recipe of item.production) {
      recipe.inputs.reverse();
      recipe.byproducts?.reverse();
    }
    item.factions?.reverse();
    if (item.mpf) item.mpf.baseCostPerCrate = Object.fromEntries(Object.entries(item.mpf.baseCostPerCrate).reverse());
  }
  expect(compareWikiCatalogs(original, updated).sections.every(section => section.changes.length === 0)).toBe(true);
  const reordered = clone(snapshot);
  for (const rows of Object.values(reordered.tables) as Array<Array<Record<string, unknown>>>) {
    rows.reverse();
    rows.forEach((row, index) => { row._ID = index + 100_000; });
  }
  expect(compareWikiCatalogs(original, buildWikiCatalog(reordered, {})).sections.every(section => !section.changes.length)).toBe(true);
});

test('shows added and removed recipes with cost, packaging and capacity', () => {
  const updated = clone(original);
  const added = clone(maintenance(updated));
  added.sourceKey = 'item:999999:new'; added.pageId = 999999; added.name = 'New equipment';
  updated.items.push(added);
  maintenance(updated).mpf = null;
  const report = compareWikiCatalogs(original, updated);
  expect(report.sections[0].changes.map(item => [item.name, item.type])).toEqual([
    ['Maintenance Supplies', 'removed'], ['New equipment', 'added'],
  ]);
  const text = renderWikiUpdateReport(report);
  expect(text).toContain('250 Bmats');
  expect(text).toContain('Units per crate: 100');
  expect(text).toContain('| MPF recipes | 1 | 0 | 1 |');
  expect(text).toContain('Packaging: Uncrated');
});

test('reports individual cost, faction and Facilities input/output changes', () => {
  const updated = clone(original);
  const item = maintenance(updated);
  item.mpf!.baseCostPerCrate.bmat = 200;
  item.factory!.unitsPerCrate = 50;
  item.factions = ['warden'];
  item.production[0].inputs[0].amount = 180;
  item.production[0].output.crated = true;
  item.production[0].output.crateCapacity = 100;
  item.production[0].power = 6;
  const report = compareWikiCatalogs(original, updated);
  expect(report.sections[0].changes[0].fields).toContainEqual({
    property: 'Cost per crate (before MPF discounts)', before: '250 Bmats', after: '200 Bmats',
  });
  expect(report.sections[0].changes[0].fields).toContainEqual({ property: 'Factions', before: 'colonial, warden', after: 'warden' });
  expect(report.sections[1].changes[0].fields).toContainEqual({ property: 'Units per crate', before: '100', after: '50' });
  expect(report.sections[2].changes[0].fields).toEqual(expect.arrayContaining([
    { property: 'Inputs', before: '150 Salvage', after: '180 Salvage' },
    { property: 'Packaging', before: 'Uncrated', after: 'Crated' },
    { property: 'Power (MW)', before: 'Unknown', after: '6' },
  ]));
});

test('keeps the Resources to Supplies rename in metadata without inventing a changed MPF calculation', () => {
  const updated = clone(original);
  maintenance(updated).mpf!.productionCategory = 'Supplies';
  const report = compareWikiCatalogs(original, updated);
  expect(report.sections[0].changes).toEqual([]);
  expect(report.sections[3].changes[0].fields).toEqual([{ property: 'Wiki MPF category', before: 'Resources', after: 'Supplies' }]);
});

test('recognizes an unambiguous entity rename and a changed recipe category', () => {
  const updated = clone(original);
  const item = maintenance(updated);
  item.name = 'Renamed supplies'; item.sourceKey += ':renamed';
  item.production[0].category = 'New category';
  const report = compareWikiCatalogs(original, updated);
  expect(report.sections[3].changes).toHaveLength(1);
  expect(report.sections[3].changes[0]).toMatchObject({ type: 'changed', name: 'Renamed supplies' });
  expect(report.sections[2].changes).toHaveLength(1);
  expect(report.sections[2].changes[0].type).toBe('changed');
});

test('does not guess between ambiguous page variants', () => {
  const before = clone(original);
  before.items = [maintenance(before), { ...clone(maintenance(before)), sourceKey: 'variant', name: 'Variant' }];
  const after = clone(before);
  after.items[0].sourceKey = 'new1'; after.items[1].sourceKey = 'new2';
  after.items[0].name = 'Renamed 1'; after.items[1].name = 'Renamed 2';
  const changes = compareWikiCatalogs(before, after).sections[3].changes;
  expect(changes.filter(item => item.type === 'added')).toHaveLength(2);
  expect(changes.filter(item => item.type === 'removed')).toHaveLength(2);
});

test('reports a newly supplied codename as a field update rather than removal and addition', () => {
  const updated = clone(original);
  maintenance(updated).codename = 'NewCodename';
  maintenance(updated).sourceKey = 'item:3608:NewCodename:Maintenance Supplies';
  const report = compareWikiCatalogs(original, updated);
  expect(report.sections[0].changes).toEqual([]);
  expect(report.sections[3].changes).toHaveLength(1);
  expect(report.sections[3].changes[0]).toMatchObject({ type: 'changed', fields: [
    { property: 'Codename', before: 'MaintenanceSupplies', after: 'NewCodename' },
  ] });
});

test('escapes wiki HTML, mentions and Markdown and preserves the complete report when the PR is shortened', () => {
  const updated = clone(original);
  maintenance(updated).name = 'Bad | <details> @everyone ![image](https://example.com)\nnext';
  const report = compareWikiCatalogs(original, updated);
  const full = renderWikiUpdateReport(report);
  expect(full).toContain('Bad &#124; &lt;details&gt; &#64;everyone');
  expect(full).not.toContain('![image]');
  expect(full).not.toContain('@everyone');
  const section = report.sections[0];
  section.changes = Array.from({ length: 200 }, (_, index) => ({
    name: `Equipment ${index}`, type: 'changed',
    fields: [{ property: 'Inputs', before: 'A'.repeat(2000), after: 'B'.repeat(2000) }],
  }));
  report.sections.slice(1).forEach(entry => { entry.changes = clone(section.changes); });
  const body = renderWikiUpdatePrBody(report, 'https://github.com/example/repo/actions/runs/1');
  expect(body.length).toBeLessThan(60_000);
  expect(body).toMatch(/Showing \d+ of 200 rows/);
  expect(body).toContain('shortened');
  expect(body).toContain('https://github.com/example/repo/actions/runs/1');
  expect(renderWikiUpdateReport(report)).toContain('Equipment 199');
  expect(renderWikiUpdateReport(report)).toContain('B'.repeat(2000));
});

test('encodes backslashes and Markdown punctuation in one pass without activating escaped links or images', () => {
  const updated = clone(original);
  const name = String.raw`\[link](https://example.com) \\![image](https://example.com) **bold** _text_ @everyone | <img src=x> &lt;`;
  maintenance(updated).name = name;
  const rendered = renderWikiUpdateReport(compareWikiCatalogs(original, updated));
  expect(rendered).toContain('&#92;&#91;link&#93;(https://example.com)');
  expect(rendered).toContain('&#92;&#92;&#33;&#91;image&#93;(https://example.com)');
  expect(rendered).toContain('&#42;&#42;bold&#42;&#42; &#95;text&#95; &#64;everyone &#124; &lt;img src=x&gt; &amp;lt;');
  expect(rendered).not.toContain('![image]');
  expect(rendered).not.toContain('\\[');
  expect(rendered).not.toContain('@everyone');
  const row = rendered.split('\n').find(line => line.startsWith('| &#92;'))!;
  const cell = document.createElement('div'); cell.innerHTML = row.split('|')[1].trim();
  expect(cell.textContent).toBe(name);
  expect(cell.querySelector('img, a')).toBeNull();
});
