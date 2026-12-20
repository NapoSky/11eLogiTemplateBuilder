import { undoable, setUndoScope } from '../services/undo';
import { tryWriteLocalValue as writeLocalValue, tryRemoveLocalValue as removeLocalValue } from '../services/localData';
import { store } from '../store';
import { StockpileImportModal } from './StockpileImportModal';
import { isTransportSupply } from '../services/transportScope';
import { isTechConfirmed } from '../services/techTracking';
import { techTrackingStatus } from './TechHelp';
import { Template, Section, SectionIcon, MpfDataEntry, TodoProductionEntry, ProductionSource, IconCategory, CATEGORIES, TODO_CATEGORIES, generateId } from '../types';
import { getBaseUrl } from '../config';
import { factoryTodoEntries, MATERIAL_KEYS, MATERIALS } from '../services/productionPlanner';
import { formatProductionMaterials, mpfProductionTodoList, productionNeedTotals, renderMpfProductionNeeds, renderFactoryProductionNeeds } from '../services/stockpileProduction';
import type { MpfProductionNeed, FactoryProductionNeed } from '../services/stockpileProduction';
import type { MaterialTotals } from '../services/productionPlanner';
import {
  FARM_PROD_DEPOT_LABELS, FARM_PROD_FACTORY_DEFAULTS, FARM_PROD_PRIORITIES, FARM_PROD_STATUSES, FORGE_TODOLIST_LIMIT,
  farmProdCategoryLabel, farmProdItems, farmProdRefineryStatus, farmProdStockPriority, renderFarmProdBriefing,
} from '../services/farmProdBriefing';
import type { FarmProdChoices, FarmProdDraft, FarmProdItem, FarmProdMaterialStock, FarmProdPriority, FarmProdRefineryLine } from '../services/farmProdBriefing';
import { migrateStoredStockpileNames, translateFrenchItemName } from '../services/frenchItemNames';
import { showToast } from '../services/toast';
import { confirmDialog } from '../services/confirmDialog';
import { withActionGate } from '../services/actionGate';
import { attachModalMovement } from '../services/modalMovement';
import { openWorkDialog, rememberWindowFocus, workWindowIcon } from '../services/workWindow';
import { renderDiscordPreviewHtml } from '../services/discordPreview';
import { formatDateDDMM } from '../services/todoListExporter';
import type { ItemDataEntry, QuantityMode } from '../services/gameData';
import { readStockQuantities, stockQuantityForTarget, calculateCrateShortage, formatCrateQuantity, formatGapQuantity } from '../services/stockQuantities';
import type { StockQuantities } from '../services/stockQuantities';
import { createStockpileTooltip } from '../services/stockpileTooltip';
import { productionTooltip } from '../services/productionData';
import { canonicalIconFilename, iconFilenameFromPath, migrateTemplateAssets, resolveIconPath } from '../services/iconPaths';
import {
  buildBacklineCargo,
  CargoKind,
  DEFAULT_TRANSPORT_EXCLUSIONS,
  DepotRole,
  mergeCargoTotals,
  missionFits,
  renderTransportList,
  StockpileSnapshot,
  suggestTransportMissions,
  TransportCargoItem,
  TransportMission,
  TransportMode,
  TransportRoute,
  transportSlotsPerTrip,
  usedTransportSlots,
  formatLocationLabel,
  inferDepotName,
  stockpileNameFromLocation,
  normalizeStockItems,
  packShippingContainers,
  suggestDepotRole,
  upsertStockpileSnapshot,
} from '../services/stockpileLogistics';

// ─── Local types ──────────────────────────────────────────────────────────────

type RowStatus = 'ok' | 'partial' | 'missing' | 'unknown';
type FilterStatus = 'all' | 'missing' | 'partial' | 'ok';

interface StockpileRow {
  sectionTitle: string;
  sectionColor: string;
  iconPath: string;
  itemName: string | null;   // null = no iconMapping entry
  isCrateTarget: boolean;    // Ordinary depot items are crates; vehicle/structure targets follow their subtype.
  targetQty: number;
  stockpileQty: number;
  status: RowStatus;
  quantities?: StockQuantities;
}

interface ProductionShortage {
  row: StockpileRow;
  itemName: string;
  cratesNeeded: number;
  backlineAvailable: number;
  toProduce: number;
}

type MpfShortage = ProductionShortage & MpfProductionNeed;
type FactoryShortage = ProductionShortage & FactoryProductionNeed;

interface ProductionShortages {
  mpfRows: MpfShortage[];
  factoryRows: FactoryShortage[];
  otherRows: StockpileRow[];
  briefingRows: FarmProdItem[];
  refineryStock: FarmProdMaterialStock[];
}

interface FarmProdSessionDraft {
  briefing: FarmProdDraft;
  choices: FarmProdChoices;
  openMpfCategories: Set<string>;
  context: string;
}

const TODOLIST_TABS = ['mpf', 'factory', 'farm-prod'] as const;
type TodolistTab = typeof TODOLIST_TABS[number];
const TODOLIST_TAB_LABELS: Record<TodolistTab, string> = { mpf: 'MPF', factory: 'Factory', 'farm-prod': 'Farm / Prod' };

export interface ComparisonContext {
  quantityMode: QuantityMode;
  itemData: readonly ItemDataEntry[];
  legacyIconMapping?: Record<string, string>;
}

interface StockpileHeader {
  location: string;
  date: string;
}

interface ComparisonResult {
  header: StockpileHeader | null;
  rows: StockpileRow[];
  surplus: Array<{ itemName: string; crates: number; units: number }>;
}

type CsvEntry = StockpileSnapshot;
type DepotGroup = { name: string; role: DepotRole; entries: CsvEntry[] };
interface TransportPlanState {
  sourceName: string; destinationName: string; mode: TransportMode; trainCars: number;
  globalNotes: string; routeNotes: Array<[string, string]>; quantities: Array<[string, number]>;
  plannedRoutes: TransportRoute[]; preAutoFillSnapshot: TransportRoute[] | null;
  showPlannedLoadMeter: boolean; notesOpen: boolean;
}
interface TransportDraft extends TransportPlanState {
  context: string; categoryFilter: CargoKind | IconCategory | 'all';
  itemSearch: string; exclusionsPanelOpen: boolean;
  preClearSnapshot: TransportPlanState | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!)
  );
}

const ROLE_LABELS: Record<DepotRole, string> = { backline: 'Backline', intermediate: 'Main', front: 'Front' };

function renderFarmProdEditor(
  rows: readonly FarmProdItem[],
  refinery: readonly FarmProdRefineryLine[],
  draft: FarmProdDraft,
  search: string,
  openMpfCategories: ReadonlySet<string>,
): string {
  const priorityOptions = (selected?: FarmProdPriority) => Object.entries(FARM_PROD_PRIORITIES).map(([id, option]) =>
    `<option value="${id}" ${id === selected ? 'selected' : ''}>${option.emoji} ${option.label}</option>`).join('');
  const renderRow = (row: FarmProdItem): string => {
    const key = escapeHtml(row.key);
    const name = escapeHtml(row.name);
    const mpfCandidate = row.defaultSource === 'mpf' && !row.overridden;
    const source = row.canSwitchSource
      ? `<select id="farm-source-${key}" aria-label="Production source for ${name}" data-farm-source="${key}">
           <option value="factory" ${row.source === 'factory' ? 'selected' : ''}>Factory</option>
           <option value="mpf" ${row.source === 'mpf' ? 'selected' : ''}>MPF</option>
         </select>`
      : `<span class="farm-prod-source">${TODOLIST_TAB_LABELS[row.source]}</span>`;
    const priority = row.remaining > 0
      ? `<select id="farm-priority-${key}" aria-label="Priority for ${name}" data-farm-priority="${key}">
           ${priorityOptions(row.priority)}
         </select>`
      : '<span>❌ Covered</span>';
    const controls = mpfCandidate
      ? `<button type="button" id="farm-add-${key}" aria-label="Add override for ${name}" data-farm-add-override="${key}">Add</button>`
      : `${source}${priority}
         ${row.overridden
           ? `<button type="button" id="farm-remove-${key}" aria-label="Remove override for ${name}" data-farm-remove-override="${key}">Remove</button>` : ''}`;
    return `<div class="farm-prod-line" data-farm-asset="${name}">
      <img src="${escapeHtml(row.iconPath)}" alt="">
      <div class="farm-prod-line-info">
        <strong>${name}</strong>
        <span>Stock ${formatCrateQuantity(row.stock)} / target ${row.target} ${row.targetUnit} · <strong>${formatCrateQuantity(row.remaining)} crates remaining</strong></span>
        ${row.backline > 0 ? `<span>Backline covers ${formatCrateQuantity(row.backline)} ${row.targetUnit}</span>` : ''}
      </div>
      <div class="farm-prod-line-controls">${controls}</div>
    </div>`;
  };
  const renderRefinery = (row: FarmProdRefineryLine): string => {
    const key = escapeHtml(row.key);
    const name = escapeHtml(row.name);
    const units = (quantity: number) => quantity.toLocaleString('en-GB');
    const orderGap = Math.max(0, row.workshopUnits - row.stockUnits);
    const suggestion = FARM_PROD_STATUSES[row.suggestedStatus];
    return `<div class="farm-prod-material" data-farm-asset="${name} ${escapeHtml(MATERIALS[row.material].name)}">
      <header><img src="${escapeHtml(row.iconPath)}" alt=""><strong>${name}</strong>
        <select id="farm-priority-${key}" aria-label="Priority for ${name}" data-farm-priority="${key}">
          <option value="auto" ${row.priorityOverride ? '' : 'selected'}>Auto · ${suggestion.emoji} ${suggestion.label}</option>
          ${priorityOptions(row.priorityOverride)}
        </select>
      </header>
      <span>Available <strong>${units(row.stockUnits)} units</strong></span>
      <span>Reserve target <strong>${row.reserveUnits === null ? '—' : `${units(row.reserveUnits)} units`}</strong></span>
      <span>Workshop demand <strong>${units(row.workshopUnits)} units</strong></span>
      ${orderGap > 0 ? `<span class="farm-prod-material-gap">Orders short by <strong>${units(orderGap)} units</strong></span>` : ''}
    </div>`;
  };
  const production = farmProdItems(rows, draft.showCovered);
  return `<aside class="farm-prod-editor work-group">
    <h3>Production plan</h3>
    <div class="farm-prod-search"><input type="search" id="farm-prod-search" placeholder="Find an item or material…" aria-label="Find an item or material" value="${escapeHtml(search)}"></div>
    <div class="farm-prod-scroll">
      <p class="work-section-help" id="farm-prod-no-results" role="status" hidden>No matching items or materials.</p>
      <section data-farm-section><h4>Raffinerie / Refinery</h4>
        ${refinery.length ? `<div class="farm-prod-materials">${refinery.map(renderRefinery).join('')}</div>` : '<p class="work-section-help">No refinery targets or workshop materials in this plan.</p>'}
      </section>
      ${TODO_CATEGORIES.map(category => {
        const group = production.filter(row => row.category === category);
        if (!group.length) return '';
        const label = farmProdCategoryLabel(category);
        const inline: typeof group = [];
        const mpf: typeof group = [];
        for (const row of group) {
          const followsMpf = row.defaultSource === 'mpf' && !row.overridden;
          (followsMpf ? mpf : inline).push(row);
        }
        return `<section data-farm-section><h4>${label}</h4>
          ${inline.map(renderRow).join('')}
          ${mpf.length ? `<details class="farm-prod-overrides" data-farm-mpf-overrides="${category}" ${openMpfCategories.has(category) ? 'open' : ''}>
            <summary id="farm-mpf-overrides-${category}" aria-label="MPF overrides for ${label}">MPF overrides</summary>
            <div>${mpf.map(renderRow).join('')}</div>
          </details>` : ''}
        </section>`;
      }).join('')}
    </div>
  </aside>`;
}

function renderFarmProdDepots(draft: FarmProdDraft, depotChoices: Record<DepotRole, string[]>): string {
  return (Object.keys(FARM_PROD_DEPOT_LABELS) as DepotRole[]).map(role => {
    const names = depotChoices[role];
    const label = FARM_PROD_DEPOT_LABELS[role];
    if (names.length < 2) {
      return `<div class="farm-prod-depot">${label}<strong id="farm-depot-${role}">${escapeHtml(names[0] ?? 'No depot loaded')}</strong></div>`;
    }
    return `<label>${label}<select id="farm-depot-${role}" data-farm-depot="${role}">
      ${names.map(name => `<option value="${escapeHtml(name)}" ${draft.depots[role] === name ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
    </select></label>`;
  }).join('');
}

function rememberFarmProdDisclosure(panel: HTMLElement, openMpfCategories: Set<string>): void {
  panel.querySelectorAll<HTMLDetailsElement>('[data-farm-mpf-overrides]').forEach(details => {
    const category = details.dataset.farmMpfOverrides!;
    if (details.open) openMpfCategories.add(category);
    else openMpfCategories.delete(category);
  });
}

function filterFarmProdEditor(panel: HTMLElement, search: string, openMpfCategories: ReadonlySet<string>): void {
  const query = search.trim().toLowerCase();
  const editor = panel.querySelector<HTMLElement>('.farm-prod-editor');
  if (!editor) return;
  editor.querySelectorAll<HTMLElement>('[data-farm-asset]').forEach(row => {
    row.hidden = !row.dataset.farmAsset!.toLowerCase().includes(query);
  });
  editor.querySelectorAll<HTMLDetailsElement>('[data-farm-mpf-overrides]').forEach(details => {
    details.hidden = !!query && !details.querySelector('[data-farm-asset]:not([hidden])');
    details.open = query ? !details.hidden : openMpfCategories.has(details.dataset.farmMpfOverrides!);
  });
  editor.querySelectorAll<HTMLElement>('[data-farm-section]').forEach(section => {
    section.hidden = !!query && !section.querySelector('[data-farm-asset]:not([hidden])');
  });
  editor.querySelector<HTMLElement>('#farm-prod-no-results')!.hidden = !query ||
    !!editor.querySelector('[data-farm-asset]:not([hidden])');
}

interface RoleAccent { border: string; text: string; badgeBg: string; }
// border-t-* (not border-*) so the accent only colors the top strip, not all 4 sides
const ROLE_ACCENTS: Record<DepotRole, RoleAccent> = {
  backline: { border: 'border-t-lime-500', text: 'text-lime-400', badgeBg: 'bg-lime-900/30 border-lime-700/40' },
  intermediate: { border: 'border-t-amber-500', text: 'text-amber-400', badgeBg: 'bg-amber-900/30 border-amber-700/40' },
  front: { border: 'border-t-cyan-500', text: 'text-cyan-400', badgeBg: 'bg-cyan-900/30 border-cyan-700/40' },
};

/** Parse a Foxhole snapshot date string ("YYYY.MM.DD-HH.MM.SS") into a Date, or null if unparsable. */
function parseSnapshotDate(date: string): Date | null {
  const match = date.match(/^(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2})$/);
  if (!match) return null;
  const [y, mo, d, h, mi, s] = match.slice(1).map(Number);
  return new Date(y, mo - 1, d, h, mi, s);
}

function formatSnapshotDate(date: Date): string {
  return date.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Use the oldest recorded snapshot to show the depot's conservative freshness. */
function formatOldestSnapshotDate(entries: CsvEntry[]): string {
  const dates = entries
    .map(e => e.header ? parseSnapshotDate(e.header.date) : null)
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  if (dates.length === 0) return '—';
  return formatSnapshotDate(dates[0]);
}

export function iconPathToMappingKey(path: string): string {
  return iconFilenameFromPath(path);
}

export function isCrateSubtype(subtype: string | undefined): boolean {
  return !!subtype && subtype.includes('SubtypeCrateIcon.png');
}

function crateTargetFor(metadata?: ItemDataEntry, subtype?: string): boolean {
  return isCrateSubtype(subtype) || (metadata?.kind !== 'vehicle' && metadata?.kind !== 'structure');
}

/**
 * Decode a CSV ArrayBuffer, trying UTF-8 first then falling back to windows-1252.
 */
function decodeBuffer(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

/**
 * Parse the Foxhole stockpile CSV export.
 *
 * Format:
 *   Line 1 : "Stockpile name,YYYY.MM.DD-HH.MM.SS"  (metadata, NOT an item)
 *   Lines 2+: "Item Name,quantity"  (quantity = integer, 0 if empty)
 *   Empty lines: ignored (they separate item categories in the export)
 */
export function parseCSV(text: string): { header: StockpileHeader | null; items: Map<string, number>; frenchDetected: boolean } {
  const lines = text.split(/\r?\n/);
  const items = new Map<string, number>();
  let header: StockpileHeader | null = null;
  let firstDataLine = true;
  let frenchDetected = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    // Split on the LAST comma — item names never end with a comma,
    // but they can contain commas (e.g. quotes), spaces, dashes, etc.
    const lastComma = line.lastIndexOf(',');
    if (lastComma === -1) continue;

    const name = line.slice(0, lastComma).trim();
    const qtyStr = line.slice(lastComma + 1).trim();

    // If the second column isn't a plain integer → it's the metadata header line
    if (firstDataLine && !/^\d+$/.test(qtyStr)) {
      header = { location: name, date: qtyStr };
      firstDataLine = false;
      continue;
    }
    firstDataLine = false;

    const qty = parseInt(qtyStr, 10);
    if (isNaN(qty)) continue;

    // Normalize typographic quotes/apostrophes to ASCII equivalents so that
    // Foxhole CSV exports (which use U+2019, U+201C, U+201D) match iconMapping.json
    const afterQuoteNorm = name
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"');
    const normalizedName = translateFrenchItemName(afterQuoteNorm);
    // "(Caisse)" is the unambiguous French indicator — English exports always
    // use "(Crate)", so this check never fires on an English CSV.
    if (/\(Caisse\)/i.test(afterQuoteNorm)) frenchDetected = true;
    items.set(normalizedName, (items.get(normalizedName) ?? 0) + qty);
  }

  return { header, items, frenchDetected };
}

/**
 * Build a comparison between template sections and CSV stockpile data.
 */
export function buildComparison(
  sections: Section[],
  csvItems: Map<string, number>,
  iconMapping: Record<string, string>,
  header: StockpileHeader | null,
  context?: ComparisonContext,
): ComparisonResult {
  const rows: StockpileRow[] = [];
  const matchedCsvKeys = new Set<string>();
  const mode = context?.quantityMode ?? 'legacy';
  const metadataByFilename = new Map(context?.itemData.map(item => [canonicalIconFilename(item.iconFilename), item]) ?? []);
  const mapping = Object.fromEntries(Object.entries(mode === 'legacy' ? context?.legacyIconMapping ?? iconMapping : iconMapping)
    .map(([filename, name]) => [canonicalIconFilename(filename), name]));

  for (const section of sections) {
    for (const icon of section.icons) {
      const mappingKey = iconPathToMappingKey(icon.path);
      const metadata = metadataByFilename.get(mappingKey);
      const itemName = mapping[mappingKey] ?? null;
      const isCrateTarget = mode === 'legacy' ? isCrateSubtype(icon.subtype) : crateTargetFor(metadata, icon.subtype);

      let stockpileQty = 0;
      let quantities: StockQuantities | undefined;
      if (itemName) {
        // Côté Stockpile, on considère que tout est en crate par défaut.
        // Pour les Shippables et Vehicles, l'export peut contenir les deux formes
        // (crate ET assemblé/non-crate) → on somme les deux.
        const crateKey = `${itemName} (Crate)`;
        const plainKey = itemName;
        const crateQty = csvItems.get(crateKey) ?? 0;
        const plainQty = csvItems.get(plainKey) ?? 0;
        stockpileQty = crateQty + plainQty;
        if (mode !== 'legacy') {
          quantities = readStockQuantities(csvItems, itemName, metadata, mode);
          stockpileQty = stockQuantityForTarget(quantities, isCrateTarget) ?? 0;
          for (const alias of new Set([itemName, ...(metadata?.aliases ?? [])])) {
            if (csvItems.has(alias)) matchedCsvKeys.add(alias);
            if (csvItems.has(`${alias} (Crate)`)) matchedCsvKeys.add(`${alias} (Crate)`);
          }
        }
        if (crateQty > 0 || csvItems.has(crateKey)) matchedCsvKeys.add(crateKey);
        if (plainQty > 0 || csvItems.has(plainKey)) matchedCsvKeys.add(plainKey);
      }

      let status: RowStatus;
      if (!itemName || (mode !== 'legacy' && (!metadata?.kind || !quantities || stockQuantityForTarget(quantities, isCrateTarget) === null))) {
        status = 'unknown';
      } else if (icon.quantity === -1) {
        status = 'ok';
      } else if (stockpileQty >= icon.quantity) {
        status = 'ok';
      } else if (stockpileQty > 0) {
        status = 'partial';
      } else {
        status = 'missing';
      }

      rows.push({
        sectionTitle: section.title,
        sectionColor: section.color,
        iconPath: resolveIconPath(icon.path, getBaseUrl()),
        itemName,
        isCrateTarget,
        targetQty: icon.quantity,
        stockpileQty,
        status,
        ...(quantities ? { quantities } : {}),
      });
    }
  }

  // One surplus row per item, keeping physical packaging visible for debugging.
  const surplusByName = new Map<string, ComparisonResult['surplus'][number]>();
  for (const [name, qty] of csvItems.entries()) {
    if (qty > 0 && !matchedCsvKeys.has(name)) {
      const isCrate = name.endsWith(' (Crate)');
      const itemName = isCrate ? name.slice(0, -8) : name;
      const item = surplusByName.get(itemName) ?? { itemName, crates: 0, units: 0 };
      if (isCrate) item.crates += qty;
      else item.units += qty;
      surplusByName.set(itemName, item);
    }
  }
  const surplus = [...surplusByName.values()].sort((a, b) => (b.crates + b.units) - (a.crates + a.units));

  return { header, rows, surplus };
}

// ─── Component ────────────────────────────────────────────────────────────────

const CSV_ENTRIES_KEY  = 'stockpile_csv_entries';
const TPL_FILE_KEY     = 'stockpile_tpl_file';
const TPL_FILENAME_KEY = 'stockpile_tpl_filename';
const TRANSPORT_EXCLUSIONS_KEY = 'stockpile_transport_exclusions';
const CALCULATION_ROLES_KEY = 'stockpile_calculation_roles';
const LEGACY_TODOLIST_ROLES_KEY = 'stockpile_todolist_roles';
const DEFAULT_CALCULATION_ROLES = new Set<DepotRole>(['intermediate']);
const DEDUCT_BACKLINE_KEY = 'stockpile_deduct_backline';

function validateTemplateQuantityMode(template: Template): Template {
  const mode = template.quantityMode;
  if (mode !== undefined && mode !== 'legacy' && mode !== 'crate-equivalents-v1') {
    throw new Error('Unsupported template quantity mode');
  }
  return template;
}

function showFrenchWarningToast(): void {
  // Remove any existing French warning before showing a new one
  document.getElementById('french-warning-toast')?.remove();

  const toast = document.createElement('div');
  toast.id = 'french-warning-toast';
  toast.style.cssText = [
    'position:fixed',
    'bottom:1.5rem',
    'left:50%',
    'transform:translateX(-50%)',
    'z-index:9999',
    'max-width:30rem',
    'width:calc(100% - 2rem)',
    'background:#78350f',
    'border:1px solid #d97706',
    'border-radius:0.5rem',
    'padding:0.875rem 1rem',
    'box-shadow:0 4px 12px rgba(0,0,0,0.5)',
    'display:flex',
    'align-items:flex-start',
    'gap:0.625rem',
    'opacity:1',
    'transition:opacity 0.3s ease',
  ].join(';');

  toast.innerHTML = `
    <span style="font-size:1.1rem;flex-shrink:0;line-height:1.4">⚠️</span>
    <div style="font-size:0.8rem;line-height:1.45;color:#fef3c7">
      <strong style="display:block;margin-bottom:0.2rem;color:#fde68a">Stockpile chargée en français détectée</strong>
      Les noms d'items ont été traduits automatiquement pour correspondre aux données anglaises du template.
      Pour éviter toute confusion, nous recommandons de passer le jeu en <strong>anglais</strong>
      (<em>Settings → Language → English</em>) — c'est la langue de référence de la communauté Foxhole.
    </div>
    <button style="flex-shrink:0;margin-left:auto;background:none;border:none;color:#fde68a;font-size:1rem;cursor:pointer;line-height:1;padding:0 0 0 0.25rem" aria-label="Fermer">✕</button>
  `;

  const closeBtn = toast.querySelector('button')!;
  const dismiss = (): void => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  };
  closeBtn.addEventListener('click', dismiss);

  document.body.appendChild(toast);
  setTimeout(dismiss, 9000);
}

export class StockpileView {
  private container: HTMLElement | null = null;
  private unsubscribeTech: (() => void) | null = null;
  private quantityTooltipController: ReturnType<typeof createStockpileTooltip> | null = null;
  private iconMapping: Record<string, string> = {};
  private mappingLoaded = false;

  // CSV state
  private csvEntries: CsvEntry[] = [];
  private historyReady = false;
  private generation = 0;
  private importModal: StockpileImportModal | null = null;
  private closeTodolistModal: (() => void) | null = null;
  private closeTransportModal: (() => void) | null = null;
  private farmProdDraft: FarmProdSessionDraft | null = null;
  private transportDraft: TransportDraft | null = null;
  private result: ComparisonResult | null = null;

  // UI state
  private filterStatus: FilterStatus = 'all';
  private externalTemplate: Template | null = null;
  private officialFaction: 'warden' | 'colonial' | null = 'warden';
  private externalTemplateFileName: string | null = null;
  private collapsedSections: Set<string> = new Set();
  private sourceDialog: HTMLElement | null = null;
  private sourceDialogDepot: string | null = null;
  private sourceDialogRole: DepotRole | null = null;
  private sourceDialogMode: 'depot' | 'info' = 'depot';
  private sourceDialogPreviousFocus: HTMLElement | null = null;
  private sortByGap = true;
  private hideOk = true;
  private searchQuery = '';
  private stockViewMode: 'global' | 'depots' = 'global';
  private calculationRoles = new Set<DepotRole>(DEFAULT_CALCULATION_ROLES);

  // Bound window listeners (for cleanup)
  private onLoadCsv      = (e: Event) => { this.handleLoadCsv((e as CustomEvent).detail.file as File); };
  private onPasteCsv     = (e: Event) => { this.handlePasteCsv((e as CustomEvent).detail.text as string); };
  private onClearCsv     = () => { this.handleClearCsv(); };
  private onOpenLoadModal = () => { this.showLoadCsvModal(); };
  private onSetTplCurrent  = () => { this.handleSetTplCurrent(); };
  private onSetTplOfficial = () => { this.handleSetTplOfficial('warden'); };
  private onSetTplOfficialColonial = () => { this.handleSetTplOfficial('colonial'); };
  private onLoadTpl      = (e: Event) => { this.handleLoadTpl((e as CustomEvent).detail.file as File); };

  mount(container: HTMLElement): void {
    const generation = ++this.generation;
    this.historyReady = false;
    setUndoScope('stockpile');
    this.container = container;
    this.unsubscribeTech?.();
    let displayedTech = store.tech;
    this.unsubscribeTech = store.subscribe(() => {
      if (store.tech === displayedTech) return;
      displayedTech = store.tech;
      if (this.historyReady) this.render();
    });
    this.quantityTooltipController?.destroy();
    this.quantityTooltipController = createStockpileTooltip(container);
    window.addEventListener('stockpile:load-csv',       this.onLoadCsv);
    window.addEventListener('stockpile:paste-csv',      this.onPasteCsv);
    window.addEventListener('stockpile:clear-csv',      this.onClearCsv);
    window.addEventListener('stockpile:open-load-modal', this.onOpenLoadModal);
    window.addEventListener('stockpile:set-tpl-current',  this.onSetTplCurrent);
    window.addEventListener('stockpile:set-tpl-official', this.onSetTplOfficial);
    window.addEventListener('stockpile:set-tpl-official-colonial', this.onSetTplOfficialColonial);
    window.addEventListener('stockpile:load-tpl',      this.onLoadTpl);
    this.renderLoading();
    this.loadMapping().then(async () => {
      if (!this.container || generation !== this.generation) return;
      this.loadCollapsedSections();
      this.loadCalculationRoles();
      const savedSource = localStorage.getItem('stockpile_tpl_source') ?? 'official';
      if (savedSource === 'official' || savedSource === 'official-colonial') {
        const faction = savedSource === 'official' ? 'warden' : 'colonial';
        try {
          const baseUrl = getBaseUrl();
          const file = faction === 'warden' ? 'referenceTemplate.json' : 'referenceTemplateColonial.json';
          const res = await fetch(`${baseUrl}${file}`);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const template = migrateTemplateAssets(validateTemplateQuantityMode(await res.json() as Template), getBaseUrl());
          if (!this.container || generation !== this.generation) return;
          this.externalTemplate = template;
          this.officialFaction = faction;
        } catch (e) {
          console.warn('StockpileView: failed to load reference template', e);
          this.officialFaction = null;
        }
      } else if (savedSource === 'file') {
        this.restoreExternalTemplate();
        this.officialFaction = null;
      } else {
        this.officialFaction = null;
      }
      // Sync store so Toolbar reflects the restored state
      if (!this.container || generation !== this.generation) return;
      store.setStockpileTplSource(
        this.officialFaction === 'warden' ? 'official' : this.officialFaction === 'colonial' ? 'official-colonial' : this.externalTemplate ? 'file' : 'current',
        this.externalTemplateFileName
      );
      this.restoreCSV();
      this.historyReady = true;
      window.dispatchEvent(new Event('undo:changed'));
      this.render();
    });
  }

  unmount(): void {
    this.generation++;
    this.historyReady = false;
    this.unsubscribeTech?.();
    this.unsubscribeTech = null;
    this.closeSourceDialog(false);
    this.closeTodolistModal?.();
    this.closeTransportModal?.();
    this.importModal?.close();
    this.importModal = null;
    this.quantityTooltipController?.destroy();
    this.quantityTooltipController = null;
    window.removeEventListener('stockpile:load-csv',       this.onLoadCsv);
    window.removeEventListener('stockpile:paste-csv',      this.onPasteCsv);
    window.removeEventListener('stockpile:clear-csv',      this.onClearCsv);
    window.removeEventListener('stockpile:open-load-modal', this.onOpenLoadModal);
    window.removeEventListener('stockpile:set-tpl-current',  this.onSetTplCurrent);
    window.removeEventListener('stockpile:set-tpl-official', this.onSetTplOfficial);
    window.removeEventListener('stockpile:set-tpl-official-colonial', this.onSetTplOfficialColonial);
    window.removeEventListener('stockpile:load-tpl',      this.onLoadTpl);
    this.container = null;
    this.result = null;
    this.csvEntries = [];
    this.filterStatus = 'all';
    this.externalTemplate = null;
    this.officialFaction = null;
    this.collapsedSections = new Set();
    this.searchQuery = '';
    this.calculationRoles = new Set(DEFAULT_CALCULATION_ROLES);
  }

  private async loadMapping(): Promise<void> {
    if (this.mappingLoaded) return;
    const baseUrl = getBaseUrl();
    const res = await fetch(`${baseUrl}iconMapping.json`);
    this.iconMapping = await res.json();
    this.mappingLoaded = true;
  }

  private saveCollapsedSections(): void {
    try {
      writeLocalValue('stockpile_collapsed', JSON.stringify([...this.collapsedSections]));
    } catch (e) {
      console.warn('StockpileView: failed to persist collapsed sections', e);
    }
  }

  private loadCollapsedSections(): void {
    try {
      const raw = localStorage.getItem('stockpile_collapsed');
      if (raw) this.collapsedSections = new Set(JSON.parse(raw) as string[]);
    } catch (e) {
      console.warn('StockpileView: failed to restore collapsed sections', e);
    }
  }

  private loadCalculationRoles(): void {
    try {
      const raw = localStorage.getItem(CALCULATION_ROLES_KEY)
        ?? localStorage.getItem(LEGACY_TODOLIST_ROLES_KEY);
      if (!raw) return;
      const roles: DepotRole[] = ['backline', 'intermediate', 'front'];
      const restored = (JSON.parse(raw) as DepotRole[]).filter(role => roles.includes(role));
      if (restored.length > 0) this.calculationRoles = new Set(restored);
    } catch (error) {
      console.warn('StockpileView: failed to restore calculation roles', error);
    }
  }

  private setCalculationRole(role: DepotRole, included: boolean): boolean {
    if (!included && this.calculationRoles.size === 1) return false;
    if (included) this.calculationRoles.add(role);
    else this.calculationRoles.delete(role);
    try {
      writeLocalValue(CALCULATION_ROLES_KEY, JSON.stringify([...this.calculationRoles]));
      removeLocalValue(LEGACY_TODOLIST_ROLES_KEY);
    } catch (error) {
      console.warn('StockpileView: failed to persist calculation roles', error);
    }
    this.rerunComparison();
    return true;
  }

  private saveExternalTemplate(): void {
    try {
      writeLocalValue(TPL_FILE_KEY, JSON.stringify(this.externalTemplate));
      if (this.externalTemplateFileName) {
        writeLocalValue(TPL_FILENAME_KEY, this.externalTemplateFileName);
      }
    } catch (e) {
      console.warn('StockpileView: failed to persist external template', e);
    }
  }

  private restoreExternalTemplate(): void {
    try {
      const raw = localStorage.getItem(TPL_FILE_KEY);
      if (raw) this.externalTemplate = migrateTemplateAssets(validateTemplateQuantityMode(JSON.parse(raw) as Template), getBaseUrl());
      this.externalTemplateFileName = localStorage.getItem(TPL_FILENAME_KEY);
    } catch (e) {
      console.warn('StockpileView: failed to restore external template', e);
    }
  }

  private saveCSV(): void {
    try {
      const raw = this.csvEntries.map(e => ({
        id: e.id,
        header: e.header,
        items: Object.fromEntries(e.items),
        label: e.label,
        depotName: e.depotName,
        role: e.role,
      }));
      writeLocalValue(CSV_ENTRIES_KEY, JSON.stringify(raw));
    } catch (e) {
      console.warn('StockpileView: failed to persist CSV data', e);
    }
  }

  private restoreCSV(): void {
    try {
      const raw = localStorage.getItem(CSV_ENTRIES_KEY);
      if (!raw) {
        this.migrateOldCSV();
        return;
      }
      const entries = JSON.parse(raw) as Array<{
        id: string;
        header: StockpileHeader | null;
        items: Record<string, number>;
        label: string;
        depotName?: string;
        role?: DepotRole;
      }>;
      this.csvEntries = entries.map((e, index) => ({
        id: e.id,
        header: e.header,
        items: migrateStoredStockpileNames(e.items),
        label: e.label,
        depotName: e.depotName ?? inferDepotName(e.header?.location ?? e.label),
        role: e.role ?? (index === 0 ? 'intermediate' : 'backline'),
      }));
      if (this.csvEntries.length > 0) {
        this.result = this.compare();
      }
    } catch (e) {
      console.warn('StockpileView: failed to restore CSV data', e);
    }
  }

  private migrateOldCSV(): void {
    try {
      const rawItems = localStorage.getItem('stockpile_csv_items');
      const rawHeader = localStorage.getItem('stockpile_csv_header');
      const fileName = localStorage.getItem('stockpile_csv_filename');
      if (!rawItems) return;
      const obj = JSON.parse(rawItems) as Record<string, number>;
      const header = rawHeader ? JSON.parse(rawHeader) as StockpileHeader : null;
      const label = header?.location ?? fileName ?? 'Stockpile 1';
      this.csvEntries = [{
        id: generateId(),
        header,
        items: migrateStoredStockpileNames(obj),
        label,
        depotName: inferDepotName(header?.location ?? label),
        role: 'intermediate',
      }];
      this.saveCSV();
      removeLocalValue('stockpile_csv_items');
      removeLocalValue('stockpile_csv_header');
      removeLocalValue('stockpile_csv_filename');
      this.result = this.compare();
    } catch (e) {
      console.warn('StockpileView: failed to migrate old CSV data', e);
    }
  }

  private getSections(): Section[] {
    return this.externalTemplate?.sections ?? store.sections;
  }

  private getQuantityMode(): QuantityMode {
    return this.externalTemplate
      ? this.externalTemplate.quantityMode === 'crate-equivalents-v1' ? 'crate-equivalents-v1' : 'legacy'
      : store.quantityMode;
  }

  private comparisonContext(): ComparisonContext {
    return {
      quantityMode: this.getQuantityMode(), itemData: store.itemData,
      legacyIconMapping: store.itemData.length
        ? Object.fromEntries(store.itemData.map(item => [item.iconFilename, item.legacyItemName])) : this.iconMapping,
    };
  }

  private compare(sections = this.getSections(), items = this.aggregateItems()): ComparisonResult {
    return buildComparison(sections, items, this.iconMapping, null, this.comparisonContext());
  }

  private metadataFor(itemName: string, iconPath?: string): ItemDataEntry | undefined {
    return iconPath
      ? store.itemData.find(item => canonicalIconFilename(item.iconFilename) === iconPathToMappingKey(iconPath))
      : store.itemData.find(item => item.iconUsage !== 'facilities' && (item.itemName === itemName || item.aliases.includes(itemName)));
  }

  private matchesOfficialFaction(itemName: string): boolean {
    if (!this.officialFaction) return true;
    const metadata = this.metadataFor(itemName) ?? store.itemData.find(item => item.legacyItemName === itemName);
    // Shared items and names without known faction metadata remain visible.
    return !metadata?.faction?.length || metadata.faction.includes(this.officialFaction);
  }

  private isTransportItem(itemName: string): boolean {
    const name = translateFrenchItemName(itemName).replace(/ \(Crate\)$/i, '');
    return isTransportSupply(name, this.metadataFor(name));
  }

  private get techFaction() {
    return this.officialFaction ?? (store.stockpileTplSource === 'current' ? store.templateFaction : 'all');
  }

  private isTechAvailable(itemName: string | null, iconPath?: string): boolean {
    return !store.tech.enabled || itemName === null ||
      isTechConfirmed(store.itemTechStatus(itemName, this.techFaction, iconPath ? iconPathToMappingKey(iconPath) : undefined));
  }

  private get visibleComparisonRows(): StockpileRow[] {
    return (this.result?.rows ?? []).filter(row => this.isTechAvailable(row.itemName, row.iconPath));
  }

  private transportItems(items: Map<string, number>): Map<string, number> {
    return new Map([...items].filter(([name]) => this.isTransportItem(name)));
  }

  private transportTargets(): Array<StockpileRow & { itemName: string }> {
    return (this.result?.rows ?? []).filter((row): row is StockpileRow & { itemName: string } =>
      row.itemName !== null && this.isTransportItem(row.itemName));
  }

  private renderTransportScopeNotice(): string {
    const excluded = [...new Set((this.result?.rows ?? [])
      .filter(row => row.itemName !== null && !this.isTransportItem(row.itemName))
      .map(row => row.itemName!))];
    if (!excluded.length) return '';
    return `<details data-transport-scope-notice class="mb-3 rounded border border-amber-800/60 bg-amber-950/20 p-3 text-xs text-amber-300">
      <summary class="cursor-pointer">${excluded.length} template objective${excluded.length === 1 ? '' : 's'} outside transport scope</summary>
      <p class="mt-2">${excluded.map(escapeHtml).join(', ')}. Manage industrial and bulk resources in Facilities.</p>
    </details>`;
  }

  private quantitiesFor(items: Map<string, number>, itemName: string, iconPath?: string): StockQuantities {
    return readStockQuantities(items, itemName, this.metadataFor(itemName, iconPath), this.getQuantityMode());
  }

  private comparisonQuantity(quantity: StockQuantities, row: Pick<StockpileRow, 'isCrateTarget'>): number | null {
    return stockQuantityForTarget(quantity, this.getQuantityMode() === 'legacy' || row.isCrateTarget);
  }

  private quantityUnitLabel(rows: Array<Pick<StockpileRow, 'isCrateTarget'>>): string {
    if (this.getQuantityMode() === 'legacy') return '';
    const unit = rows.every(row => row.isCrateTarget) ? 'crates' : rows.every(row => !row.isCrateTarget) ? 'units' : 'crates / units';
    return ` <span class="text-[10px] font-normal">(${unit})</span>`;
  }

  private quantityHeaderTooltip(): string {
    return this.getQuantityMode() === 'legacy' ? 'Historical quantity calculation'
      : 'Quantities follow template targets: vehicles and structures without the Crate subtype use units; other targets use crates. Both stock forms contribute.';
  }

  private productionTooltipAttributes(itemName: string | null, iconPath: string): string {
    if (!itemName) return '';
    const tooltip = productionTooltip(this.metadataFor(itemName, iconPath || undefined));
    return tooltip ? `tabindex="0" data-production-tooltip="${escapeHtml(tooltip)}"` : '';
  }

  private quantityTooltip(quantity: StockQuantities, target?: number | null, metadata?: ItemDataEntry, isCrateTarget = true): string {
    // This module compares Seaport/Storage Depot stocks: ordinary items are held in crates.
    // Keep unexpected loose quantities visible when restoring historical imports.
    if (metadata?.kind === 'item' && quantity.units === 0) {
      const crates = (amount: number): string => `${formatCrateQuantity(amount)} crate${amount === 1 ? '' : 's'}`;
      const parts = [crates(quantity.crates)];
      if (target !== undefined && target !== null && target !== -1) {
        const missing = target - quantity.crates;
        parts.push(missing > 0 ? `${crates(missing)} missing` : missing < 0 ? `${crates(-missing)} above target` : 'Target reached');
      }
      return parts.join('\n');
    }
    const parts = [`${quantity.crates} crates + ${quantity.units} unpacked units`];
    if (quantity.totalUnits !== null && (!isCrateTarget || quantity.unitsPerCrate !== null)) {
      parts.push(`${quantity.totalUnits} units${quantity.unitsPerCrate === null ? '' : ` (${quantity.unitsPerCrate} per crate)`}`);
      if (target !== undefined && target !== null && target !== -1) {
        const missing = target * (isCrateTarget ? quantity.unitsPerCrate! : 1) - quantity.totalUnits;
        parts.push(missing > 0
          ? `${missing} units missing${quantity.unitsPerCrate === null ? '' : ` (or ${formatCrateQuantity(missing / quantity.unitsPerCrate)} crates missing)`}`
          : missing < 0 ? `${-missing} units above target` : 'Target reached');
      }
    } else if (quantity.equivalentCrates === null) {
      parts.push('Crate contents unknown');
    }
    return parts.join('\n');
  }

  private getMpfData(): MpfDataEntry[] {
    const legacy = store.itemData.flatMap(item => item.legacyMpf ? [item.legacyMpf] : []);
    return this.getQuantityMode() === 'legacy' && legacy.length ? legacy : store.mpfData;
  }

  private getFactoryOnlyData(): TodoProductionEntry[] {
    const mpfFilenames = new Set([...store.mpfData, ...this.getMpfData()]
      .map(entry => canonicalIconFilename(entry.iconFilename)));
    return factoryTodoEntries(store.itemData, store.icons, store.mpfData)
      .filter(entry => !mpfFilenames.has(entry.iconFilename));
  }

  private enableCrateEquivalents(): void {
    if (this.externalTemplate) {
      this.externalTemplate = { ...this.externalTemplate, quantityMode: 'crate-equivalents-v1' };
      this.saveExternalTemplate();
    } else {
      store.useCrateEquivalentQuantities();
    }
    this.rerunComparison();
    this.render();
  }

  /**
   * The production needs view always counts Backline + Main stock (Front depots are
   * informational only, transport isn't guaranteed) — no user toggle needed anymore since
   * the per-role breakdown is now shown directly in the table (see renderTable/getRoleItemMaps).
   */
  private aggregateItems(): Map<string, number> {
    return this.aggregateEntries(this.csvEntries.filter(entry => entry.role !== 'front'));
  }

  private aggregateEntries(entries: CsvEntry[]): Map<string, number> {
    const result = new Map<string, number>();
    const aliases = new Map(this.getQuantityMode() === 'legacy' ? []
      : store.itemData.flatMap(item => item.aliases.map(alias => [alias, item.itemName] as const)));
    for (const entry of entries) {
      for (const [name, qty] of entry.items) {
        const crated = name.endsWith(' (Crate)');
        const base = crated ? name.slice(0, -8) : name;
        const key = `${aliases.get(base) ?? base}${crated ? ' (Crate)' : ''}`;
        result.set(key, (result.get(key) ?? 0) + qty);
      }
    }
    return result;
  }

  /** Raw (crate-key-unresolved) item quantities per depot role, for the B/M/F breakdown columns. */
  private getRoleItemMaps(): Record<DepotRole, Map<string, number>> {
    const roles: DepotRole[] = ['backline', 'intermediate', 'front'];
    const maps = {} as Record<DepotRole, Map<string, number>>;
    for (const role of roles) {
      maps[role] = this.aggregateEntries(this.csvEntries.filter(entry => entry.role === role));
    }
    return maps;
  }

  private getDepots(): DepotGroup[] {
    const depots = new Map<string, { name: string; role: DepotRole; entries: CsvEntry[] }>();
    for (const entry of this.csvEntries) {
      const depot = depots.get(entry.depotName) ?? { name: entry.depotName, role: entry.role, entries: [] };
      depot.entries.push(entry);
      depot.role = entry.role;
      depots.set(entry.depotName, depot);
    }
    const roleOrder: Record<DepotRole, number> = { backline: 0, intermediate: 1, front: 2 };
    return [...depots.values()].sort((left, right) => roleOrder[left.role] - roleOrder[right.role]);
  }

  private getDirectCargoNames(): Set<string> {
    if (this.getQuantityMode() !== 'legacy' && store.itemData.length) {
      return new Set(store.itemData.filter(item => item.kind === 'vehicle' || item.kind === 'structure').map(item => item.itemName));
    }
    return new Set(this.getMpfData()
      .filter(entry => entry.itemCategory === 'vehicles' || entry.itemCategory === 'shipables')
      .map(entry => entry.itemName));
  }

  private getLooseItemNames(): Set<string> | undefined {
    if (this.getQuantityMode() === 'legacy') return undefined;
    const direct = this.getDirectCargoNames();
    const names = store.itemData.filter(item => item.kind !== 'vehicle' && item.kind !== 'structure').map(item => item.itemName);
    for (const name of this.aggregateItems().keys()) {
      const base = name.endsWith(' (Crate)') ? name.slice(0, -8) : name;
      if (!direct.has(base)) names.push(base);
    }
    return new Set(names);
  }

  private rerunComparison(): void {
    if (this.csvEntries.length === 0) return;
    this.result = this.compare();
  }

  private async handleLoadCsv(file: File): Promise<void> {
    const buffer = await file.arrayBuffer();
    const text = decodeBuffer(buffer);
    this.addCsvEntry(text, file.name);
  }

  private handlePasteCsv(text: string): void {
    this.addCsvEntry(text, null);
  }

  private addCsvEntry(text: string, fileName: string | null): void {
    if (!this.readyForChanges()) return;
    return this.withCsvUndo('Import stockpile snapshot', () => {
      const { header, items, frenchDetected } = parseCSV(text);
      const label = header?.location ?? fileName ?? `Stockpile ${this.csvEntries.length + 1}`;
      const depotName = inferDepotName(header?.location ?? label);
      const sameDepot = this.csvEntries.find(entry => entry.depotName === depotName);
      const role = sameDepot?.role ?? suggestDepotRole(items);
      this.csvEntries = upsertStockpileSnapshot(this.csvEntries, {
        id: generateId(),
        header,
        items,
        label,
        depotName,
        role,
      });
      this.result = this.compare();
      this.saveCSV();
      this.filterStatus = 'all';
      this.render();
      if (frenchDetected) showFrenchWarningToast();
      if (!sameDepot) this.showAssignRoleModal(depotName, role);
    });
  }

  /**
   * Prompts the user to place a newly loaded depot in the right role column
   * right away, instead of relying on the auto-assigned heuristic silently.
   */
  private showAssignRoleModal(depotName: string, defaultRole: DepotRole): void {
    const roles: DepotRole[] = ['backline', 'intermediate', 'front'];
    const modal = document.createElement('div');
    modal.id = 'assign-role-modal';
    modal.className = 'fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4';
    modal.innerHTML = `
      <div class="bg-gray-800 border border-gray-700 rounded-lg shadow-xl p-5 w-96 max-w-[95vw] text-white">
        <div class="flex items-center justify-between mb-1">
          <h2 class="text-base font-semibold">Where is this stockpile?</h2>
          <button id="assign-role-close" class="text-gray-400 hover:text-white transition-colors" title="Close">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <p class="text-xs text-gray-400 mb-4 truncate" title="${escapeHtml(depotName)}">${escapeHtml(depotName)}</p>
        <div class="flex flex-col gap-2">
          ${roles.map(role => {
            const accent = ROLE_ACCENTS[role];
            const isDefault = role === defaultRole;
            return `
              <button class="assign-role-btn flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border ${accent.border} ${isDefault ? accent.badgeBg : 'bg-gray-900/40 hover:bg-gray-800'} transition-colors text-left"
                data-role="${role}">
                <span class="font-medium ${accent.text}">${ROLE_LABELS[role]}</span>
                ${isDefault ? `<span class="text-[10px] text-gray-400 shrink-0">Suggested</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const close = this.attachEscapeClose(() => modal.remove());
    modal.querySelector('#assign-role-close')!.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    modal.querySelectorAll<HTMLButtonElement>('.assign-role-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role') as DepotRole;
        close();
        if (role !== defaultRole) this.handleDepotRoleChange(depotName, role);
      });
    });
  }



  private readyForChanges(): boolean {
    if (this.container && this.historyReady) return true;
    if (this.container) showToast('Stockpiles are still loading. Try again when ready.', { id: 'stockpile-loading-notice' });
    return false;
  }

  private withCsvUndo<R>(label: string, action: () => R): R {
    return undoable('stockpile', label, {
      canRestore: () => this.historyReady && Boolean(this.container),
      read: () => this.csvEntries.map(({ items, ...entry }) => ({ ...entry, items: Object.fromEntries(items) })),
      write: entries => {
        if (new Set(entries.filter(entry => entry.role === 'intermediate').map(entry => entry.depotName)).size > 1) throw new Error('Another Main depot is now selected. Your newer assignment has been kept.');
        this.csvEntries = entries.map(({ items, ...entry }) => ({ ...entry, items: new Map(Object.entries(items)) }));
        this.result = this.csvEntries.length ? this.compare() : null; this.saveCSV(); this.render();
        this.sourceDialog?.querySelector<HTMLButtonElement>('[data-source-close]')?.focus();
      },
    }, action);
  }

  private withTemplateUndo<R>(label: string, action: () => R): R {
    return undoable('stockpile', label, {
      canRestore: () => this.historyReady && Boolean(this.container),
      read: () => ({ template: this.externalTemplate, name: this.externalTemplateFileName, faction: this.officialFaction }),
      write: value => {
        this.externalTemplate = value.template; this.externalTemplateFileName = value.name; this.officialFaction = value.faction;
        const source = value.faction === 'warden' ? 'official' : value.faction === 'colonial' ? 'official-colonial' : value.template ? 'file' : 'current';
        writeLocalValue('stockpile_tpl_source', source);
        if (source === 'file') this.saveExternalTemplate(); else { removeLocalValue(TPL_FILE_KEY); removeLocalValue(TPL_FILENAME_KEY); }
        store.setStockpileTplSource(source, value.name); this.rerunComparison(); this.render();
      },
    }, action);
  }

  private handleRemoveEntry(id: string): void {
    return this.withCsvUndo('Remove stockpile snapshot', () => {
      const index = this.csvEntries.findIndex(e => e.id === id);
      if (index === -1) return;
      const removed = this.csvEntries[index];
      this.csvEntries = this.csvEntries.filter(e => e.id !== id);
      this.result = this.csvEntries.length > 0
        ? this.compare()
        : null;
      this.saveCSV();
      this.render();

    });
  }

  private handleDepotGroupNameChange(oldDepotName: string, newDepotName: string): void {
    return this.withCsvUndo('Rename depot', () => {
      const normalizedName = newDepotName.trim();
      if (!normalizedName || normalizedName === oldDepotName) return;
      this.csvEntries = this.csvEntries.map(entry => entry.depotName === oldDepotName ? { ...entry, depotName: normalizedName } : entry);
      if (this.sourceDialogDepot === oldDepotName) this.sourceDialogDepot = normalizedName;
      this.saveCSV();
      this.render();
    });
  }

  private async handleDepotRoleChange(depotName: string, role: DepotRole): Promise<boolean> {
    // Only one depot can hold the "Main" role at a time (readiness/gap calculations
    // elsewhere assume a single Main depot) — ask before demoting the previous one
    // instead of silently swapping it, so the user stays in control of where it ends up.
    const previousIntermediate = role === 'intermediate'
      ? this.getDepots().find(depot => depot.role === 'intermediate' && depot.name !== depotName)
      : undefined;

    if (previousIntermediate) {
      const confirmed = await confirmDialog(
        `"${previousIntermediate.name}" is currently the Main depot. Only one depot can hold that role — it will be moved to Backline. Continue?`
      );
      if (!confirmed) return false;
    }

    return this.withCsvUndo('Change depot role', () => {
      this.csvEntries = this.csvEntries.map(entry => {
        if (entry.depotName === depotName) return { ...entry, role };
        if (previousIntermediate && entry.depotName === previousIntermediate.name) return { ...entry, role: 'backline' };
        return entry;
      });
      this.rerunComparison();
      this.saveCSV();
      this.render();
      return true;
    });
  }

  private handleClearCsv(): void {
    if (!this.readyForChanges()) return;
    return this.withCsvUndo('Clear stockpile snapshots', () => {
      this.csvEntries = [];
      this.result = null;
      removeLocalValue(CSV_ENTRIES_KEY);
      this.render();
    });
  }

  private handleSetTplCurrent(): void {
    if (!this.readyForChanges()) return;
    return this.withTemplateUndo('Use current comparison template', () => {
      if (this.externalTemplate === null && this.officialFaction === null) return;
      this.externalTemplate = null;
      this.externalTemplateFileName = null;
      this.officialFaction = null;
      writeLocalValue('stockpile_tpl_source', 'current');
      removeLocalValue(TPL_FILE_KEY);
      removeLocalValue(TPL_FILENAME_KEY);
      store.setStockpileTplSource('current');
      this.rerunComparison();
      this.render();
    });
  }

  private async handleSetTplOfficial(faction: 'warden' | 'colonial'): Promise<void> {
    if (!this.readyForChanges()) return;
    const generation = this.generation;
    if (this.officialFaction === faction) return;
    try {
      const baseUrl = getBaseUrl();
      const file = faction === 'warden' ? 'referenceTemplate.json' : 'referenceTemplateColonial.json';
      const res = await fetch(`${baseUrl}${file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const template = migrateTemplateAssets(validateTemplateQuantityMode(await res.json() as Template), getBaseUrl());
      if (!this.container || generation !== this.generation) return;
      this.withTemplateUndo('Change comparison template', () => {
        this.externalTemplate = template;
        this.externalTemplateFileName = null;
        this.officialFaction = faction;
        const source = faction === 'warden' ? 'official' : 'official-colonial';
        writeLocalValue('stockpile_tpl_source', source);
        removeLocalValue(TPL_FILE_KEY);
        removeLocalValue(TPL_FILENAME_KEY);
        store.setStockpileTplSource(source);
        this.rerunComparison();
        this.render();
      });
    } catch (e) {
      console.error(`Failed to load ${faction} reference template:`, e);
      alert(`Could not load the official ${faction === 'warden' ? 'Warden' : 'Colonial'} reference template.`);
    }
  }

  private async handleLoadTpl(file: File): Promise<void> {
    if (!this.readyForChanges()) return;
    const generation = this.generation;
    try {
      const text = await file.text();
      const template = migrateTemplateAssets(validateTemplateQuantityMode(JSON.parse(text) as Template), getBaseUrl());
      if (!this.container || generation !== this.generation) return;
      this.withTemplateUndo('Change comparison template', () => {
        this.externalTemplate = template;
        this.externalTemplateFileName = file.name;
        this.officialFaction = null;
        writeLocalValue('stockpile_tpl_source', 'file');
        this.saveExternalTemplate();
        store.setStockpileTplSource('file', file.name);
        this.rerunComparison();
        this.render();
      });
    } catch {
      alert('Invalid template JSON');
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  private renderLoading(): void {
    if (!this.container) return;
    this.container.innerHTML = `
      <div class="flex items-center justify-center h-full text-gray-500 text-sm">
        Loading…
      </div>
    `;
  }

  private render(): void {
    if (!this.container) return;
    this.quantityTooltipController?.hide();
    const sourcesScroll = this.container.querySelector('.stockpile-view')?.scrollTop ?? 0;
    const previousResults = this.sourceDialog && this.sourceDialogMode === 'depot'
      ? this.container.querySelector<HTMLElement>('.stockpile-results') : null;
    const resultsScroll = previousResults ? { top: previousResults.scrollTop, left: previousResults.scrollLeft } : null;

    const hasResult = !!this.result;
    const sections = this.getSections();
    const hasSections = sections.length > 0;
    const productionRows = this.stockViewMode === 'global' ? this.visibleComparisonRows : [];

    this.container.innerHTML = `
      <div class="stockpile-view h-full flex flex-col overflow-x-hidden overflow-y-auto bg-gray-900">
        ${this.renderLoadedStockpiles()}

        <!-- Controls bar -->
        <div class="shrink-0 flex flex-wrap items-center gap-3 px-4 py-2.5 bg-gray-800 border-b border-gray-700">

          ${this.csvEntries.length > 0 ? `
          <div class="flex items-center rounded border border-gray-600 overflow-hidden">
            <button data-stock-view="global" aria-pressed="${this.stockViewMode === 'global'}" class="px-2.5 py-1 text-xs ${this.stockViewMode === 'global' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}">Production needs</button>
            <button data-stock-view="depots" aria-pressed="${this.stockViewMode === 'depots'}" class="px-2.5 py-1 text-xs ${this.stockViewMode === 'depots' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}">Transport planning</button>
          </div>

          <!-- Filter -->
          <div class="flex items-center gap-1">
            <span class="text-xs text-gray-400 mr-1">Show:</span>
            ${(['all', 'missing', 'partial', 'ok'] as FilterStatus[]).map(f => `
              <button data-filter="${f}" aria-pressed="${this.filterStatus === f}" class="filter-btn px-2 py-1 text-xs rounded transition-colors ${this.filterStatus === f ? 'bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}">
                ${f === 'all' ? 'All' : f === 'missing' ? '✗ Missing' : f === 'partial' ? '⚠ Partial' : '✓ OK'} ${this.stockViewMode === 'global' ? `<span class="filter-count">${productionRows.filter(row => row.itemName !== null && (f === 'all' || row.status === f)).length}</span>` : ''}
              </button>
            `).join('')}
          </div>

          <!-- Sort + Hide OK -->
          <div class="flex items-center gap-1 border-l border-gray-600 pl-3">
            <button id="btn-sort-gap" aria-pressed="${this.sortByGap}" class="flex items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors ${this.sortByGap ? 'bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}" title="Sort by largest gap first">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"/>
              </svg>
              Sort by gap
            </button>
            <button id="btn-hide-ok" aria-pressed="${this.hideOk}" class="flex items-center gap-1.5 px-2 py-1 text-xs rounded transition-colors ${this.hideOk ? 'bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}" title="Hide items already at target quantity">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/>
              </svg>
              Hide OK
            </button>
          </div>

          <!-- Search -->
          <div class="flex items-center gap-1.5 border-l border-gray-600 pl-3">
            <svg class="w-3.5 h-3.5 text-gray-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0"/>
            </svg>
            <input type="text" id="search-items" aria-label="Search comparison items"
              placeholder="Search items…"
              value="${escapeHtml(this.searchQuery)}"
              class="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-xs text-gray-200 placeholder-gray-500 w-36 focus:outline-none focus:border-blue-500 transition-colors"/>
          </div>

              ${this.stockViewMode === 'global' ? `
          <!-- Stats + Generate -->
          <div class="flex items-center gap-3 border-l border-gray-600 pl-3 text-xs ml-auto">
            ${this.renderStats(productionRows)}
            ${hasSections ? `
            <button id="btn-generate-todolist"
              class="flex items-center gap-1.5 px-2.5 py-1 bg-green-700 hover:bg-green-600 rounded text-xs font-medium transition-colors ml-1">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
              </svg>
              Generate Todolist
            </button>
            ` : ''}
          </div>
          ` : `
          <div class="ml-auto flex items-center gap-3 text-xs">
            ${this.renderIntermediateReadiness()}
            <span class="text-gray-500">Front depots are excluded from totals</span>
            <button id="btn-prepare-transport" class="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-700 hover:bg-emerald-600 rounded font-medium transition-colors">${workWindowIcon('truck')}Prepare transport</button>
          </div>
          `}
          ` : ''}
        </div>

        <!-- Content -->
        <div class="stockpile-results flex-1 overflow-y-auto p-4" data-quantity-mode="${this.getQuantityMode()}">
          ${this.stockViewMode === 'depots' ? this.renderTransportScopeNotice() : ''}
          ${this.getQuantityMode() === 'legacy' ? `
            <div class="mb-3 flex flex-wrap items-center gap-3 text-xs text-gray-400">
              <span>This saved template uses the previous quantity calculation.</span><button id="btn-use-crate-equivalents" class="px-2 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white">Use crate equivalents</button>
            </div>
          ` : ''}
          ${!hasResult ? this.renderEmpty() : this.stockViewMode === 'global' ? this.renderTable(productionRows) : this.renderDepotMatrix()}
        </div>
      </div>
    `;

    this.attachEvents();
    const view = this.container.querySelector('.stockpile-view');
    if (view) view.scrollTop = sourcesScroll;
    const results = this.container.querySelector<HTMLElement>('.stockpile-results');
    if (results && resultsScroll) { results.scrollTop = resultsScroll.top; results.scrollLeft = resultsScroll.left; }
    this.refreshSourceDialog();
  }

  private renderStats(visible: readonly StockpileRow[]): string {
    if (!this.result) return '';
    const rows = visible.filter(r => r.itemName !== null);
    const ok      = rows.filter(r => r.status === 'ok').length;
    const partial = rows.filter(r => r.status === 'partial').length;
    const missing = rows.filter(r => r.status === 'missing').length;
    const unknown = visible.filter(r => r.status === 'unknown').length;
    const total   = rows.length;
    const pct     = total > 0 ? Math.round((ok / total) * 100) : 0;
    const barColor = pct === 100 ? '#22c55e' : pct >= 50 ? '#eab308' : '#ef4444';
    return `
      <div data-production-readiness class="flex items-center gap-1.5">
        <div class="w-20 h-1.5 bg-gray-700 rounded-full overflow-hidden" title="${ok}/${total} items stocked">
          <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${barColor}"></div>
        </div>
        <span class="text-gray-400 tabular-nums">${pct}%</span>
      </div>
      <span class="text-green-400 font-medium">✓ ${ok}</span>
      <span class="text-yellow-400 font-medium">⚠ ${partial}</span>
      <span class="text-red-400 font-medium">✗ ${missing}</span>
      ${unknown > 0 ? `<span class="text-gray-500">? ${unknown}</span>` : ''}
    `;
  }

  private renderIntermediateReadiness(): string {
    if (!this.result) return '';
    const intermediate = this.getDepots().find(depot => depot.role === 'intermediate');
    if (!intermediate) return '<span class="text-amber-400">No Main depot</span>';

    const quantities = this.aggregateEntries(intermediate.entries);
    const rows = this.transportTargets().filter(row => row.targetQty !== -1 && this.isTechAvailable(row.itemName, row.iconPath));
    const statuses = rows.map(row => {
      const quantity = this.comparisonQuantity(this.quantitiesFor(quantities, row.itemName, row.iconPath), row);
      if (quantity === null) return 'unknown';
      if (quantity >= row.targetQty) return 'ok';
      return quantity > 0 ? 'partial' : 'missing';
    });
    const ok = statuses.filter(status => status === 'ok').length;
    const partial = statuses.filter(status => status === 'partial').length;
    const missing = statuses.filter(status => status === 'missing').length;
    const pct = rows.length > 0 ? Math.round((ok / rows.length) * 100) : 0;
    const barColor = pct === 100 ? '#22c55e' : pct >= 50 ? '#eab308' : '#ef4444';

    return `
      <div data-intermediate-readiness class="flex items-center gap-2 border-l border-gray-600 pl-3" title="Main readiness: ${escapeHtml(intermediate.name)}">
        <span class="text-gray-400">Main readiness</span>
        <span class="flex items-center gap-1.5">
          <span class="w-16 h-1.5 bg-gray-700 rounded-full overflow-hidden">
            <span class="h-full rounded-full block" style="width:${pct}%;background-color:${barColor}"></span>
          </span>
          <span class="text-gray-400 tabular-nums">${pct}%</span>
        </span>
        <span class="text-green-400 font-medium">✓ ${ok}</span>
        <span class="text-yellow-400 font-medium">⚠ ${partial}</span>
        <span class="text-red-400 font-medium">✗ ${missing}</span>
      </div>
    `;
  }

  private renderLoadedStockpiles(): string {
    if (this.csvEntries.length === 0) return '';
    const depots = this.getDepots();
    const roles: DepotRole[] = ['backline', 'intermediate', 'front'];
    return `
      <section class="stockpile-sources" aria-label="Stockpile sources">
        <div class="source-caption"><div><strong>Sources</strong><span>${this.csvEntries.length} snapshot${this.csvEntries.length === 1 ? '' : 's'} · ${depots.length} depot${depots.length === 1 ? '' : 's'}</span></div><button type="button" id="btn-stockpile-about" aria-haspopup="dialog">ⓘ Snapshot comparison · Front excluded</button></div>
        <div class="source-roles">
          ${roles.map(role => this.renderDepotRoleCard(role, depots.filter(depot => depot.role === role))).join('')}
        </div>
      </section>`;
  }

  private renderDepotRoleCard(role: DepotRole, roleDepots: DepotGroup[]): string {
    const accent = ROLE_ACCENTS[role];
    const roleLabel = ROLE_LABELS[role];
    if (roleDepots.length === 0) {
      return `<div class="source-empty"><span class="${accent.text}">${roleLabel}</span><span>No depot loaded</span></div>`;
    }
    const compactDepots = roleDepots.map(group => {
      const entries = group.entries.map(entry => {
        const location = entry.header?.location || entry.label;
        return { location, name: stockpileNameFromLocation(location) };
      });
      return `<div class="source-depot">
        <div class="source-depot-heading"><button type="button" class="source-depot-name" data-manage-role="${role}" data-manage-depot="${escapeHtml(group.name)}" aria-haspopup="dialog">${escapeHtml(group.name)}</button><span class="source-date" title="Oldest snapshot in this depot">${escapeHtml(formatOldestSnapshotDate(group.entries))}</span></div>
        <div class="source-stockpiles">${entries.map(entry => {
          const duplicateName = entries.filter(other => other.name === entry.name).length > 1;
          const name = duplicateName ? formatLocationLabel(entry.location, group.name) : entry.name;
          return `<span class="source-stockpile" title="${escapeHtml(formatLocationLabel(entry.location, group.name))}">${escapeHtml(name)}</span>`;
        }).join('')}</div>
      </div>`;
    }).join('');
    return `<section class="source-role" data-source-role="${role}">
      <div class="source-role-heading"><span class="source-role-label ${accent.text}">${roleLabel}${roleDepots.length > 1 ? ` · ${roleDepots.length} depots` : ''}</span><button type="button" data-manage-role="${role}" aria-label="Manage ${roleLabel} depots" aria-haspopup="dialog">Manage</button></div>
      <div class="source-depots-grid ${roleDepots.length > 1 ? 'source-multiple-depots' : ''}">${compactDepots}</div>
    </section>`;
  }

  private renderDepotDetails(depot: DepotGroup, roleDepots: DepotGroup[]): string {
    const role = depot.role;
    const accent = ROLE_ACCENTS[role];
    const roleLabel = ROLE_LABELS[role];
    const stock = this.aggregateEntries(depot.entries);
    const totals = normalizeStockItems(this.stockViewMode === 'depots' ? this.transportItems(stock) : stock, this.getDirectCargoNames(), this.getLooseItemNames());
    const totalCrates = totals.reduce((sum, item) => sum + item.crates, 0);
    const totalAssembled = totals.reduce((sum, item) => sum + item.assembled, 0);
    const totalLoose = totals.reduce((sum, item) => sum + (item.loose ?? 0), 0);
    const location = depot.entries.find(entry => entry.header?.location)?.header?.location ?? null;
    return `
      <div class="source-role-body bg-gray-800/60 border border-gray-700 border-t-4 ${accent.border} rounded-lg p-3 flex flex-col gap-2 " data-role-card="${role}">
        ${roleDepots.length > 1 ? `
        <div class="flex flex-wrap gap-3 -mt-0.5 border-b border-gray-700">
          ${roleDepots.map(d => `
            <button class="depot-tab-btn px-0.5 pb-1.5 text-xs border-b-2 -mb-px transition-colors ${d.name === depot.name ? `${accent.border} ${accent.text} font-semibold` : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-600'}"
              data-role="${role}" data-depot-name="${escapeHtml(d.name)}" aria-pressed="${d.name === depot.name}">${escapeHtml(d.name)}</button>
          `).join('')}
        </div>
        ` : ''}

        <span class="text-[10px] font-semibold uppercase tracking-wide ${accent.text}">${roleLabel}</span>

        <div class="flex items-center gap-2">
          <input class="depot-group-name-input min-w-0 flex-1 bg-transparent border-b border-transparent focus:border-blue-500 text-base font-semibold text-gray-100 focus:outline-none"
            data-old-depot-name="${escapeHtml(depot.name)}" value="${escapeHtml(depot.name)}" aria-label="Depot name" />
          <select class="depot-role-select bg-gray-900 border border-gray-700 rounded px-1 py-0.5 text-[11px] text-gray-400 shrink-0"
            data-depot-name="${escapeHtml(depot.name)}" aria-label="Depot role">
            <option value="backline" ${role === 'backline' ? 'selected' : ''}>Backline</option>
            <option value="intermediate" ${role === 'intermediate' ? 'selected' : ''}>Main</option>
            <option value="front" ${role === 'front' ? 'selected' : ''}>Front</option>
          </select>
        </div>
        ${location ? `<span class="text-xs text-gray-500 -mt-1.5 truncate" title="${escapeHtml(formatLocationLabel(location, depot.name))}">${escapeHtml(formatLocationLabel(location, depot.name))}</span>` : ''}

        <div>
          <span class="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">Snapshots included</span>
          <div class="flex flex-wrap gap-1.5">
            ${depot.entries.map(e => `
              <span class="inline-flex items-center rounded-full border ${accent.badgeBg} text-[11px] text-gray-200 overflow-hidden" title="${escapeHtml(formatLocationLabel(e.label, depot.name))}">
                <span class="pl-2 pr-1.5 py-1">${escapeHtml(formatLocationLabel(e.label, depot.name))}</span>
                <button class="remove-entry-btn shrink-0 flex items-center justify-center w-5 h-5 mr-0.5 rounded-full bg-black/25 text-gray-100 hover:bg-red-500 hover:text-white transition-colors" data-entry-id="${escapeHtml(e.id)}" data-entry-label="${escapeHtml(formatLocationLabel(e.label, depot.name))}" title="Remove this snapshot" aria-label="Remove snapshot ${escapeHtml(formatLocationLabel(e.label, depot.name))}">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </span>
            `).join('')}
          </div>
        </div>

        <div class="bg-gray-900/60 border border-gray-700 rounded-md px-2 py-1.5">
          <span class="block text-[10px] uppercase tracking-wide text-gray-500">Oldest snapshot</span>
          <span class="text-xs text-gray-300">${escapeHtml(formatOldestSnapshotDate(depot.entries))}</span>
        </div>

        <div class="mt-auto grid grid-cols-2 gap-2 pt-1">
          <div>
            <span class="block text-lg font-semibold text-gray-100 tabular-nums">${totalCrates}</span>
            <span class="block text-[10px] text-gray-500">crates total</span>
          </div>
          <div>
            <span class="block text-lg font-semibold text-gray-100 tabular-nums">${totalAssembled}</span>
            <span class="block text-[10px] text-gray-500">vehicles &amp; equipment (unit)</span>
          </div>
          ${totalLoose ? `<div class="col-span-2"><span class="text-sm text-cyan-300">${totalLoose}</span><span class="ml-1 text-[10px] text-gray-500">unpacked item units</span></div>` : ''}
        </div>
      </div>
    `;
  }

  private openSourceDialog(role?: DepotRole, depotName?: string): void {
    const depot = role ? this.getDepots().find(group => depotName ? group.name === depotName : group.role === role) : undefined;
    if (role && !depot) return;
    this.sourceDialogMode = role ? 'depot' : 'info';
    this.sourceDialogDepot = depot?.name ?? null;
    this.sourceDialogRole = depot?.role ?? null;
    if (!this.sourceDialog) {
      this.sourceDialogPreviousFocus = document.activeElement as HTMLElement | null;
      this.sourceDialog = document.createElement('div');
      this.sourceDialog.id = 'stockpile-source-modal';
      this.sourceDialog.className = 'stockpile-source-modal';
      this.sourceDialog.innerHTML = `
        <section class="source-modal-panel" role="dialog" aria-modal="true" aria-labelledby="stockpile-source-title">
          <header class="source-modal-head"><h2 id="stockpile-source-title"></h2><button type="button" data-source-close aria-label="Close source settings">×</button></header>
          <div class="source-modal-content"></div>
          <footer class="source-modal-foot"><span data-source-save-note>Changes are saved automatically.</span><button type="button" data-source-close>Close</button></footer>
        </section>`;
      this.sourceDialog.querySelectorAll('[data-source-close]').forEach(button => button.addEventListener('click', () => this.closeSourceDialog()));
      this.sourceDialog.addEventListener('click', event => { if (event.target === this.sourceDialog) this.closeSourceDialog(); });
      this.sourceDialog.addEventListener('change', this.onDepotChange);
      this.sourceDialog.addEventListener('click', this.onDepotClick);
      document.addEventListener('keydown', this.onSourceDialogKeydown);
      document.body.appendChild(this.sourceDialog);
    }
    this.refreshSourceDialog();
    this.sourceDialog?.querySelector<HTMLButtonElement>('[data-source-close]')?.focus();
  }

  private closeSourceDialog(restoreFocus = true): void {
    if (!this.sourceDialog) return;
    const depotName = this.sourceDialogDepot;
    const role = this.sourceDialogRole;
    this.sourceDialog.remove();
    this.sourceDialog = null;
    document.removeEventListener('keydown', this.onSourceDialogKeydown);
    this.sourceDialogDepot = null;
    this.sourceDialogRole = null;
    if (restoreFocus) {
      const previous = this.sourceDialogPreviousFocus;
      const buttons = [...this.container?.querySelectorAll<HTMLButtonElement>('[data-manage-role]') ?? []];
      const replacement = buttons.find(button => button.dataset.manageDepot === depotName)
        ?? buttons.find(button => button.dataset.manageRole === role && !button.dataset.manageDepot)
        ?? this.container?.querySelector<HTMLButtonElement>('#btn-stockpile-about, [data-manage-role]');
      (previous?.isConnected && previous !== document.body && previous !== document.documentElement ? previous : replacement)?.focus();
    }
    this.sourceDialogPreviousFocus = null;
  }

  private onSourceDialogKeydown = (event: KeyboardEvent): void => {
    const dialog = this.sourceDialog;
    // Confirmation dialogs sit above this window and handle their own keyboard events.
    if (!dialog || !(event.target instanceof Node) || !dialog.contains(event.target)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (event.target instanceof HTMLInputElement && event.target.matches('.depot-group-name-input')) event.target.dispatchEvent(new Event('change', { bubbles: true }));
      this.closeSourceDialog();
    } else if (event.key === 'Tab') {
      const controls = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  };

  private refreshSourceDialog(): void {
    const dialog = this.sourceDialog;
    if (!dialog) return;
    const content = dialog.querySelector<HTMLElement>('.source-modal-content')!;
    const active = document.activeElement as HTMLElement | null;
    const hadFocus = !!active && content.contains(active);
    const scrollTop = content.scrollTop;
    const title = dialog.querySelector<HTMLElement>('#stockpile-source-title')!;
    dialog.querySelector<HTMLElement>('[data-source-save-note]')!.hidden = this.sourceDialogMode === 'info';
    if (this.sourceDialogMode === 'info') {
      title.textContent = 'About this comparison';
      content.innerHTML = `<div class="source-comparison-notice"><p>This comparison is for <strong>informational purposes only</strong>. It provides a snapshot diff between a template and ${this.csvEntries.length > 1 ? 'aggregated stockpiles' : 'an exported stockpile'} — not a live tracking system. Quantities may be outdated the moment the CSV is exported.</p><p>Front depots are excluded from production totals.</p></div>`;
      return;
    }
    const depots = this.getDepots();
    const depot = depots.find(group => group.name === this.sourceDialogDepot);
    if (!depot) { this.closeSourceDialog(); return; }
    this.sourceDialogRole = depot.role;
    title.textContent = `Sources · ${depot.name}`;
    const markup = this.renderDepotDetails(depot, depots.filter(group => group.role === depot.role));
    const snapshotIds = JSON.stringify(depot.entries.map(entry => entry.id));
    const input = content.querySelector<HTMLInputElement>('.depot-group-name-input');
    const select = content.querySelector<HTMLSelectElement>('.depot-role-select');
    const renamed = input && select && content.dataset.depotName !== depot.name
      && content.dataset.snapshotIds === snapshotIds && content.dataset.role === depot.role;
    let preservedEditor = false;
    if (renamed) {
      // Keep the focused editor row connected while its name changes. Replacing
      // it during a native change/blur event would discard the next click or Tab.
      const desired = document.createElement('div');
      desired.innerHTML = markup;
      const currentChildren = [...content.querySelector('.source-role-body')!.children];
      const desiredChildren = [...desired.querySelector('.source-role-body')!.children];
      const editorIndex = currentChildren.indexOf(input.parentElement!);
      if (currentChildren.length === desiredChildren.length && editorIndex >= 0) {
        currentChildren.forEach((child, index) => { if (index !== editorIndex) child.replaceWith(desiredChildren[index]); });
        input.dataset.oldDepotName = depot.name;
        if (input.value !== depot.name) input.value = depot.name;
        select.dataset.depotName = depot.name;
        preservedEditor = true;
      }
    }
    if (!preservedEditor) content.innerHTML = markup;
    content.dataset.depotName = depot.name;
    content.dataset.snapshotIds = snapshotIds;
    content.dataset.role = depot.role;
    content.scrollTop = scrollTop;
    if (hadFocus && !preservedEditor) {
      const selector = active!.matches('.depot-group-name-input') ? '.depot-group-name-input'
        : active!.matches('.depot-role-select') ? '.depot-role-select'
          : active!.matches('.depot-tab-btn') ? '.depot-tab-btn[aria-pressed="true"]'
            : active!.matches('.remove-entry-btn') ? '.remove-entry-btn' : null;
      (selector ? content.querySelector<HTMLElement>(selector) : dialog.querySelector<HTMLElement>('[data-source-close]'))?.focus();
    }
  }

  private onDepotChange = async (event: Event): Promise<void> => {
    if (event.target instanceof HTMLInputElement && event.target.matches('.depot-group-name-input')) {
      const input = event.target;
      const oldName = input.dataset.oldDepotName;
      if (oldName) this.handleDepotGroupNameChange(oldName, input.value);
    } else if (event.target instanceof HTMLSelectElement && event.target.matches('.depot-role-select')) {
      const select = event.target;
      const depotName = select.dataset.depotName;
      if (!depotName) return;
      const previousRole = this.csvEntries.find(entry => entry.depotName === depotName)?.role;
      select.disabled = true;
      const dialog = this.sourceDialog;
      if (dialog) dialog.inert = true;
      const applied = await this.handleDepotRoleChange(depotName, select.value as DepotRole);
      if (dialog) dialog.inert = false;
      if (!applied && previousRole) select.value = previousRole;
      select.disabled = false;
      this.sourceDialog?.querySelector<HTMLSelectElement>('.depot-role-select')?.focus();
    }
  };

  private onDepotClick = async (event: Event): Promise<void> => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
    if (!button) return;
    if (button.matches('.depot-tab-btn')) {
      this.sourceDialogDepot = button.dataset.depotName ?? null;
      this.refreshSourceDialog();
    } else if (button.matches('.remove-entry-btn')) {
      const id = button.dataset.entryId;
      if (!id) return;
      button.disabled = true;
      const dialog = this.sourceDialog;
      if (dialog) dialog.inert = true;
      const confirmed = await confirmDialog(`Remove snapshot "${button.dataset.entryLabel ?? 'this snapshot'}"?`, { confirmLabel: 'Remove', variant: 'danger' });
      if (dialog) dialog.inert = false;
      if (confirmed && this.container) {
        this.handleRemoveEntry(id);
        this.sourceDialog?.querySelector<HTMLButtonElement>('[data-source-close]')?.focus();
      } else if (button.isConnected) { button.disabled = false; button.focus(); }
    }
  };
  private renderEmpty(): string {
    return `
      <div class="flex flex-col items-center justify-center h-full text-center text-gray-500 gap-3">
        <svg class="w-14 h-14 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2
               M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2
               m-6 9l2 2 4-4"/>
        </svg>
        <p class="text-base font-medium text-gray-400">No stockpile loaded</p>
        <p class="text-sm max-w-xs">
          Load a file, drag &amp; drop, or paste from clipboard ("Paste") to compare against the active template.
        </p>
        <p class="text-xs text-gray-600 max-w-xs">
          You can load multiple stockpiles — their quantities will be aggregated.
        </p>
      </div>
    `;
  }

  private renderDepotMatrix(): string {
    if (!this.result) return '';
    const depots = this.getDepots();
    const directCargoNames = this.getDirectCargoNames();
    type DepotMatrixRow = Pick<StockpileRow, 'sectionTitle' | 'sectionColor' | 'iconPath' | 'isCrateTarget'> & { itemName: string; targetQty: number | null };
    const depotItems = new Map(depots.map(depot => [
      depot.name,
      new Map(normalizeStockItems(this.transportItems(this.aggregateEntries(depot.entries)), directCargoNames, this.getLooseItemNames()).map(item => [item.itemName, item])),
    ]));
    const facilitiesOnly = new Set(store.itemData.filter(item => item.iconUsage === 'facilities').map(item => item.iconFilename));
    const iconPathsByName = new Map(Object.entries(this.iconMapping).filter(([path]) => !facilitiesOnly.has(path)).map(([path, itemName]) => [
      itemName,
      `${getBaseUrl()}assets/icons/${path}`,
    ]));
    const rowsByName = new Map<string, DepotMatrixRow>(
      this.transportTargets().map(row => [row.itemName, row]),
    );
    for (const items of depotItems.values()) {
      for (const { itemName, crates, assembled, loose } of items.values()) {
        if (crates + assembled + (loose ?? 0) <= 0) continue;
        if (!rowsByName.has(itemName) && this.matchesOfficialFaction(itemName)) rowsByName.set(itemName, {
          itemName,
          targetQty: null,
          isCrateTarget: crateTargetFor(this.metadataFor(itemName)),
          sectionTitle: 'Not in template',
          sectionColor: '#4b5563',
          iconPath: iconPathsByName.get(itemName) ?? '',
        });
      }
    }
    const sectionOrder = [...new Set([...rowsByName.values()].map(row => row.sectionTitle))];
    const intermediate = depots.find(depot => depot.role === 'intermediate');
    const intermediateItems = intermediate ? this.aggregateEntries(intermediate.entries) : new Map<string, number>();
    const getStatus = (row: DepotMatrixRow): RowStatus => {
      if (row.targetQty === null || row.targetQty === -1) return 'unknown';
      const quantity = this.comparisonQuantity(this.quantitiesFor(intermediateItems, row.itemName, row.iconPath || undefined), row);
      if (quantity === null) return 'unknown';
      if (quantity >= row.targetQty) return 'ok';
      return quantity > 0 ? 'partial' : 'missing';
    };
    const getGap = (row: DepotMatrixRow): number => {
      if (row.targetQty === null || row.targetQty === -1) return Infinity;
      const quantity = this.comparisonQuantity(this.quantitiesFor(intermediateItems, row.itemName, row.iconPath || undefined), row);
      return quantity === null ? Infinity : quantity - row.targetQty;
    };
    let rows = [...rowsByName.values()].filter(row => this.isTechAvailable(row.itemName, row.iconPath));
    if (this.filterStatus !== 'all') rows = rows.filter(row => getStatus(row) === this.filterStatus);
    if (this.hideOk) rows = rows.filter(row => getStatus(row) !== 'ok');
    if (this.searchQuery.trim()) {
      const query = this.searchQuery.trim().toLowerCase();
      rows = rows.filter(row => row.itemName.toLowerCase().includes(query));
    }
    if (this.sortByGap) rows.sort((left, right) => getGap(left) - getGap(right));
    const rowsBySection = new Map<string, DepotMatrixRow[]>();
    for (const row of rows) {
      const sectionRows = rowsBySection.get(row.sectionTitle) ?? [];
      sectionRows.push(row);
      rowsBySection.set(row.sectionTitle, sectionRows);
    }

    const renderHeader = (sectionRows: DepotMatrixRow[]): string => {
      const group = (sticky: boolean): string => `
        <th class="${sticky ? 'sticky left-0 z-10' : ''} bg-gray-800 text-left px-2 py-2 w-56">Item</th>
        ${depots.map(depot => `
          <th class="px-1.5 py-2 w-30 text-right">
            <span class="block text-gray-200 truncate">${escapeHtml(depot.name)}</span>
            <span class="block uppercase text-[10px] ${depot.role === 'front' ? 'text-cyan-400' : depot.role === 'intermediate' ? 'text-amber-400' : 'text-lime-400'}">${ROLE_LABELS[depot.role]}</span>
          </th>
        `).join('')}
        <th class="px-2 py-2 w-16 text-right">Target</th>
        <th class="px-2 py-2 w-16 text-right">Gap<br/><span class="italic text-gray-500 text-[9px] whitespace-nowrap">(total missing)</span></th>
        <th class="px-2 py-2 w-20 text-right" tabindex="0" data-quantity-tooltip="${this.quantityHeaderTooltip()}">Total${this.quantityUnitLabel(sectionRows)}<br/><span class="${ROLE_ACCENTS.backline.text}">B</span>+<span class="${ROLE_ACCENTS.intermediate.text}">M</span></th>
      `;
      return `
        <thead class="bg-gray-800 text-gray-300">
          <tr>
            ${group(true)}
            <th class="w-px p-0 border-l-2 border-gray-600"></th>
            ${group(false)}
          </tr>
        </thead>
      `;
    };

    const renderRowCells = (row: DepotMatrixRow, sticky: boolean, stripe: boolean): string => {
      const target = row.targetQty === -1 ? null : row.targetQty;
      const metadata = this.metadataFor(row.itemName, row.iconPath || undefined);
      const totalQuantity = this.quantitiesFor(this.aggregateItems(), row.itemName, row.iconPath || undefined);
      const calculatedTotal = this.comparisonQuantity(totalQuantity, row);
      const rowBg = stripe ? 'bg-gray-800/30' : '';
      const depotCells = depots.map(depot => {
        const quantity = this.quantitiesFor(this.aggregateEntries(depot.entries), row.itemName, row.iconPath || undefined);
        return `
          <td class="${rowBg} px-1.5 py-2 text-right tabular-nums" tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(quantity, depot.role === 'intermediate' ? target : null, metadata, row.isCrateTarget))}">
            <span class="text-gray-200">${this.comparisonQuantity(quantity, row) === null ? '—' : formatCrateQuantity(this.comparisonQuantity(quantity, row)!)}</span>
          </td>
        `;
      }).join('');
      const totalGap = target !== null && calculatedTotal !== null ? calculatedTotal - target : null;
      const gapDisplay = totalGap === null
        ? '<span class="text-gray-600">—</span>'
        : totalGap === 0
          ? '<span class="text-gray-500">0</span>'
          : totalGap > 0
            ? `<span class="text-blue-400">+${formatGapQuantity(totalGap)}</span>`
            : `<span class="text-red-400">${formatGapQuantity(totalGap)}</span>`;
      return `
        <td class="${sticky ? 'sticky left-0 z-10' : ''} ${rowBg} px-2 py-2">
          <div class="flex items-center gap-2" ${this.productionTooltipAttributes(row.itemName, row.iconPath)}>
            ${row.iconPath
              ? `<img src="${escapeHtml(row.iconPath)}" class="w-8 h-8 object-contain shrink-0" alt="" />`
              : `<span class="w-8 h-8 shrink-0 grid place-items-center rounded bg-gray-800 text-gray-600" aria-hidden="true">?</span>`}
            <div class="min-w-0">
              <span class="block text-gray-200 truncate">${escapeHtml(row.itemName)}${row.isCrateTarget && (metadata?.kind === 'vehicle' || metadata?.kind === 'structure') ? ' <span class="text-gray-500">(Crate)</span>' : ''}</span>
            </div>
          </div>
        </td>
        ${depotCells}
        <td class="${rowBg} px-2 py-2 text-right font-mono text-gray-400 tabular-nums">${row.targetQty === null ? '—' : target ?? 'On demand'}</td>
        <td class="${rowBg} px-2 py-2 text-right tabular-nums" tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(totalQuantity, target, metadata, row.isCrateTarget))}">${gapDisplay}</td>
        <td class="${rowBg} px-2 py-2 text-right font-medium text-gray-200 tabular-nums" tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(totalQuantity, null, metadata))}">${calculatedTotal === null ? '—' : formatCrateQuantity(calculatedTotal)}</td>
      `;
    };

    const renderEmptyRowCells = (): string =>
      '<td></td>'.repeat(depots.length + 4);

    return `
      ${sectionOrder.map(sectionTitle => {
        const sectionRows = rowsBySection.get(sectionTitle);
        if (!sectionRows) return '';
        const collapsed = this.collapsedSections.has(sectionTitle);
        const sectionColor = sectionRows[0].sectionColor;
        const pairs: [DepotMatrixRow, DepotMatrixRow | null][] = [];
        for (let i = 0; i < sectionRows.length; i += 2) {
          pairs.push([sectionRows[i], sectionRows[i + 1] ?? null]);
        }
        return `
          <div class="mb-3">
            <button class="section-toggle w-full flex items-center gap-2 py-1.5 px-2 rounded text-left text-sm font-semibold text-gray-300 hover:bg-gray-800/50 transition-colors"
                    data-section-key="${escapeHtml(sectionTitle)}">
              <svg class="w-3.5 h-3.5 shrink-0 text-gray-500 transition-transform ${collapsed ? '' : 'rotate-90'}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
              </svg>
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${escapeHtml(sectionColor)}"></span>
              <span>${escapeHtml(sectionTitle)}</span>
              <span class="text-xs text-gray-500 font-normal">${sectionRows.length} item${sectionRows.length !== 1 ? 's' : ''}</span>
            </button>
            <div class="${collapsed ? 'hidden' : ''}">
              <div class="rounded-lg border border-gray-700 overflow-x-auto">
                <table class="w-full table-fixed text-xs border-collapse">
                  ${renderHeader(sectionRows)}
                  <tbody class="divide-y divide-gray-700/50">
                    ${pairs.map(([left, right], i) => `
                      <tr class="hover:bg-gray-700/30 transition-colors">
                        ${renderRowCells(left, true, i % 2 === 1)}
                        <td class="${i % 2 === 1 ? 'bg-gray-800/30' : ''} w-px p-0 border-l-2 border-gray-600"></td>
                        ${right ? renderRowCells(right, false, i % 2 === 1) : renderEmptyRowCells()}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;
      }).join('')}
    `;
  }

  private renderTable(comparisonRows: readonly StockpileRow[]): string {
    if (!this.result) return '';

    const roleMaps = this.getRoleItemMaps();

    // Keep eligible production needs even if a custom template groups them under "Facility".
    const productionFilenames = new Set([...this.getMpfData(), ...this.getFactoryOnlyData()]
      .map(entry => canonicalIconFilename(entry.iconFilename)));
    const sectionOrder: string[] = [];
    const bySection = new Map<string, StockpileRow[]>();
    for (const row of comparisonRows) {
      if (row.sectionTitle.toLowerCase().includes('facility') && !productionFilenames.has(iconPathToMappingKey(row.iconPath))) continue;
      if (!bySection.has(row.sectionTitle)) {
        sectionOrder.push(row.sectionTitle);
        bySection.set(row.sectionTitle, []);
      }
      bySection.get(row.sectionTitle)!.push(row);
    }

    const visibleRows = (rows: StockpileRow[]): StockpileRow[] => {
      let filtered = this.filterStatus === 'all'
        ? rows
        : rows.filter(r => r.status === this.filterStatus);
      if (this.hideOk) {
        filtered = filtered.filter(r => r.status !== 'ok');
      }
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.trim().toLowerCase();
        filtered = filtered.filter(r => r.itemName?.toLowerCase().includes(q) ?? false);
      }
      if (this.sortByGap) {
        // Most missing first (largest negative gap), unknowns last
        filtered = [...filtered].sort((a, b) => {
          const gapA = a.status === 'unknown' || a.targetQty === -1 ? Infinity : a.stockpileQty - a.targetQty;
          const gapB = b.status === 'unknown' || b.targetQty === -1 ? Infinity : b.stockpileQty - b.targetQty;
          return gapA - gapB;
        });
      }
      return filtered;
    };

    let html = '';

    // Per-section collapsible tables
    for (const sectionTitle of sectionOrder) {
      const rows = bySection.get(sectionTitle)!;
      const unitLabel = this.quantityUnitLabel(rows);
      const visible = visibleRows(rows);
      if (visible.length === 0) continue;

      const collapsed = this.collapsedSections.has(sectionTitle);
      const sectionColor = rows[0].sectionColor;
      const ok      = rows.filter(r => r.status === 'ok').length;
      const partial = rows.filter(r => r.status === 'partial').length;
      const missing = rows.filter(r => r.status === 'missing').length;
      const known   = rows.filter(r => r.status !== 'unknown').length;
      const pct     = known > 0 ? Math.round((ok / known) * 100) : 0;
      const barColor = pct === 100 ? '#22c55e' : pct >= 50 ? '#eab308' : '#ef4444';

      html += `
        <div class="mb-3">
          <button class="section-toggle w-full flex items-center gap-2 text-sm font-semibold text-gray-300 mb-0 py-1.5 px-2 rounded hover:bg-gray-800/50 transition-colors text-left"
                  data-section-key="${escapeHtml(sectionTitle)}">
            <svg class="w-3.5 h-3.5 shrink-0 text-gray-500 transition-transform ${collapsed ? '' : 'rotate-90'}"
                 fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
            </svg>
            <span class="w-2.5 h-2.5 rounded-full inline-block shrink-0" style="background-color: ${escapeHtml(sectionColor)}"></span>
            ${escapeHtml(sectionTitle)}
            <span class="text-xs text-gray-500 font-normal">${rows.length} item${rows.length > 1 ? 's' : ''}</span>
            <span class="ml-auto flex items-center gap-3 text-xs font-normal">
              <span class="flex items-center gap-1.5">
                <span class="w-16 h-1.5 bg-gray-700 rounded-full overflow-hidden inline-block">
                  <span class="h-full rounded-full block transition-all duration-300" style="width: ${pct}%; background-color: ${barColor}"></span>
                </span>
                <span class="text-gray-400 tabular-nums w-7 text-right">${pct}%</span>
              </span>
              ${ok      > 0 ? `<span class="text-green-400">✓ ${ok}</span>`      : ''}
              ${partial > 0 ? `<span class="text-yellow-400">⚠ ${partial}</span>` : ''}
              ${missing > 0 ? `<span class="text-red-400">✗ ${missing}</span>`    : ''}
            </span>
          </button>
          <div class="${collapsed ? 'hidden' : ''}">
            <div class="rounded-lg overflow-hidden border border-gray-700">
              <table class="w-full text-sm">
                <thead>
                  <tr class="bg-gray-800 text-gray-400 text-xs">
                    <th class="text-left px-2 py-2 font-medium w-56" rowspan="2">Item</th>
                    <th class="text-center px-2 py-1 font-medium border-b border-gray-700/70" colspan="3" tabindex="0" data-quantity-tooltip="${this.quantityHeaderTooltip()}">Stockpile${unitLabel}</th>
                    <th class="text-right px-2 py-2 font-medium w-20" rowspan="2">Stockpile<br/><span class="${ROLE_ACCENTS.backline.text}">B</span>+<span class="${ROLE_ACCENTS.intermediate.text}">M</span></th>
                    <th class="text-right px-2 py-2 font-medium w-16" rowspan="2">Target</th>
                    <th class="text-right px-2 py-2 font-medium w-16" rowspan="2">Gap</th>
                    <th class="text-center px-2 py-2 font-medium w-24" rowspan="2">Status</th>
                    <th class="w-px p-0 border-l-2 border-gray-600" rowspan="2"></th>
                    <th class="text-left px-2 py-2 font-medium w-56" rowspan="2">Item</th>
                    <th class="text-center px-2 py-1 font-medium border-b border-gray-700/70" colspan="3" tabindex="0" data-quantity-tooltip="${this.quantityHeaderTooltip()}">Stockpile${unitLabel}</th>
                    <th class="text-right px-2 py-2 font-medium w-20" rowspan="2">Stockpile<br/><span class="${ROLE_ACCENTS.backline.text}">B</span>+<span class="${ROLE_ACCENTS.intermediate.text}">M</span></th>
                    <th class="text-right px-2 py-2 font-medium w-16" rowspan="2">Target</th>
                    <th class="text-right px-2 py-2 font-medium w-16" rowspan="2">Gap</th>
                    <th class="text-center px-2 py-2 font-medium w-24" rowspan="2">Status</th>
                  </tr>
                  <tr class="bg-gray-800 text-gray-500 text-[11px]">
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.backline.text}" title="Backline">B</th>
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.intermediate.text}" title="Main">M</th>
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.front.text}" title="Front">F</th>
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.backline.text}" title="Backline">B</th>
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.intermediate.text}" title="Main">M</th>
                    <th class="text-right px-2 py-1 font-medium w-10 ${ROLE_ACCENTS.front.text}" title="Front">F</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-700/50">
                  ${(() => {
                    const pairs: [StockpileRow, StockpileRow | null][] = [];
                    for (let i = 0; i < visible.length; i += 2) {
                      pairs.push([visible[i], visible[i + 1] ?? null]);
                    }
                    return pairs.map(([left, right], i) => `
                      <tr class="${i % 2 === 1 ? 'bg-gray-800/30' : ''} hover:bg-gray-700/30 transition-colors">
                        ${this.renderRowCells(left, roleMaps)}
                        <td class="w-px p-0 border-l-2 border-gray-600"></td>
                        ${right ? this.renderRowCells(right, roleMaps) : this.renderEmptyCells()}
                      </tr>
                    `).join('');
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    // Surplus section — also collapsible; hidden when hideOk is active
    const surplus = this.result.surplus.filter(item => this.matchesOfficialFaction(item.itemName) && this.isTechAvailable(item.itemName));
    if (surplus.length > 0 && this.filterStatus === 'all' && !this.hideOk) {
      const surplusKey = '__surplus__';
      const collapsed  = this.collapsedSections.has(surplusKey);
      html += `
        <div class="mb-3">
          <button class="section-toggle w-full flex items-center gap-2 text-sm font-semibold text-gray-500 py-1.5 px-2 rounded hover:bg-gray-800/30 transition-colors text-left"
                  data-section-key="${surplusKey}">
            <svg class="w-3.5 h-3.5 shrink-0 text-gray-600 transition-transform ${collapsed ? '' : 'rotate-90'}"
                 fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
            </svg>
            <span class="w-2.5 h-2.5 rounded-full bg-gray-600 inline-block shrink-0"></span>
            Not in template
            <span class="text-xs text-gray-600 font-normal">${surplus.length} item${surplus.length > 1 ? 's' : ''} with qty &gt; 0</span>
          </button>
          <div class="${collapsed ? 'hidden' : ''}">
            <div class="rounded-lg overflow-hidden border border-gray-700/50">
              <table class="w-full text-sm">
                <thead>
                  <tr class="bg-gray-800/50 text-gray-500 text-xs">
                    <th class="text-left px-3 py-2 font-medium">Item</th>
                    <th class="text-right px-3 py-2 font-medium w-20">Stockpile</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-700/30">
                  ${surplus.map(s => `
                    <tr class="text-gray-400 hover:bg-gray-800/30 transition-colors">
                      <td class="px-3 py-1.5">${escapeHtml(s.itemName)}</td>
                      <td class="px-3 py-1.5 text-right font-mono text-xs whitespace-nowrap">${[
                        s.crates > 0 ? `${s.crates} crate${s.crates === 1 ? '' : 's'}` : '',
                        s.units > 0 ? `${s.units} unit${s.units === 1 ? '' : 's'}` : '',
                      ].filter(Boolean).join(' + ')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    return html;
  }

  private renderRowCells(row: StockpileRow, roleMaps: Record<DepotRole, Map<string, number>>): string {
    const isUnknown = row.status === 'unknown';
    const cellClass = isUnknown ? 'text-gray-600' : 'text-gray-300';
    const metadata = row.itemName ? this.metadataFor(row.itemName, row.iconPath) : undefined;

    const statusBadge = isUnknown
      ? '<span class="text-sm text-gray-600">—</span>'
      : row.status === 'ok'
        ? '<span class="text-sm font-medium text-green-400">✓ OK</span>'
        : row.status === 'partial'
          ? '<span class="text-sm font-medium text-yellow-400">⚠ Partial</span>'
          : '<span class="text-sm font-medium text-red-400">✗ Missing</span>';

    const itemLabel = row.itemName
      ? `${escapeHtml(row.itemName)}${row.isCrateTarget && (this.getQuantityMode() === 'legacy' || metadata?.kind === 'vehicle' || metadata?.kind === 'structure') ? ' <span class="text-xs text-gray-500 ml-1">(Crate)</span>' : ''}`
      : `<span class="text-gray-600 text-xs font-mono" title="No mapping found">${escapeHtml(row.iconPath.split('/').pop() ?? '')}</span>`;

    const targetDisplay = row.targetQty === -1
      ? '<span class="text-gray-500 text-xs whitespace-nowrap">On demand</span>'
      : `${row.targetQty}`;

    const roleQtyDisplay = (role: DepotRole): string => {
      if (!row.itemName || (isUnknown && this.getQuantityMode() === 'legacy')) return '<span class="text-gray-600">—</span>';
      const quantity = this.quantitiesFor(roleMaps[role], row.itemName, row.iconPath);
      const value = this.comparisonQuantity(quantity, row);
      return `<span class="cursor-help" tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(quantity, null, metadata))}">${value === null ? '—' : formatCrateQuantity(value)}</span>`;
    };

    const stockpileDisplay = isUnknown
      ? '<span class="text-gray-600">—</span>'
      : `<span class="${row.status === 'ok' ? 'text-green-400' : row.status === 'partial' ? 'text-yellow-400' : 'text-red-400'}">${formatCrateQuantity(row.stockpileQty)}</span>`;

    let gapDisplay: string;
    if (isUnknown || row.targetQty === -1) {
      gapDisplay = '<span class="text-gray-600">—</span>';
    } else {
      const gap = row.stockpileQty - row.targetQty;
      if (gap === 0) {
        gapDisplay = '<span class="text-gray-500">0</span>';
      } else if (gap > 0) {
        gapDisplay = `<span class="text-blue-400">+${formatGapQuantity(gap)}</span>`;
      } else {
        gapDisplay = `<span class="text-red-400">${formatGapQuantity(gap)}</span>`;
      }
    }

    return `
      <td class="px-2 py-1.5">
        <div class="flex items-center gap-2" ${this.productionTooltipAttributes(row.itemName, row.iconPath)}>
          <img src="${escapeHtml(row.iconPath)}"
               class="w-12 h-12 object-contain shrink-0 ${isUnknown ? 'opacity-25' : ''}"
               alt="" />
          <span class="truncate ${cellClass}">${itemLabel}</span>
        </div>
      </td>
      <td class="px-2 py-1.5 text-right font-mono text-xs text-gray-500">${roleQtyDisplay('backline')}</td>
      <td class="px-2 py-1.5 text-right font-mono text-xs text-gray-500">${roleQtyDisplay('intermediate')}</td>
      <td class="px-2 py-1.5 text-right font-mono text-xs text-gray-500">${roleQtyDisplay('front')}</td>
      <td class="px-2 py-1.5 text-right font-mono text-sm ${cellClass}" ${row.quantities ? `tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(row.quantities, null, metadata))}"` : ''}>${stockpileDisplay}</td>
      <td class="px-2 py-1.5 text-right font-mono text-sm text-gray-400">${targetDisplay}</td>
      <td class="px-2 py-1.5 text-right font-mono text-sm ${cellClass}" ${row.quantities ? `tabindex="0" data-quantity-tooltip="${escapeHtml(this.quantityTooltip(row.quantities, row.targetQty, metadata, row.isCrateTarget))}"` : ''}>${gapDisplay}</td>
      <td class="px-2 py-1.5 text-center">${statusBadge}</td>
    `;
  }

  private renderEmptyCells(): string {
    return '<td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>';
  }

  // ─── Events ───────────────────────────────────────────────────────────────

  // ─── Shortage / Todolist generation ─────────────────────────────────────────

  private buildShortageData(
    includedRoles: ReadonlySet<DepotRole> = this.calculationRoles,
    deductBackline = true,
    briefing?: FarmProdChoices,
  ): ProductionShortages {
    const mpfRows: MpfShortage[] = [];
    const factoryRows: FactoryShortage[] = [];
    const otherRows: StockpileRow[] = [];
    const briefingRows: FarmProdItem[] = [];
    const refineryStock: FarmProdMaterialStock[] = [];
    const result = { mpfRows, factoryRows, otherRows, briefingRows, refineryStock };
    if (!this.result) return result;

    const includedEntries = this.csvEntries.filter(entry => includedRoles.has(entry.role));
    const includedItems = this.aggregateEntries(includedEntries);
    const legacy = this.getQuantityMode() === 'legacy';
    const targets = this.compare(this.getSections(), includedItems).rows.filter(row =>
      row.itemName && row.targetQty !== -1 && row.status !== 'unknown' && (briefing || row.status !== 'ok'),
    );
    const briefingTargets = new Map<string, { row: StockpileRow; quantity: number }>();
    if (briefing) {
      for (const row of targets) {
        const key = iconPathToMappingKey(row.iconPath);
        const quantity = !legacy && row.isCrateTarget ? row.targetQty * (row.quantities?.unitsPerCrate ?? 1) : row.targetQty;
        // The same item can appear in more than one custom template section.
        // One stock count meets all of its targets once it reaches the largest one.
        const previous = briefingTargets.get(key);
        if (!previous || quantity > previous.quantity) briefingTargets.set(key, { row, quantity });
      }
    }
    const mpfEntries = new Map(this.getMpfData().map(entry => [canonicalIconFilename(entry.iconFilename), entry]));
    const factories = briefing
      ? factoryTodoEntries(store.itemData, store.icons, store.mpfData)
      : this.getFactoryOnlyData();
    const factoryEntries = new Map(factories.map(entry => [entry.iconFilename, entry]));
    const refineryMaterials = new Map(MATERIAL_KEYS.map(material => [
      canonicalIconFilename(MATERIALS[material].iconFilename), material,
    ]));

    // Deducting Backline stock only makes sense if Backline isn't already part
    // of the included roles (otherwise its stock is already counted in the gap).
    const shouldDeductBackline = deductBackline && !includedRoles.has('backline');
    const backlineItems = shouldDeductBackline
      ? this.aggregateEntries(this.csvEntries.filter(entry => entry.role === 'backline')) : null;

    if (briefing) {
      for (const [key, material] of refineryMaterials) {
        const definition = MATERIALS[material];
        const target = briefingTargets.get(key)?.row;
        const itemName = target?.itemName ?? definition.name;
        const iconPath = target?.iconPath ?? resolveIconPath(`/assets/icons/${key}`, getBaseUrl());
        if (!this.isTechAvailable(itemName, iconPath)) continue;
        const stock = this.quantitiesFor(includedItems, itemName, iconPath);
        const backline = backlineItems && this.quantitiesFor(backlineItems, itemName, iconPath);
        const capacity = stock.unitsPerCrate ?? definition.crateCapacity;
        const units = (quantity: StockQuantities) => quantity.totalUnits
          ?? (legacy ? (quantity.equivalentCrates ?? 0) * capacity : quantity.crates * capacity + quantity.units);
        refineryStock.push({
          material, key, name: definition.label, iconPath,
          stockUnits: units(stock) + (backline ? units(backline) : 0),
          reserveUnits: target ? target.targetQty * (legacy || target.isCrateTarget ? capacity : 1) : null,
        });
      }
    }

    for (const row of briefing ? [...briefingTargets.values()].map(target => target.row) : targets) {
      if (!row.itemName) continue;
      const filename = iconPathToMappingKey(row.iconPath);
      if (briefing && refineryMaterials.has(filename)) continue;
      const mpf = mpfEntries.get(filename);
      const factory = factoryEntries.get(filename);
      const available = this.isTechAvailable(row.itemName, row.iconPath);
      const canSwitchSource = !!(mpf && factory);
      const defaultSource: ProductionSource = factory && (!mpf || (briefing && FARM_PROD_FACTORY_DEFAULTS.has(factory.itemName)))
        ? 'factory' : 'mpf';
      const chooseFactory = factory && (!mpf || (briefing?.sources.get(filename) ?? defaultSource) === 'factory');
      const entry = chooseFactory ? undefined : mpf;
      const factoryEntry = chooseFactory ? factory : undefined;

      if (entry || factoryEntry) {
        // MPF output stays in crates, even when the template requests individual vehicles.
        const stock = this.quantitiesFor(includedItems, row.itemName, row.iconPath);
        const backline = backlineItems
          ? this.quantitiesFor(backlineItems, row.itemName, row.iconPath)
          : null;
        const usesCrates = legacy || row.isCrateTarget;
        const plan = calculateCrateShortage(row.targetQty, stock, backline, entry?.maxCrates ?? 1, usesCrates);
        if (!plan) { if (available && row.status !== 'ok') otherRows.push(row); continue; }
        const { cratesNeeded, backlineAvailable, toProduce, orderCount } = plan;
        const countedStock = stockQuantityForTarget(stock, usesCrates) ?? row.stockpileQty;
        const backlineQuantity = usesCrates ? backlineAvailable : backlineAvailable * (stock.unitsPerCrate ?? 1);
        const suggestedPriority = farmProdStockPriority(countedStock + backlineQuantity, row.targetQty);
        const priority = briefing?.priorities.get(filename) ?? suggestedPriority;
        if (briefing && available) {
          const facts = {
            key: filename, iconPath: row.iconPath, stock: countedStock, target: row.targetQty,
            targetUnit: usesCrates ? 'crates' as const : 'units' as const, priority,
            backline: backlineQuantity,
          };
          briefingRows.push({
            ...facts, name: row.itemName, remaining: Math.ceil(toProduce),
            category: entry?.itemCategory ?? factoryEntry!.category,
            defaultSource, source: entry ? 'mpf' : 'factory', canSwitchSource, overridden: briefing.overrides.has(filename),
          });
        }
        const willProduce = available && toProduce > 0 && (!briefing || priority !== 'pause');
        // Stock already available in Backline remains actionable even for paused or locked items.
        if (backlineAvailable <= 0 && !willProduce) continue;
        const need = { row, itemName: row.itemName, cratesNeeded, backlineAvailable, toProduce: willProduce ? toProduce : 0 };
        if (entry) mpfRows.push({ ...need, entry, orderCount: willProduce ? orderCount : 0 });
        if (factoryEntry) factoryRows.push({ ...need, entry: factoryEntry });
      } else if (row.status !== 'ok' && available && !row.sectionTitle.toLowerCase().includes('facility')) {
        otherRows.push(row);
      }
    }

    return result;
  }

  /**
   * Wires an Escape-key listener that triggers `close`, and returns a wrapped
   * close function that also removes the listener (call it from every close path:
   * close button, backdrop click, successful action, etc.).
   */
  private attachEscapeClose(close: () => void): () => void {
    const handler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') wrappedClose();
    };
    window.addEventListener('keydown', handler);
    const wrappedClose = (): void => {
      window.removeEventListener('keydown', handler);
      close();
    };
    return wrappedClose;
  }

  private showLoadCsvModal(): void {
    if (!this.readyForChanges()) return;
    this.closeSourceDialog();
    if (document.getElementById('csv-load-modal')) {
      this.importModal?.focus();
      return;
    }
    const knownItemNames = new Set([
      ...Object.values(this.iconMapping),
      ...store.itemData.map(item => item.itemName),
      ...this.getMpfData().map(item => item.itemName),
    ]);
    this.importModal = new StockpileImportModal({
      existing: this.csvEntries,
      parse: parseCSV,
      knownItemNames,
      onImport: (snapshots, frenchDetected) => {
        this.withCsvUndo('Import stockpile snapshots', () => {
          this.csvEntries = snapshots;
          this.result = this.compare();
          this.saveCSV();
          this.filterStatus = 'all';
          this.render();
          if (frenchDetected) showFrenchWarningToast();
        });
      },
    });
  }

  private showTodolistModal(): void {
    if (!this.container) return;
    this.closeTodolistModal?.();
    const roles: DepotRole[] = ['backline', 'intermediate', 'front'];
    let includedRoles = new Set(this.calculationRoles);
    let activeSource: TodolistTab = 'mpf';
    const customTitles: Record<ProductionSource, string | null> = { mpf: null, factory: null };
    const depots = this.getDepots();
    const depotNames = (role: DepotRole) => depots.filter(depot => depot.role === role).map(depot => depot.name);
    const depotChoices = { backline: depotNames('backline'), intermediate: depotNames('intermediate'), front: depotNames('front') };
    let useBriefingPlan = false;
    let editPending = false;
    let deductBackline = (() => { try { const saved = localStorage.getItem(DEDUCT_BACKLINE_KEY); return saved === null ? true : saved === '1'; } catch { return true; } })();
    const contextData = JSON.stringify({
      snapshots: this.csvEntries.map(({ depotName, role, header, items }) => [depotName, role, header?.date, [...items].sort(([a], [b]) => a.localeCompare(b))]),
      template: [store.stockpileTplSource, store.stockpileTplFileName, this.getQuantityMode(),
        this.getSections().flatMap(section => section.icons.map(icon => [icon.filename, icon.subtype, icon.quantity]))],
    });
    const contextSignature = () => JSON.stringify([
      contextData, [...includedRoles].sort(), deductBackline,
      store.tech.enabled ? this.result?.rows.filter(row => this.isTechAvailable(row.itemName, row.iconPath)).map(row => row.iconPath) : null,
    ]);
    const sessionDraft = this.farmProdDraft ?? {
      briefing: {
        title: `LOGISTIC FARM/PROD ORG ${formatDateDDMM(new Date())}`,
        depots: { backline: '', intermediate: '', front: '' },
        showCovered: true,
      },
      choices: { priorities: new Map(), sources: new Map(), overrides: new Set<string>() },
      openMpfCategories: new Set<string>(),
      context: contextSignature(),
    };
    const { briefing: briefingDraft, choices: briefingChoices, openMpfCategories } = sessionDraft;
    for (const role of roles) {
      if (!depotChoices[role].includes(briefingDraft.depots[role])) briefingDraft.depots[role] = depotChoices[role][0] ?? '';
    }
    const keepBriefingDraft = () => {
      if (!this.farmProdDraft) sessionDraft.context = contextSignature();
      this.farmProdDraft = sessionDraft;
    };
    let briefingSearch = '';
    let stockSettingsOpen = false;
    const depotCounts = new Map(roles.map(role => [role, new Set(this.csvEntries.filter(entry => entry.role === role).map(entry => entry.depotName)).size]));
    const modal = document.createElement('div'); modal.id = 'shortage-modal'; modal.className = 'work-dialog-host';
    const panel = document.createElement('dialog'); panel.className = 'work-dialog generate-work-dialog';
    panel.setAttribute('role', 'dialog'); panel.setAttribute('data-pause-workspace-history', '');
    panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'shortage-modal-title');
    modal.append(panel); document.body.append(modal);
    const movement = attachModalMovement(panel);
    let close = () => {};
    const renderModal = (): void => {
      const restoreFocus = rememberWindowFocus(panel);
      const briefingScroll = panel.querySelector('.farm-prod-scroll')?.scrollTop ?? 0;
      const previewScroll = panel.querySelector('#shortage-preview')?.scrollTop ?? 0;
      if (!briefingSearch.trim()) rememberFarmProdDisclosure(panel, openMpfCategories);
      const currentSettings = panel.querySelector<HTMLDetailsElement>('#farm-stock-settings');
      if (currentSettings) stockSettingsOpen = currentSettings.open;
      const isBriefing = activeSource === 'farm-prod';
      const { mpfRows, factoryRows, otherRows, briefingRows, refineryStock } = this.buildShortageData(
        includedRoles, deductBackline, useBriefingPlan ? briefingChoices : undefined,
      );
      const includedDepots = new Set(this.csvEntries.filter(entry => includedRoles.has(entry.role)).map(entry => entry.depotName));
      const defaultTitle = includedDepots.size === 1 ? `TODOLIST ${[...includedDepots][0]}` : 'TODOLIST';
      const title = activeSource === 'farm-prod' ? briefingDraft.title
        : customTitles[activeSource] ?? `${TODOLIST_TAB_LABELS[activeSource].toUpperCase()} ${defaultTitle}`;
      const mpfToProduce = mpfRows.filter(row => row.orderCount > 0);
      const factoryToProduce = factoryRows.filter(row => row.toProduce > 0);
      const craftableCount = activeSource === 'mpf' ? mpfToProduce.length : factoryToProduce.length;
      const backlineRows = (activeSource === 'mpf' ? mpfRows : factoryRows).filter(row => row.backlineAvailable > 0);
      const mpfTotal = productionNeedTotals(mpfToProduce, []);
      const factoryTotal = productionNeedTotals([], factoryToProduce, useBriefingPlan);
      const briefingTotal = isBriefing ? productionNeedTotals(mpfToProduce, factoryToProduce, true) : null;
      const refinery = briefingTotal ? refineryStock.map(stock => {
        const workshopUnits = briefingTotal[stock.material];
        return {
          ...stock, workshopUnits,
          suggestedStatus: farmProdRefineryStatus(stock.stockUnits, stock.reserveUnits, workshopUnits),
          priorityOverride: briefingChoices.priorities.get(stock.key),
        };
      }).filter(row => row.reserveUnits !== null || row.workshopUnits > 0) : [];
      const generateText = (exportTitle: string): string => {
        switch (activeSource) {
          case 'farm-prod': return renderFarmProdBriefing(briefingDraft, briefingRows, refinery);
          case 'mpf': return renderMpfProductionNeeds(mpfRows, exportTitle);
          case 'factory': return renderFactoryProductionNeeds(factoryRows, exportTitle, new Date(), useBriefingPlan);
        }
      };
      let exportTitle = title;
      let discordText = generateText(exportTitle);
      const activeTotal = activeSource === 'mpf' ? mpfTotal : factoryTotal;
      const materialCrates = MATERIAL_KEYS.filter(material => activeTotal[material] > 0)
        .map(material => `${Math.ceil(activeTotal[material] / MATERIALS[material].crateCapacity)} ${MATERIALS[material].label.replace(/s$/, '')} crate(s)`);
      const roleSummary = roles.filter(role => includedRoles.has(role)).map(role => ROLE_LABELS[role]).join(' + ');
      const hasBackline = this.csvEntries.some(entry => entry.role === 'backline');
      const roleControls = `
        <div class="flex flex-wrap items-center gap-4"><span class="text-xs font-medium">Stock included in calculation</span>
          ${roles.map(role => `<label class="flex items-center gap-1.5 text-xs"><input id="todolist-role-${role}" class="todolist-role-toggle accent-blue-500" type="checkbox" value="${role}" ${includedRoles.has(role) ? 'checked' : ''}>${ROLE_LABELS[role]} <span class="text-gray-500">(${depotCounts.get(role)})</span></label>`).join('')}
        </div>`;
      const deductionControl = hasBackline && !includedRoles.has('backline') ? `<label class="flex items-center gap-1.5 text-xs"><input id="deduct-backline-toggle" class="accent-blue-500" type="checkbox" ${deductBackline ? 'checked' : ''}>Deduct available Backline stock from production</label>` : '';
      const planStatus = useBriefingPlan
        ? `<div class="farm-prod-active"><span>MPF and Factory lists use the Farm / Prod plan.</span><button type="button" id="reset-farm-prod">Use standard production lists</button></div>` : '';
      const scopeDepots = (selected: DepotGroup[], showRole = true) => selected.map(depot => {
        const date = formatOldestSnapshotDate(depot.entries);
        return `<span><strong>${showRole ? `${ROLE_LABELS[depot.role]} ` : ''}${escapeHtml(depot.name)}</strong> · ${date === '—' ? 'Snapshot date unavailable' : escapeHtml(date)}</span>`;
      }).join('');
      const countedDepots = isBriefing ? depots.filter(depot => includedRoles.has(depot.role)) : [];
      const backlineDepots = isBriefing && deductBackline && !includedRoles.has('backline') ? depots.filter(depot => depot.role === 'backline') : [];
      const templateName = ({
        current: 'Current template', official: 'Official (W)', 'official-colonial': 'Official (C)',
        file: this.externalTemplateFileName ?? 'Imported template',
      })[store.stockpileTplSource];
      const contextChanged = useBriefingPlan && this.farmProdDraft === sessionDraft && sessionDraft.context !== contextSignature();
      panel.classList.toggle('farm-prod-dialog', isBriefing);
      panel.innerHTML = `
        <header id="shortage-titlebar" data-modal-move tabindex="0" class="work-titlebar modal-titlebar">
          ${workWindowIcon('clipboard')}<div><h2 id="shortage-modal-title">Generate Todolist</h2><p>${mpfToProduce.length} MPF items · ${factoryToProduce.length} Factory items</p></div>
          <div class="tech-titlebar-actions">${techTrackingStatus(store.tech.enabled)}
            <button type="button" id="close-shortage-modal" aria-label="Close Generate Todolist">×</button>
          </div>
        </header>
        <nav class="production-needs-tabs" role="tablist" aria-label="Todolist format">
          ${TODOLIST_TABS.map(source => `<button id="shortage-tab-${source}" type="button" role="tab" aria-selected="${activeSource === source}" aria-controls="shortage-production-panel" tabindex="${activeSource === source ? '0' : '-1'}" data-production-source="${source}">${TODOLIST_TAB_LABELS[source]}${source === 'farm-prod' ? '' : ` <span>${source === 'mpf' ? mpfToProduce.length : factoryToProduce.length}</span>`}</button>`).join('')}
        </nav>
        ${isBriefing ? `<div class="work-scope farm-prod-context">
          <div>
            <h3>Stock used in calculation <span class="farm-prod-template">· ${escapeHtml(templateName)}</span></h3>
            <p class="farm-prod-scope-line" id="todolist-role-summary"><span>Counted</span> ${scopeDepots(countedDepots) || '<strong>No snapshots loaded for the selected roles</strong>'}</p>
            ${backlineDepots.length ? `<p class="farm-prod-scope-line"><span>Backline deducted</span> ${scopeDepots(backlineDepots, false)}</p>` : ''}
            <details id="farm-stock-settings" ${stockSettingsOpen ? 'open' : ''}>
              <summary>Calculation settings</summary><div class="space-y-2">${roleControls}${deductionControl}</div>
            </details>
          </div>
          <div>
            <h3>Depots shown in Discord</h3>
            <div class="farm-prod-fields">${renderFarmProdDepots(briefingDraft, depotChoices)}</div>
          </div>
          ${planStatus}
        </div>` : `<div class="work-scope space-y-2">
          ${roleControls}
          <p id="todolist-role-summary" class="text-xs text-gray-500">Counting ${includedDepots.size} depot${includedDepots.size !== 1 ? 's' : ''}: ${roleSummary}${includedDepots.size ? ` — ${[...includedDepots].map(escapeHtml).join(', ')}` : ''}</p>
          ${deductionControl}
          ${planStatus}
        </div>`}
        ${contextChanged ? `<div class="work-alert farm-prod-review"><span role="status">Stocks, template or settings changed. The plan was recalculated. Review your saved choices.</span><button id="review-farm-prod" type="button">Mark reviewed</button></div>` : ''}
        <div id="shortage-production-panel" role="tabpanel" aria-labelledby="shortage-tab-${activeSource}" class="generate-work-body">
          <section class="generate-preview-section work-group" data-production-preview="${activeSource}"><h3>Discord preview</h3>
            <label class="text-xs text-gray-400 mb-1" for="todolist-export-title">Title</label>
            <input id="todolist-export-title" type="text" maxlength="${isBriefing ? 160 : 500}" value="${escapeHtml(title)}" class="w-full bg-gray-900 border border-gray-600 rounded px-3 py-2 mb-2 text-sm">
            ${isBriefing ? `<label class="farm-prod-check"><input id="farm-show-covered" type="checkbox" ${briefingDraft.showCovered ? 'checked' : ''}> Include covered items</label>` : ''}
            <pre id="shortage-preview" data-raw="${escapeHtml(discordText)}" class="work-preview" aria-live="polite">${renderDiscordPreviewHtml(discordText)}</pre>
            <textarea id="discord-textarea" readonly hidden>${escapeHtml(discordText)}</textarea>
          </section>
          ${isBriefing ? renderFarmProdEditor(briefingRows, refinery, briefingDraft, briefingSearch, openMpfCategories) : `<aside class="generate-work-side">
            ${backlineRows.length ? `<section class="work-group"><h3>Available in Backline · ${backlineRows.length}</h3><p class="work-section-help">Transport these instead of producing them. Quantities are in crates.</p><div class="work-side-list">${backlineRows.map(({ row, backlineAvailable }) => `<div class="work-asset-line"><img src="${escapeHtml(row.iconPath)}" alt=""><span>${escapeHtml(row.itemName ?? '')}</span><strong class="text-emerald-300">${formatCrateQuantity(backlineAvailable)}</strong></div>`).join('')}</div></section>` : ''}
            <section class="work-group"><h3>Other needs · ${otherRows.length}</h3><p class="work-section-help">Needs outside MPF / Factory production or with unknown crate quantities. Source these separately.</p><div class="work-side-list">${otherRows.length ? otherRows.map(row => `<div class="work-asset-line"><img src="${escapeHtml(row.iconPath)}" alt=""><span>${escapeHtml(row.itemName ?? '')}</span><strong class="text-red-300">−${formatCrateQuantity(Math.abs(row.stockpileQty - row.targetQty))} ${this.getQuantityMode() === 'legacy' || row.isCrateTarget ? 'crates' : 'units'}</strong></div>`).join('') : '<p class="work-section-help">None — all missing items have a production plan.</p>'}</div></section>
          </aside>`}
        </div>
        <footer class="work-footer">
          ${briefingTotal
            ? `<div class="generate-totals"><strong>MPF + Factory materials</strong><p>${formatProductionMaterials(briefingTotal)}</p></div><p id="farm-discord-length" class="farm-prod-length" role="status"></p>`
            : `<div class="generate-totals" data-production-totals="${activeSource}"><strong>${craftableCount} items to produce — total = ${formatProductionMaterials(activeTotal)}</strong>${materialCrates.length ? `<p>≈ ${materialCrates.join(' / ')}</p>` : ''}</div>`}
          ${activeSource === 'mpf' ? `<button id="edit-mpf-todolist" type="button" ${craftableCount && !editPending ? '' : 'disabled'}>Edit MPF</button>` : ''}
          <button id="copy-discord-text" type="button" class="work-primary" ${isBriefing || craftableCount ? '' : 'disabled'}>Copy Discord text</button>
        </footer>`;
      filterFarmProdEditor(panel, briefingSearch, openMpfCategories);
      movement.refresh(); if (panel.open) restoreFocus();
      const editorScroll = panel.querySelector('.farm-prod-scroll');
      if (editorScroll) editorScroll.scrollTop = briefingScroll;
      const preview = panel.querySelector<HTMLElement>('#shortage-preview')!;
      preview.scrollTop = previewScroll;
      const copyButton = panel.querySelector<HTMLButtonElement>('#copy-discord-text')!;
      const updateBriefingStatus = (): void => {
        const counter = panel.querySelector<HTMLElement>('#farm-discord-length');
        if (!counter) return;
        const overLimit = discordText.length > FORGE_TODOLIST_LIMIT;
        counter.textContent = overLimit ? `Shorten the briefing by ${discordText.length - FORGE_TODOLIST_LIMIT} characters for 11eForge.`
          : `${discordText.length} / ${FORGE_TODOLIST_LIMIT} · 11eForge`;
        counter.classList.toggle('farm-prod-error', overLimit);
        copyButton.disabled = overLimit;
      };
      const updatePreview = (): void => {
        discordText = generateText(exportTitle);
        preview.innerHTML = renderDiscordPreviewHtml(discordText);
        preview.dataset.raw = discordText;
        panel.querySelector<HTMLTextAreaElement>('#discord-textarea')!.value = discordText;
        updateBriefingStatus();
      };
      updateBriefingStatus();
      panel.querySelector('#close-shortage-modal')?.addEventListener('click', () => close());
      panel.querySelector<HTMLInputElement>('#todolist-export-title')?.addEventListener('input', event => {
        exportTitle = (event.target as HTMLInputElement).value;
        if (activeSource === 'farm-prod') {
          briefingDraft.title = exportTitle;
          keepBriefingDraft();
        } else customTitles[activeSource] = exportTitle;
        updatePreview();
      });
      const selectSource = (source: TodolistTab): void => {
        if (source === 'farm-prod') useBriefingPlan = true;
        if (source !== activeSource) { activeSource = source; renderModal(); }
        panel.querySelector<HTMLButtonElement>(`#shortage-tab-${source}`)?.focus();
      };
      panel.querySelectorAll<HTMLButtonElement>('[data-production-source]').forEach(button => {
        button.addEventListener('click', () => selectSource(button.dataset.productionSource as TodolistTab));
        button.addEventListener('keydown', event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const index = TODOLIST_TABS.indexOf(activeSource);
          const step = event.key === 'ArrowLeft' ? -1 : 1;
          selectSource(event.key === 'Home' ? TODOLIST_TABS[0] : event.key === 'End' ? TODOLIST_TABS.at(-1)!
            : TODOLIST_TABS[(index + step + TODOLIST_TABS.length) % TODOLIST_TABS.length]);
        });
      });
      panel.querySelector('#reset-farm-prod')?.addEventListener('click', () => {
        useBriefingPlan = false;
        if (activeSource === 'farm-prod') selectSource('mpf');
        else { renderModal(); selectSource(activeSource); }
      });
      panel.querySelector('#review-farm-prod')?.addEventListener('click', () => {
        sessionDraft.context = contextSignature();
        renderModal();
        panel.querySelector<HTMLButtonElement>(`#shortage-tab-${activeSource}`)?.focus();
      });
      panel.querySelector<HTMLInputElement>('#farm-prod-search')?.addEventListener('input', event => {
        if (!briefingSearch.trim()) rememberFarmProdDisclosure(panel, openMpfCategories);
        briefingSearch = (event.target as HTMLInputElement).value;
        filterFarmProdEditor(panel, briefingSearch, openMpfCategories);
        const scroll = panel.querySelector('.farm-prod-scroll');
        if (scroll) scroll.scrollTop = 0;
      });
      panel.querySelectorAll<HTMLSelectElement>('[data-farm-depot]').forEach(input => input.addEventListener('change', () => {
        briefingDraft.depots[input.dataset.farmDepot as DepotRole] = input.value;
        keepBriefingDraft();
        updatePreview();
      }));
      panel.querySelector<HTMLInputElement>('#farm-show-covered')?.addEventListener('change', event => {
        briefingDraft.showCovered = (event.target as HTMLInputElement).checked;
        keepBriefingDraft();
        renderModal();
      });
      panel.querySelectorAll<HTMLSelectElement>('[data-farm-source]').forEach(input => input.addEventListener('change', () => {
        briefingChoices.sources.set(input.dataset.farmSource!, input.value as ProductionSource);
        keepBriefingDraft();
        renderModal();
      }));
      panel.querySelectorAll<HTMLSelectElement>('[data-farm-priority]').forEach(input => input.addEventListener('change', () => {
        const key = input.dataset.farmPriority!;
        if (input.value === 'auto') briefingChoices.priorities.delete(key);
        else briefingChoices.priorities.set(key, input.value as FarmProdPriority);
        keepBriefingDraft();
        renderModal();
      }));
      panel.querySelectorAll<HTMLButtonElement>('[data-farm-add-override]').forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.farmAddOverride!;
        briefingChoices.overrides.add(key);
        keepBriefingDraft();
        renderModal();
        document.getElementById(`farm-remove-${key}`)?.focus();
      }));
      panel.querySelectorAll<HTMLButtonElement>('[data-farm-remove-override]').forEach(button => button.addEventListener('click', () => {
        const key = button.dataset.farmRemoveOverride!;
        briefingChoices.overrides.delete(key);
        briefingChoices.priorities.delete(key);
        briefingChoices.sources.delete(key);
        keepBriefingDraft();
        renderModal();
        const addButton = document.getElementById(`farm-add-${key}`);
        const summary = addButton?.closest('details')?.querySelector('summary');
        (summary ?? addButton ?? panel.querySelector<HTMLElement>('#farm-show-covered'))?.focus();
      }));
      panel.querySelectorAll<HTMLInputElement>('.todolist-role-toggle').forEach(input => input.addEventListener('change', () => {
        if (!this.setCalculationRole(input.value as DepotRole, input.checked)) { input.checked = true; return; }
        includedRoles = new Set(this.calculationRoles); this.render(); renderModal();
      }));
      panel.querySelector<HTMLInputElement>('#deduct-backline-toggle')?.addEventListener('change', event => {
        deductBackline = (event.target as HTMLInputElement).checked;
        writeLocalValue(DEDUCT_BACKLINE_KEY, deductBackline ? '1' : '0'); renderModal();
      });
      panel.querySelector<HTMLButtonElement>('#edit-mpf-todolist')?.addEventListener('click', async event => {
        if (editPending || activeSource !== 'mpf' || !mpfToProduce.length) return;
        const button = event.currentTarget as HTMLButtonElement;
        const previous = store.todolist;
        const techBeforeConfirm = store.tech;
        const preview = discordText;
        const document = mpfProductionTodoList(mpfRows, customTitles.mpf ?? title);
        editPending = true; button.disabled = true;
        try {
          const confirmed = await confirmDialog(
            'This will replace the title and production orders in Production → MPF Todolist with this preview. Existing text blocks and their positions will be kept.',
            { title: 'Replace MPF Todolist?', confirmLabel: 'Replace and edit MPF', variant: 'danger' },
          );
          if (!confirmed || !panel.isConnected || activeSource !== 'mpf') return;
          if (store.todolist !== previous || store.tech !== techBeforeConfirm || panel.querySelector('#shortage-preview')?.getAttribute('data-raw') !== preview) {
            showToast('The todolist or preview changed. Please review it and click Edit MPF again.', { type: 'error' });
            return;
          }
          close();
          store.replaceTodoList({ ...document, textBlocks: previous.textBlocks ?? [] });
          store.setProductionWorkspace('todolist');
          store.setViewMode('todolist');
        } finally {
          editPending = false;
          if (button.isConnected) button.disabled = false;
          else if (panel.isConnected) renderModal();
        }
      });
      panel.querySelector('#copy-discord-text')?.addEventListener('click', async () => {
        const button = panel.querySelector<HTMLButtonElement>('#copy-discord-text')!;
        try { await navigator.clipboard.writeText(discordText); button.textContent = 'Copied!'; setTimeout(() => { if (button.isConnected) button.textContent = 'Copy Discord text'; }, 2000); }
        catch { button.textContent = 'Copy failed — try again'; }
      });
    };
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    renderModal();
    let displayedTech = store.tech;
    const unsubscribe = store.subscribe(() => {
      if (store.tech === displayedTech) return;
      displayedTech = store.tech;
      renderModal();
    });
    close = openWorkDialog(panel, () => {
      if (!briefingSearch.trim()) rememberFarmProdDisclosure(panel, openMpfCategories);
      unsubscribe(); movement.destroy(); modal.remove(); this.closeTodolistModal = null;
    });
    this.closeTodolistModal = close; movement.refresh();
  }

  private showTransportModal(): void {
    this.closeTransportModal?.();
    const depots = this.getDepots();
    if (depots.length < 2) {
      alert('Configure at least two depots first.');
      return;
    }

    const contextSignature = () => {
      let exclusions: string | null = null;
      try { exclusions = localStorage.getItem(TRANSPORT_EXCLUSIONS_KEY); } catch { /* Persistence errors remain visible in Local data. */ }
      return JSON.stringify({ stocks: this.getDepots().map(depot => ({ name: depot.name, role: depot.role, items: [...this.aggregateEntries(depot.entries)].sort(([a],[b]) => a.localeCompare(b)) })).sort((a,b) => a.name.localeCompare(b.name)), targets: this.transportTargets().map(row => ({ name: row.itemName, quantity: row.targetQty, crated: row.isCrateTarget })).sort((a,b) => (a.name ?? '').localeCompare(b.name ?? '')), quantityMode: this.getQuantityMode(), exclusions });
    };
    const context = contextSignature();
    const draft = this.transportDraft;
    const sameContext = draft?.context === context;
    const contextChanged = Boolean(draft && !sameContext);
    let sourceName = depots.find(depot => depot.name === draft?.sourceName)?.name ?? depots.find(depot => depot.role === 'backline')?.name ?? depots[0].name;
    let destinationName = depots.find(depot => depot.name === draft?.destinationName && depot.name !== sourceName)?.name ?? depots.find(depot => depot.role === 'intermediate' && depot.name !== sourceName)?.name
      ?? depots.find(depot => depot.name !== sourceName)!.name;
    // 'container' est le défaut : abstrait le type de véhicule, juste la quantité à transporter.
    let mode: TransportMode = draft?.mode ?? 'container';
    let trainCars = draft?.trainCars ?? 14;
    let globalNotes = draft?.globalNotes ?? '';
    let quantities = new Map<string, number>(sameContext ? draft!.quantities : []);
    let itemSearch = draft?.itemSearch ?? '';
    let exclusionSearch = '';
    let exclusionsPanelOpen = draft?.exclusionsPanelOpen ?? false;
    let notesOpen = draft?.notesOpen ?? false;
    let showPlannedLoadMeter = sameContext ? draft!.showPlannedLoadMeter : false;
    let categoryFilter: CargoKind | IconCategory | 'all' = draft?.categoryFilter ?? 'all';
    let plannedRoutes: TransportRoute[] = sameContext ? JSON.parse(JSON.stringify(draft!.plannedRoutes)) : [];
    // Snapshot pris juste avant un "Plan automatically", pour pouvoir tout annuler en un clic plutôt que ligne par ligne.
    let preAutoFillSnapshot: TransportRoute[] | null = sameContext ? JSON.parse(JSON.stringify(draft!.preAutoFillSnapshot)) : null;
    let preClearSnapshot: TransportPlanState | null = sameContext && draft?.preClearSnapshot ? JSON.parse(JSON.stringify(draft.preClearSnapshot)) : null;
    const routeNotes = new Map<string, string>(draft?.routeNotes ?? []);
    const hasClearablePlan = () => plannedRoutes.length > 0 || [...quantities.values()].some(quantity => quantity > 0)
      || Boolean(globalNotes) || [...routeNotes.values()].some(Boolean);
    const capturePlan = (): TransportPlanState => JSON.parse(JSON.stringify({
      sourceName, destinationName, mode, trainCars, globalNotes, routeNotes: [...routeNotes], quantities: [...quantities],
      plannedRoutes, preAutoFillSnapshot, showPlannedLoadMeter, notesOpen,
    }));
    const directCargoNames = this.getDirectCargoNames();
    // Classe chaque item par catégorie de jeu (Small Arms, Heavy Arms...) via le catalogue d'icônes déjà chargé.
    const itemCategoryLookup = new Map<string, string>();
    for (const icon of store.icons) {
      itemCategoryLookup.set(icon.displayName.toLowerCase(), icon.category);
    }
    const isCargoKind = (value: string): value is CargoKind =>
      value === 'container-crate' || value === 'direct-crate' || value === 'assembled';
    const modeLabel = (value: TransportMode): string => {
      switch (value) {
        case 'container': return 'Container/Shippable';
        case 'flatbed': return 'Flatbed';
        case 'freighter': return 'Freighter';
        case 'train': return 'Train';
        default: return 'Unknown hauler';
      }
    };
    const exclusionOptions = [
      'Heavy Explosive Powder',
      'Refined Materials',
      'Basic Materials',
      'Explosive Powder',
      'Diesel',
    ];
    // Catalogue complet des noms d'items connus, pour proposer des suggestions plutôt que d'imposer une saisie exacte.
    const allKnownItemNames = [...new Set(store.icons.map(icon => icon.displayName))]
      .filter(name => this.isTransportItem(name)).sort((left, right) => left.localeCompare(right));
    // Score de correspondance approximative (sous-séquence ordonnée, bonus consécutif/début de mot) : tolère fautes de frappe et ordre partiel sans dépendance externe.
    const fuzzyMatchScore = (query: string, target: string): number | null => {
      const q = query.toLowerCase();
      const t = target.toLowerCase();
      let queryIndex = 0;
      let score = 0;
      let consecutive = 0;
      for (let targetIndex = 0; targetIndex < t.length && queryIndex < q.length; targetIndex++) {
        if (t[targetIndex] !== q[queryIndex]) {
          consecutive = 0;
          continue;
        }
        consecutive++;
        score += 1 + consecutive;
        if (targetIndex === 0 || /[\s'-]/.test(t[targetIndex - 1])) score += 2;
        queryIndex++;
      }
      if (queryIndex < q.length) return null;
      return score - t.length * 0.01;
    };
    const getExclusionSuggestions = (query: string): string[] => {
      const term = query.trim();
      if (!term) return [];
      return allKnownItemNames
        .filter(name => !transportExclusions.has(name))
        .map(name => ({ name, score: fuzzyMatchScore(term, name) }))
        .filter((entry): entry is { name: string; score: number } => entry.score !== null)
        .sort((left, right) => right.score - left.score)
        .slice(0, 8)
        .map(entry => entry.name);
    };
    let transportExclusions = (() => {
      try {
        const saved = localStorage.getItem(TRANSPORT_EXCLUSIONS_KEY);
        if (saved) return new Set((JSON.parse(saved) as string[]).filter(name => this.isTransportItem(name)));
      } catch (error) {
        console.warn('StockpileView: failed to restore transport exclusions', error);
      }
      return new Set(DEFAULT_TRANSPORT_EXCLUSIONS);
    })();
    const saveTransportExclusions = (): void => {
      writeLocalValue(TRANSPORT_EXCLUSIONS_KEY, JSON.stringify([...transportExclusions]));
    };
    const routeKey = (source: string, destination: string): string => `${source}\u0000${destination}`;

    const getAvailableCargo = (): TransportCargoItem[] => {
      const source = depots.find(depot => depot.name === sourceName)!;
      return buildBacklineCargo(this.transportItems(this.aggregateEntries(source.entries)), directCargoNames, transportExclusions, this.getLooseItemNames());
    };
    const cargoKey = (item: TransportCargoItem): string => `${item.kind}:${item.itemName}`;
    const getRemainingCargo = (routes: TransportRoute[] = plannedRoutes): TransportCargoItem[] => getAvailableCargo().map(item => {
      const plannedQuantity = routes
        .filter(route => route.source === sourceName)
        .flatMap(route => route.missions)
        .reduce((total, mission) => {
          // mission.cargo porte déjà la quantité totale (tous voyages confondus) : pas de
          // multiplication par tripCount ici.
          const cargo = mission.cargo.find(candidate => cargoKey(candidate) === cargoKey(item));
          return total + (cargo?.quantity ?? 0);
        }, 0);
      return { ...item, quantity: Math.max(0, item.quantity - plannedQuantity) };
    }).filter(item => item.quantity > 0);
    const addMissionToCurrentRoute = (mission: TransportMission): void => {
      const existing = plannedRoutes.find(route => route.source === sourceName && route.destination === destinationName);
      if (!existing) {
        plannedRoutes.push({ source: sourceName, destination: destinationName, missions: [mission] });
        return;
      }
      const lastMission = existing.missions.at(-1);
      // Le mode 'container' n'a pas de notion de voyage/véhicule : on fusionne toujours dans la
      // ligne existante plutôt que de dupliquer un item déjà présent sur une autre ligne.
      if (lastMission && mission.mode === 'container' && lastMission.mode === 'container') {
        lastMission.cargo = mergeCargoTotals(lastMission.cargo, mission.cargo);
      } else {
        existing.missions.push(mission);
      }
    };
    const buildRoutesWithDraft = (draft?: TransportMission): TransportRoute[] => {
      const routes = plannedRoutes.map(route => ({
        ...route,
        notes: (routeNotes.get(routeKey(route.source, route.destination)) ?? '').split('\n').filter(Boolean),
        missions: [...route.missions],
      }));
      if (draft?.cargo.length) {
        const current = routes.find(route => route.source === sourceName && route.destination === destinationName);
        if (current) {
          const last = current.missions.at(-1);
          if (last?.mode === 'container' && draft.mode === 'container') {
            current.missions[current.missions.length - 1] = { ...last, cargo: mergeCargoTotals(last.cargo, draft.cargo) };
          } else current.missions.push(draft);
        }
        else routes.push({
          source: sourceName,
          destination: destinationName,
          notes: (routeNotes.get(routeKey(sourceName, destinationName)) ?? '').split('\n').filter(Boolean),
          missions: [draft],
        });
      }
      return routes;
    };
    const renderLoadMeter = (mission: TransportMission): string => {
      const perTripCapacity = transportSlotsPerTrip(mission);
      const tripCount = Math.max(1, mission.tripCount);
      const directItems = mission.cargo.filter(item => item.kind !== 'container-crate');
      const directSlots = directItems.reduce((total, item) => total + item.quantity, 0);
      // Un slot "direct" ne contient qu'une seule unité d'un seul item : on déplie la liste pour retrouver, par index, quel item occupe ce slot.
      const directSlotItems: TransportCargoItem[] = directItems.flatMap(item => Array(item.quantity).fill(item));
      const directKindLabel = (kind: CargoKind): string => kind === 'direct-crate' ? 'Crated shippable' : 'Assembled shippable';
      const crateItems = mission.cargo.filter(item => item.kind === 'container-crate');
      const crateQuantity = crateItems.reduce((total, item) => total + item.quantity, 0);
      const containerSlots = Math.ceil(crateQuantity / 60);
      const partialCrates = crateQuantity % 60;
      const usedSlots = directSlots + containerSlots;
      // Mode 'container' : aucune capacité de véhicule à plafonner, la jauge affiche exactement ce
      // qui est chargé (pas de slot vide), contrairement aux autres haulers (perTripCapacity x tripCount).
      const capacity = mission.mode === 'container' ? usedSlots : perTripCapacity * tripCount;
      const containerBins = packShippingContainers(mission.cargo);
      const slots = Array.from({ length: capacity }, (_, index) => {
        if (index < directSlots) {
          const item = directSlotItems[index];
          const tooltip = item ? `${item.itemName} (${directKindLabel(item.kind as CargoKind)})` : '';
          return `<span class="grid min-h-10 cursor-help place-items-center rounded border border-cyan-700 bg-cyan-950/50 text-cyan-300 px-1 text-center text-[10px]" data-tooltip="${escapeHtml(tooltip)}">Shippable</span>`;
        }
        const containerIndex = index - directSlots;
        if (containerIndex < containerSlots) {
          const isPartial = containerIndex === containerSlots - 1 && partialCrates > 0;
          const quantity = isPartial ? partialCrates : 60;
          const bin = containerBins[containerIndex] ?? [];
          const tooltip = bin.map(entry => `${entry.quantity} ${entry.itemName}`).join('\n');
          const colors = isPartial
            ? 'border-amber-600 bg-amber-950/40 text-amber-300'
            : 'border-green-700 bg-green-950/40 text-green-300';
          return `<span class="grid min-h-10 cursor-help place-items-center rounded border ${colors} px-1 text-center text-[10px]" data-tooltip="${escapeHtml(tooltip)}">${quantity}/60<br>crates</span>`;
        }
        return '<span class="grid min-h-10 place-items-center rounded border border-gray-700 bg-gray-900/40 px-1 text-center text-[10px] text-gray-600">Empty</span>';
      }).join('');
      const warnings = [
        ...(partialCrates > 0 ? [`<span data-container-warning class="text-amber-400">Incomplete container: ${partialCrates}/60 crates.</span>`] : []),
        ...(tripCount > 1 ? [`<span class="text-blue-400">Scaled up to ${tripCount} vehicles to carry the full quantity.</span>`] : []),
        ...(usedSlots > capacity ? [`<span class="text-red-400">Over capacity by ${usedSlots - capacity} slot${usedSlots - capacity !== 1 ? 's' : ''}.</span>`] : []),
      ].join(' ');

      return `
        <div class="flex items-center justify-between text-xs">
          <span class="text-gray-400">Transport slots</span>
          <span class="${usedSlots > capacity ? 'text-red-400' : tripCount > 1 ? 'text-blue-400' : 'text-gray-300'} tabular-nums">${usedSlots}/${capacity} used · ${containerSlots} container${containerSlots !== 1 ? 's' : ''}${tripCount > 1 ? ` · x${tripCount}` : ''}</span>
        </div>
        <div class="mt-2 grid gap-1.5" style="grid-template-columns:repeat(${Math.max(1, Math.min(capacity, 7))},minmax(0,1fr))">${slots}</div>
        ${warnings ? `<div class="mt-2 text-xs">${warnings}</div>` : ''}
      `;
    };
    const modal = document.createElement('div');
    modal.id = 'transport-modal';
    modal.className = 'work-dialog-host';
    const panel = document.createElement('dialog');
    panel.className = 'work-dialog transport-work-dialog';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('data-pause-workspace-history', '');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'transport-modal-title');
    modal.appendChild(panel);
    document.body.appendChild(modal);
    const movement = attachModalMovement(panel);
    // Undo Clear is available until the next edit to the plan or its route/cargo settings.
    const discardClearUndo = () => {
      preClearSnapshot = null;
      const undo = panel.querySelector<HTMLButtonElement>('#transport-undo-clear');
      if (undo) undo.hidden = true;
    };
    for (const kind of ['input', 'change']) panel.addEventListener(kind, event => {
      if ((event.target as HTMLElement).matches('.transport-qty, #transport-global-notes, #transport-route-notes, #transport-source, #transport-destination, #transport-mode, #transport-train-cars, .transport-exclusion-toggle')) discardClearUndo();
    }, true);
    panel.addEventListener('click', event => {
      if ((event.target as HTMLElement).closest('#transport-add-line, .transport-remove-line, #transport-auto-fill-all, #transport-auto-fill-gap, #transport-undo-auto-fill, #transport-reset-exclusions, .transport-exclusion-suggestion, .transport-remove-custom-exclusion')) discardClearUndo();
    }, true);

    // Tooltip custom (thème sombre, positionné dynamiquement) pour remplacer le tooltip natif du navigateur.
    const tooltip = document.createElement('div');
    tooltip.id = 'transport-slot-tooltip';
    tooltip.className = 'pointer-events-none absolute z-[70] hidden max-w-xs whitespace-pre-line rounded border border-gray-600 bg-gray-950 px-2 py-1.5 text-[11px] leading-snug text-gray-100 shadow-2xl';
    const hideTooltip = (): void => tooltip.classList.add('hidden');
    const showTooltipFor = (target: HTMLElement): void => {
      const text = target.getAttribute('data-tooltip');
      if (!text) return;
      tooltip.textContent = text;
      tooltip.classList.remove('hidden');
      const anchorRect = target.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      let left = anchorRect.left + anchorRect.width / 2 - tooltipRect.width / 2;
      left = Math.min(Math.max(panelRect.left + 8, left), panelRect.right - tooltipRect.width - 8);
      let top = anchorRect.top - tooltipRect.height - 8;
      if (top < panelRect.top + 8) top = anchorRect.bottom + 8;
      tooltip.style.left = `${left - panelRect.left}px`;
      tooltip.style.top = `${Math.min(top, panelRect.bottom - tooltipRect.height - 8) - panelRect.top}px`;
    };
    modal.addEventListener('mouseover', event => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tooltip]');
      if (target) showTooltipFor(target);
    });
    modal.addEventListener('mouseout', event => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tooltip]');
      const related = event.relatedTarget as Node | null;
      if (target && !(related && target.contains(related))) hideTooltip();
    });

    let close = () => {};

    const renderModal = (): void => {
      const restoreFocus = rememberWindowFocus(panel);
      const available = getRemainingCargo();
      const sourceDepot = depots.find(depot => depot.name === sourceName)!;
      const hasLooseItems = normalizeStockItems(this.transportItems(this.aggregateEntries(sourceDepot.entries)), directCargoNames, this.getLooseItemNames()).some(item => (item.loose ?? 0) > 0);
      // Gap = stock actuel de la destination moins l'objectif du template ; null si l'item n'a pas
      // de cible connue (pas dans le template, ou cible infinie).
      const destinationDepot = depots.find(depot => depot.name === destinationName);
      const destinationItems = destinationDepot ? this.aggregateEntries(destinationDepot.entries) : new Map<string, number>();
      const targetByItemName = new Map<string, StockpileRow>();
      for (const row of this.transportTargets()) {
        if (row.itemName) targetByItemName.set(row.itemName, row);
      }
      // Cargaisons déjà planifiées (toutes routes confondues) vers cette destination : elles comblent le manque avant même d'arriver.
      const cargoEquivalent = (cargoItem: TransportCargoItem): number | null => {
        if (this.getQuantityMode() === 'legacy') return cargoItem.quantity;
        const isCrateTarget = targetByItemName.get(cargoItem.itemName)?.isCrateTarget ?? true;
        if (isCrateTarget === (cargoItem.kind !== 'assembled')) return cargoItem.quantity;
        const capacity = this.metadataFor(cargoItem.itemName)?.unitsPerCrate;
        return capacity ? isCrateTarget ? cargoItem.quantity / capacity : cargoItem.quantity * capacity : null;
      };
      const inboundFor = (routes: TransportRoute[]) => {
        const quantities = new Map<string, number>();
        const unknown = new Set<string>();
        for (const route of routes) {
          if (route.destination !== destinationName) continue;
          for (const plannedMission of route.missions) {
            for (const cargoItem of plannedMission.cargo) {
              const amount = cargoEquivalent(cargoItem);
              if (amount === null) unknown.add(cargoItem.itemName);
              else quantities.set(cargoItem.itemName, (quantities.get(cargoItem.itemName) ?? 0) + amount);
            }
          }
        }
        return { quantities, unknown };
      };
      const plannedInbound = inboundFor(plannedRoutes);
      const destinationGapFor = (itemName: string, inbound = plannedInbound): number | null => {
        const row = targetByItemName.get(itemName);
        if (!row || row.targetQty === -1) return null;
        if (!this.isTechAvailable(itemName, row.iconPath)) return null;
        const inboundQuantity = inbound.quantities.get(itemName) ?? 0;
        const stock = this.comparisonQuantity(this.quantitiesFor(destinationItems, itemName, row.iconPath), row);
        if (stock === null || inbound.unknown.has(itemName)) return null;
        const gap = stock + inboundQuantity - row.targetQty;
        return Math.abs(gap) < 1e-10 ? 0 : gap;
      };
      // Fill the destination shortage up to unreserved source stock. The draft derives
      // the required vehicle count from the full load, including the other cargo rows.
      const computeFitQuantityFor = (targetItem: TransportCargoItem): number => {
        let gap = destinationGapFor(targetItem.itemName);
        if (gap === null || gap >= 0) return 0;
        const factor = cargoEquivalent({ ...targetItem, quantity: 1 });
        if (factor === null) return 0;
        if (this.getQuantityMode() !== 'legacy') {
          gap += available.filter(other => other.itemName === targetItem.itemName && cargoKey(other) !== cargoKey(targetItem))
            .reduce((sum, other) => sum + (cargoEquivalent({ ...other, quantity: quantities.get(cargoKey(other)) ?? 0 }) ?? 0), 0);
        }
        const needed = this.getQuantityMode() === 'legacy' ? Math.max(0, -gap) : Math.max(0, Math.ceil(-gap / factor - 1e-10));
        return Math.min(needed, targetItem.quantity);
      };
      const formatGapDisplay = (gap: number | null): string => gap === null
        ? '<span class="text-gray-600">—</span>'
        : gap === 0
          ? '<span class="text-gray-500">0</span>'
          : gap > 0
            ? `<span class="text-blue-400">+${formatGapQuantity(gap)}</span>`
            : `<span class="text-red-400">${formatGapQuantity(gap)}</span>`;
      const cargoKindLabel = (kind: CargoKind): string =>
        kind === 'container-crate' ? 'Crates in container' : kind === 'direct-crate' ? 'Crated shippable' : 'Assembled shippable';
      const categoryLabel = (category: CargoKind | IconCategory): string =>
        isCargoKind(category) ? cargoKindLabel(category) : category;
      // Résumé de quantité indépendant de tout véhicule (mode 'container') : nombre de conteneurs de 60 caisses + nombre de shippables.
      const describeContainerLoad = (cargo: TransportCargoItem[]): string => {
        const directQuantity = cargo.filter(item => item.kind !== 'container-crate').reduce((total, item) => total + item.quantity, 0);
        const crateQuantity = cargo.filter(item => item.kind === 'container-crate').reduce((total, item) => total + item.quantity, 0);
        const containerCount = Math.ceil(crateQuantity / 60);
        return `${containerCount} container${containerCount !== 1 ? 's' : ''} · ${directQuantity} shippable${directQuantity !== 1 ? 's' : ''}`;
      };
      const formatPlannedSlots = (planned: TransportMission): string => planned.mode === 'container'
        ? describeContainerLoad(planned.cargo)
        : `${usedTransportSlots(planned)}/${transportSlotsPerTrip(planned) * planned.tripCount} slots${planned.tripCount > 1 ? ` · x${planned.tripCount}` : ''}`;
      const describeLoad = (missions: TransportMission[]): { text: string; className: string } => {
        if (missions[0].mode === 'container') {
          const containers = missions.reduce((total, mission) => total + Math.ceil(mission.cargo
            .filter(item => item.kind === 'container-crate').reduce((sum, item) => sum + item.quantity, 0) / 60), 0);
          const shippables = missions.reduce((total, mission) => total + mission.cargo
            .filter(item => item.kind !== 'container-crate').reduce((sum, item) => sum + item.quantity, 0), 0);
          return { text: `Current load: ${containers} container${containers !== 1 ? 's' : ''} · ${shippables} shippable${shippables !== 1 ? 's' : ''}`, className: 'text-xs text-green-400' };
        }
        const used = missions.reduce((total, mission) => total + usedTransportSlots(mission), 0);
        const capacity = missions.reduce((total, mission) => total + transportSlotsPerTrip(mission) * Math.max(1, mission.tripCount), 0);
        const trips = missions.reduce((total, mission) => total + Math.max(1, mission.tripCount), 0);
        return {
          text: `Current load: ${used}/${capacity} slots${trips > 1 ? ` · x${trips}` : ''}`,
          className: `text-xs ${!missions.every(missionFits) ? 'text-red-400' : trips > 1 ? 'text-blue-400' : 'text-green-400'}`,
        };
      };
      const itemMatchesCategory = (item: TransportCargoItem, category: CargoKind | IconCategory | 'all'): boolean => {
        if (category === 'all') return true;
        if (isCargoKind(category)) return item.kind === category;
        return itemCategoryLookup.get(item.itemName.toLowerCase()) === category;
      };
      const renderCargoRow = (item: TransportCargoItem): string => {
        const maxQuantity = item.quantity;
        const gap = destinationGapFor(item.itemName);
        const fitQuantity = computeFitQuantityFor(item);
        return `<tr>
          <td class="wrap-break-word px-1.5 sm:px-3 py-2 text-gray-200">${escapeHtml(item.itemName)}</td>
          <td class="wrap-break-word px-1.5 sm:px-3 py-2 text-gray-500">${cargoKindLabel(item.kind)}</td>
          <td class="px-1.5 sm:px-3 py-2 text-right text-gray-400 tabular-nums">${item.quantity}</td>
          <td class="transport-gap-cell px-1.5 sm:px-3 py-2 text-right tabular-nums">${formatGapDisplay(gap)}</td>
          <td class="px-1.5 sm:px-3 py-2">
            <div class="flex items-center justify-end gap-1">
              <input class="transport-qty w-full min-w-0 bg-gray-900 border border-gray-700 rounded px-1.5 sm:px-2 py-1 text-right text-gray-200" data-cargo-key="${escapeHtml(cargoKey(item))}" type="number" min="0" max="${maxQuantity}" value="${quantities.get(cargoKey(item)) ?? 0}" />
              ${fitQuantity > 0
                ? `<button class="transport-qty-fit shrink-0 px-2 py-1 text-[10px] font-medium rounded bg-emerald-700 hover:bg-emerald-600 text-white" data-cargo-key="${escapeHtml(cargoKey(item))}" title="Load just enough to fill the gap at destination (${fitQuantity})">Fit</button>`
                : `<span class="shrink-0 px-2 py-1 text-[10px] font-medium rounded invisible" aria-hidden="true">Fit</span>`}
              <button class="transport-qty-max shrink-0 px-2 py-1 text-[10px] font-medium rounded bg-blue-700 hover:bg-blue-600 text-white" data-cargo-key="${escapeHtml(cargoKey(item))}" title="Load all remaining stock of this item">Max</button>
            </div>
          </td>
        </tr>`;
      };
      const renderCargoRows = (filterText: string, category: CargoKind | IconCategory | 'all'): string => {
        if (available.length === 0) {
          return '<tr><td colspan="5" class="px-3 py-6 text-center text-gray-500">No transportable stock in this backline.</td></tr>';
        }
        const term = filterText.trim().toLowerCase();
        const filtered = available.filter(item =>
          itemMatchesCategory(item, category) && (!term || item.itemName.toLowerCase().includes(term))
        );
        if (filtered.length === 0) {
          const message = term ? `No item matches "${filterText.trim()}".` : `No item in category "${categoryLabel(category as CargoKind | IconCategory)}".`;
          return `<tr><td colspan="5" class="px-3 py-6 text-center text-gray-500 italic">${escapeHtml(message)}</td></tr>`;
        }
        return filtered.map(renderCargoRow).join('');
      };
      const attachCargoRowListeners = (): void => {
        modal.querySelectorAll<HTMLInputElement>('.transport-qty').forEach(input => {
          input.addEventListener('input', () => {
            const key = input.getAttribute('data-cargo-key');
            const maximum = Number(input.max);
            const quantity = Math.min(maximum, Math.max(0, Math.floor(Number(input.value) || 0)));
            if (key) quantities.set(key, quantity);
            const item = available.find(candidate => cargoKey(candidate) === key);
            const gapCell = input.closest('tr')?.querySelector<HTMLElement>('.transport-gap-cell') ?? null;
            if (item && gapCell) {
              const originalGap = destinationGapFor(item.itemName);
              const contribution = cargoEquivalent({ ...item, quantity });
              gapCell.innerHTML = formatGapDisplay(originalGap === null || contribution === null ? null : originalGap + contribution);
            }
            updateDraftUi();
          });
        });
        modal.querySelectorAll<HTMLButtonElement>('.transport-qty-max').forEach(button => {
          button.addEventListener('click', () => {
            const key = button.getAttribute('data-cargo-key');
            const item = available.find(candidate => cargoKey(candidate) === key);
            const input = button.closest('td')?.querySelector<HTMLInputElement>('.transport-qty') ?? null;
            if (!key || !item || !input) return;
            const quantity = item.quantity;
            quantities.set(key, quantity);
            input.value = String(quantity);
            input.dispatchEvent(new Event('input'));
          });
        });
        modal.querySelectorAll<HTMLButtonElement>('.transport-qty-fit').forEach(button => {
          button.addEventListener('click', () => {
            const key = button.getAttribute('data-cargo-key');
            const item = available.find(candidate => cargoKey(candidate) === key);
            const input = button.closest('td')?.querySelector<HTMLInputElement>('.transport-qty') ?? null;
            if (!key || !item || !input) return;
            const quantity = computeFitQuantityFor(item);
            quantities.set(key, quantity);
            input.value = String(quantity);
            input.dispatchEvent(new Event('input'));
          });
        });
      };
      const addExclusion = (name: string): void => {
        transportExclusions.add(name);
        exclusionSearch = '';
        saveTransportExclusions();
        quantities = new Map();
        renderModal();
      };
      const removeExclusion = (name: string): void => {
        transportExclusions.delete(name);
        saveTransportExclusions();
        quantities = new Map();
        renderModal();
      };
      const renderExclusionSuggestions = (): string => {
        const suggestions = getExclusionSuggestions(exclusionSearch);
        if (suggestions.length === 0) return '';
        return `<ul class="absolute z-10 mt-1 max-h-40 w-full overflow-y-auto rounded border border-gray-700 bg-gray-900 shadow-lg">
          ${suggestions.map(name => `<li><button type="button" class="transport-exclusion-suggestion block w-full px-2 py-1.5 text-left text-xs text-gray-200 hover:bg-blue-700" data-item-name="${escapeHtml(name)}">${escapeHtml(name)}</button></li>`).join('')}
        </ul>`;
      };
      const renderExclusionChips = (): string => {
        const customExclusions = [...transportExclusions].filter(item => !exclusionOptions.includes(item)).sort((left, right) => left.localeCompare(right));
        return customExclusions.map(name => `
          <span class="flex items-center gap-1 rounded-full border border-gray-700 bg-gray-900 px-2 py-0.5 text-xs text-gray-300">
            ${escapeHtml(name)}
            <button type="button" class="transport-remove-custom-exclusion text-gray-500 hover:text-red-400" data-item-name="${escapeHtml(name)}" aria-label="Remove exclusion">✕</button>
          </span>
        `).join('');
      };
      const attachExclusionListeners = (): void => {
        modal.querySelectorAll<HTMLButtonElement>('.transport-exclusion-suggestion').forEach(button => {
          button.addEventListener('click', () => {
            const name = button.getAttribute('data-item-name');
            if (name) addExclusion(name);
          });
        });
        modal.querySelectorAll<HTMLButtonElement>('.transport-remove-custom-exclusion').forEach(button => {
          button.addEventListener('click', () => {
            const name = button.getAttribute('data-item-name');
            if (name) removeExclusion(name);
          });
        });
      };
      const presentItemCategories = CATEGORIES.filter(category =>
        available.some(item => itemCategoryLookup.get(item.itemName.toLowerCase()) === category)
      );
      const getDraftMission = (): TransportMission => {
        const rawCargo = available
          .map(item => ({ ...item, quantity: quantities.get(cargoKey(item)) ?? 0 }))
          .filter(item => item.quantity > 0);
        const capacity = transportSlotsPerTrip({ mode, tripCount: 1, trainCars, cargo: [] });
        const neededSlots = usedTransportSlots({ mode, tripCount: 1, trainCars, cargo: rawCargo });
        // Le nombre de véhicules se déduit de la quantité saisie : au-delà de la capacité d'un seul
        // trajet, on "scale" automatiquement (facteur x{N}) plutôt que de bloquer sur un dépassement.
        // cargo garde la quantité TOTALE demandée (pas de division) afin que la jauge affiche le
        // remplissage réel (ex. 60 plein + 40 partiel), le facteur xN servant uniquement à couvrir
        // la capacité totale nécessaire (capacité par voyage x nombre de voyages).
        const requiredTrips = neededSlots > 0 ? Math.max(1, Math.ceil(neededSlots / capacity)) : 1;
        return { mode, tripCount: requiredTrips, trainCars, cargo: rawCargo };
      };
      // A mode/route change shows an empty draft. Once a load is planned, keep its actual
      // slots visible after the input fields reset. Separate loads retain their own packing.
      const missionsForMeter = (draft: TransportMission): TransportMission[] => {
        if (!showPlannedLoadMeter || (draft.cargo.length > 0 && draft.mode !== 'container')) return [draft];
        const route = buildRoutesWithDraft(draft).find(candidate => candidate.source === sourceName && candidate.destination === destinationName);
        const missions = route?.missions.filter(mission => mission.mode === draft.mode
          && (mission.mode !== 'train' || transportSlotsPerTrip(mission) === transportSlotsPerTrip(draft))) ?? [];
        return missions.length > 0 ? missions : [draft];
      };
      const renderMeters = (missions: TransportMission[]): string => missions.map((mission, index) => `
        <section data-transport-meter-load class="${index > 0 ? 'mt-3 border-t border-gray-700 pt-3' : ''}">
          ${missions.length > 1 ? `<p class="mb-1 text-xs font-medium text-gray-300">${modeLabel(mission.mode)} · Load ${index + 1}</p>` : ''}
          ${renderLoadMeter(mission)}
        </section>`).join('');
      const mission = getDraftMission();
      const selected = mission.cargo;
      const routes = buildRoutesWithDraft(mission);
      const allMissions = routes.flatMap(route => route.missions);
      const fits = allMissions.length > 0 && allMissions.every(missionFits);
      const loadSummary = describeLoad(missionsForMeter(mission));
      const discordText = allMissions.length > 0 ? renderTransportList({
        date: new Date(),
        notes: globalNotes.split('\n').filter(Boolean),
        routes,
      }) : '';

      panel.innerHTML = `
          <header id="transport-titlebar" data-modal-move tabindex="0" aria-describedby="transport-move-help" class="work-titlebar modal-titlebar">
            ${workWindowIcon('truck')}
            <div>
              <h2 id="transport-modal-title" class="font-semibold text-gray-100">Prepare transport</h2>
              <p class="text-xs text-gray-500">Build one or more loads. Enter the total to send; extra vehicles are added automatically.</p>
            </div>
            <div class="tech-titlebar-actions">

              <span id="transport-move-help" class="sr-only">Drag the title bar or use arrow keys. Hold Shift for larger steps. Press Home to center.</span>
              ${techTrackingStatus(store.tech.enabled)}
              <button id="transport-close" class="p-1 text-gray-400 hover:text-white" aria-label="Close">✕</button>
            </div>
          </header>
          ${contextChanged ? '<p class="work-alert" role="status">Stocks or targets changed. Review the route and plan the loads again. Your notes have been kept.</p>' : ''}
          <div class="work-scope transport-route-scope">              <div class="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
                <label class="text-xs text-gray-400">Source
                  <select id="transport-source" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-gray-200">
                    ${depots.map(source => `<option value="${escapeHtml(source.name)}" ${source.name === sourceName ? 'selected' : ''}>${escapeHtml(source.name)} (${ROLE_LABELS[source.role].toUpperCase()})</option>`).join('')}
                  </select>
                </label>
                <label class="text-xs text-gray-400">Destination
                  <select id="transport-destination" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-gray-200">
                    ${depots.filter(depot => depot.name !== sourceName).map(depot => `<option value="${escapeHtml(depot.name)}" ${depot.name === destinationName ? 'selected' : ''}>${escapeHtml(depot.name)} (${ROLE_LABELS[depot.role].toUpperCase()})</option>`).join('')}
                  </select>
                </label>
                <label class="text-xs text-gray-400">Hauler
                  <select id="transport-mode" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-gray-200">
                    ${(['container', 'flatbed', 'freighter', 'train'] as TransportMode[]).map(value => `<option value="${value}" ${value === mode ? 'selected' : ''}>${modeLabel(value)}</option>`).join('')}
                  </select>
                </label>
                ${mode === 'train' ? `<label class="text-xs text-gray-400">Flatbed cars
                  <input id="transport-train-cars" type="number" min="1" max="14" value="${trainCars}" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-gray-200" />
                </label>` : ''}
              </div>

</div>
          <div class="transport-work-body">
            <div class="transport-cargo-pane">
              <div class="transport-cargo-scroll">              <details id="transport-exclusions-details" class="mb-4 rounded border border-gray-700 bg-gray-900/30" ${exclusionsPanelOpen ? 'open' : ''}>
                <summary class="cursor-pointer px-3 py-2 text-xs font-medium text-gray-300">
                  Cargo exclusions <span class="ml-1 text-gray-500">${transportExclusions.size} blocked</span>
                </summary>
                <div class="border-t border-gray-700 p-3">
                  <p class="mb-2 text-xs text-gray-500">Excluded items never appear in manual or automatic loads.</p>
                  <div class="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    ${exclusionOptions.map(itemName => `
                      <label class="flex items-center gap-2 text-gray-300">
                        <input class="transport-exclusion-toggle accent-blue-500" type="checkbox" value="${escapeHtml(itemName)}" ${transportExclusions.has(itemName) ? 'checked' : ''} />
                        <span>${escapeHtml(itemName)}${itemName === 'Basic Materials' ? ' <span class="text-gray-500">(optional)</span>' : ''}</span>
                      </label>
                    `).join('')}
                  </div>
                  <div class="relative mt-3">
                    <label class="block text-xs text-gray-400" for="transport-exclusion-search">Add another exclusion</label>
                    <input id="transport-exclusion-search" type="text" autocomplete="off" value="${escapeHtml(exclusionSearch)}" placeholder="Search an item..."
                      class="mt-1 w-full rounded border border-gray-700 bg-gray-950 px-2 py-1.5 text-gray-200 focus:outline-none focus:border-blue-500" />
                    <div id="transport-exclusion-suggestions">${renderExclusionSuggestions()}</div>
                  </div>
                  <div id="transport-exclusion-chips" class="mt-2 flex flex-wrap gap-1.5">${renderExclusionChips()}</div>
                  <button id="transport-reset-exclusions" class="mt-2 text-xs text-blue-400 hover:text-blue-300">Reset defaults</button>
                </div>
              </details>

              ${hasLooseItems ? '<p class="mb-2 text-xs text-cyan-300">Unpacked item units contribute to stock targets. This planner loads crates and shippables; transport unpacked items separately.</p>' : ''}
              <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h3 class="text-sm font-medium text-gray-200 whitespace-nowrap">Cargo for this route</h3>
                <select id="transport-category-filter" class="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:outline-none focus:border-blue-500">
                  <option value="all" ${categoryFilter === 'all' ? 'selected' : ''}>All categories</option>
                  <optgroup label="Storage type">
                    <option value="container-crate" ${categoryFilter === 'container-crate' ? 'selected' : ''}>${cargoKindLabel('container-crate')}</option>
                    <option value="direct-crate" ${categoryFilter === 'direct-crate' ? 'selected' : ''}>${cargoKindLabel('direct-crate')}</option>
                    <option value="assembled" ${categoryFilter === 'assembled' ? 'selected' : ''}>${cargoKindLabel('assembled')}</option>
                  </optgroup>
                  ${presentItemCategories.length > 0 ? `<optgroup label="Item type">
                    ${presentItemCategories.map(category => `<option value="${escapeHtml(category)}" ${categoryFilter === category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('')}
                  </optgroup>` : ''}
                </select>
                <input id="transport-item-search" type="text" value="${escapeHtml(itemSearch)}" placeholder="Search item..."
                  class="flex-1 min-w-32 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:outline-none focus:border-blue-500" />
                <button id="transport-add-line" ${!missionFits(mission) || selected.length === 0 ? 'disabled' : ''}
                  class="px-2 py-1 text-xs rounded ${missionFits(mission) && selected.length > 0 ? 'bg-emerald-700 hover:bg-emerald-600 text-white' : 'bg-gray-700 text-gray-500 cursor-not-allowed'}">Add this load</button>
              </div>
              <div class="border border-gray-700 rounded overflow-hidden">
                <table class="w-full table-fixed text-xs">
                  <thead class="bg-gray-900 text-gray-500"><tr><th class="w-[22%] text-left px-1.5 sm:px-3 py-2">Item</th><th class="w-[22%] text-left px-1.5 sm:px-3 py-2">Storage</th><th class="w-[9%] text-right px-1.5 sm:px-3 py-2">Remaining</th><th class="w-[12%] text-right px-1.5 sm:px-3 py-2">Gap</th><th class="w-[35%] text-right px-1.5 sm:px-3 py-2">Load</th></tr></thead>
                  <tbody id="transport-cargo-rows" class="divide-y divide-gray-700/60">
                    ${renderCargoRows(itemSearch, categoryFilter)}
                  </tbody>
                </table>
              </div></div>
              <section id="transport-load-meter" class="transport-meter">${renderMeters(missionsForMeter(mission))}</section>
            </div>
            <div class="transport-output-pane">
              <section class="work-group transport-planned">
                <header class="transport-planned-header">
                  <h3>Planned loads</h3>
                  ${preAutoFillSnapshot ? `<button id="transport-undo-auto-fill" type="button" class="px-2 py-1 text-xs bg-gray-700 hover:bg-gray-600 text-white rounded">Undo automatic plan</button>` : ''}
                </header>
                <div class="transport-plan-actions" role="group" aria-label="Plan this route automatically">
                  <button id="transport-auto-fill-all" type="button" title="Automatically plan all available cargo for the selected route and hauler">Transport everything</button>
                  <button id="transport-auto-fill-gap" type="button" title="Automatically plan only the destination’s missing cargo for the selected route and hauler">Transport what's missing</button>
                </div>
                <div class="transport-planned-list" aria-label="Planned transport loads">
                  ${plannedRoutes.length > 0 ? `
                  ${(() => {
                    let lineIndex = 0;
                    return plannedRoutes.map((route, routeIndex) => route.missions.map((planned, missionIndex) => {
                      const letter = String.fromCharCode(65 + ((lineIndex++) % 26));
                      return `
                        <div class="flex items-center gap-2 rounded border border-gray-700 bg-gray-900/50 px-3 py-2 text-xs">
                          <span class="font-semibold text-blue-300">${letter}</span>
                          <span class="text-gray-400">${escapeHtml(route.source)} → ${escapeHtml(route.destination)}</span>
                          <span class="text-gray-300">${planned.mode === 'train' ? `Train (${planned.trainCars} cars)` : modeLabel(planned.mode)}</span>
                          <span class="${planned.tripCount > 1 ? 'text-blue-400' : 'text-gray-500'}">${formatPlannedSlots(planned)}</span>
                          <span class="ml-auto text-gray-500">${planned.cargo.length} cargo type${planned.cargo.length !== 1 ? 's' : ''}</span>
                          <button class="transport-remove-line p-1 text-gray-500 hover:text-red-400" data-route-index="${routeIndex}" data-mission-index="${missionIndex}" aria-label="Remove transport line">✕</button>
                        </div>
                      `;
                    }).join('')).join('');
                  })()}
              ` : '<p class="transport-plan-empty">No loads planned yet.</p>'}
                </div>
              </section>
              <details id="transport-notes-details" class="transport-notes" ${notesOpen || globalNotes || routeNotes.get(routeKey(sourceName, destinationName)) ? 'open' : ''}>
                <summary>Global and route notes${globalNotes || routeNotes.get(routeKey(sourceName, destinationName)) ? ' · notes added' : ''}</summary>
                <div class="grid gap-2 p-3">
                  <label class="text-xs text-gray-400">Global notes<textarea id="transport-global-notes" rows="2" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-300 resize-none" placeholder=":exclamation: ...">${escapeHtml(globalNotes)}</textarea></label>
                  <label class="text-xs text-gray-400">Route notes<textarea id="transport-route-notes" rows="2" class="mt-1 w-full bg-gray-900 border border-gray-700 rounded p-2 text-gray-300 resize-none" placeholder="*Instruction...*">${escapeHtml(routeNotes.get(routeKey(sourceName, destinationName)) ?? '')}</textarea></label>
                </div>
              </details>
              <section class="work-group transport-preview-section"><h3>11eForge preview</h3><span id="transport-current-capacity" class="${loadSummary.className}">${loadSummary.text}</span>
                <pre id="transport-rendered-preview" class="work-preview">${renderDiscordPreviewHtml(discordText)}</pre><textarea id="transport-preview" readonly hidden>${escapeHtml(discordText)}</textarea>
              </section>
            </div>
          </div>
          <footer class="work-footer"><div class="transport-footer-summary"><span>Draft kept during this session</span><p id="transport-summary" class="text-xs text-gray-500">${allMissions.reduce((total, item) => total + item.cargo.reduce((cargoTotal, cargo) => cargoTotal + cargo.quantity, 0), 0)} units planned across ${allMissions.reduce((total, item) => total + (item.mode === 'container' ? usedTransportSlots(item) : item.tripCount), 0)} actions</p></div><button id="transport-undo-clear" type="button" ${preClearSnapshot ? '' : 'hidden'}>Undo Clear</button><button id="transport-clear" type="button" class="work-danger disabled:opacity-40 disabled:cursor-not-allowed" ${hasClearablePlan() ? '' : 'disabled'} title="Clear all planned routes, draft quantities and notes">Clear</button><button id="transport-copy" ${!fits ? 'disabled' : ''} class="work-primary disabled:opacity-40 disabled:cursor-not-allowed">Copy list</button></footer>
      `;

      panel.append(tooltip);
      movement.refresh(); if (panel.open) restoreFocus();

      const updateDraftUi = (): void => {
        const currentMission = getDraftMission();
        const currentRoutes = buildRoutesWithDraft(currentMission);
        const currentMissions = currentRoutes.flatMap(route => route.missions);
        const currentFits = currentMissions.length > 0 && currentMissions.every(missionFits);
        const currentLoadSummary = describeLoad(missionsForMeter(currentMission));
        const currentDiscordText = currentMissions.length > 0 ? renderTransportList({
          date: new Date(),
          notes: globalNotes.split('\n').filter(Boolean),
          routes: currentRoutes,
        }) : '';
        const actions = currentMissions.reduce((total, item) => total + (item.mode === 'container' ? usedTransportSlots(item) : item.tripCount), 0);
        const units = currentMissions.reduce((total, item) => total + item.cargo.reduce((cargoTotal, cargo) => cargoTotal + cargo.quantity, 0), 0);
        const loadFits = missionFits(currentMission) && currentMission.cargo.length > 0;
        const addButton = modal.querySelector<HTMLButtonElement>('#transport-add-line');
        const copyButton = modal.querySelector<HTMLButtonElement>('#transport-copy');
        const clearButton = modal.querySelector<HTMLButtonElement>('#transport-clear');
        const capacityLabel = modal.querySelector<HTMLElement>('#transport-current-capacity');
        const meter = modal.querySelector<HTMLElement>('#transport-load-meter');
        const preview = modal.querySelector<HTMLTextAreaElement>('#transport-preview');
        const summary = modal.querySelector<HTMLElement>('#transport-summary');
        if (meter) meter.innerHTML = renderMeters(missionsForMeter(currentMission));
        if (capacityLabel) {
          capacityLabel.textContent = currentLoadSummary.text;
          capacityLabel.className = currentLoadSummary.className;
        }
        if (addButton) {
          addButton.disabled = !loadFits;
          addButton.className = `px-2 py-1 text-xs rounded ${loadFits ? 'bg-emerald-700 hover:bg-emerald-600 text-white' : 'bg-gray-700 text-gray-500 cursor-not-allowed'}`;
        }
        if (preview) preview.value = currentDiscordText;
        const rendered = panel.querySelector<HTMLElement>('#transport-rendered-preview');
        if (rendered) rendered.innerHTML = renderDiscordPreviewHtml(currentDiscordText);
        if (summary) summary.textContent = `${units} units planned across ${actions} action${actions !== 1 ? 's' : ''}`;
        if (clearButton) clearButton.disabled = !hasClearablePlan();
        if (copyButton) {
          copyButton.disabled = !currentFits;
          copyButton.className = 'work-primary disabled:opacity-40 disabled:cursor-not-allowed';
        }
      };

      modal.querySelector('#transport-close')?.addEventListener('click', () => close());
      modal.querySelector('#transport-clear')?.addEventListener('click', async () => {
        if (!await confirmDialog('Clear every planned transport route, draft quantity and note? Imported stocks and cargo exclusions will be kept.', {
          title: 'Clear transport plan', confirmLabel: 'Clear', variant: 'danger', clearAction: 'transport-plan',
        }) || !panel.isConnected) return;
        preClearSnapshot = capturePlan();
        plannedRoutes = [];
        quantities = new Map();
        globalNotes = '';
        routeNotes.clear();
        preAutoFillSnapshot = null;
        showPlannedLoadMeter = false;
        notesOpen = false;
        renderModal();
        panel.querySelector<HTMLButtonElement>('#transport-undo-clear')?.focus();
      });
      modal.querySelector('#transport-undo-clear')?.addEventListener('click', () => {
        if (!preClearSnapshot) return;
        const saved = preClearSnapshot;
        preClearSnapshot = null;
        ({ sourceName, destinationName, mode, trainCars, globalNotes, plannedRoutes, preAutoFillSnapshot, showPlannedLoadMeter, notesOpen } = saved);
        quantities = new Map(saved.quantities);
        routeNotes.clear();
        for (const [key, note] of saved.routeNotes) routeNotes.set(key, note);
        renderModal();
      });
      modal.querySelector('#transport-source')?.addEventListener('change', event => {
        sourceName = (event.target as HTMLSelectElement).value;
        showPlannedLoadMeter = false;
        if (destinationName === sourceName) {
          destinationName = depots.find(depot => depot.name !== sourceName)!.name;
        }
        quantities = new Map();
        renderModal();
      });
      modal.querySelector('#transport-destination')?.addEventListener('change', event => {
        destinationName = (event.target as HTMLSelectElement).value;
        showPlannedLoadMeter = false;
        quantities = new Map();
        renderModal();
      });
      modal.querySelectorAll<HTMLInputElement>('.transport-exclusion-toggle').forEach(input => {
        input.addEventListener('change', () => {
          if (input.checked) transportExclusions.add(input.value);
          else transportExclusions.delete(input.value);
          saveTransportExclusions();
          quantities = new Map();
          renderModal();
        });
      });
      modal.querySelector('#transport-reset-exclusions')?.addEventListener('click', () => {
        transportExclusions = new Set(DEFAULT_TRANSPORT_EXCLUSIONS);
        saveTransportExclusions();
        quantities = new Map();
        renderModal();
      });
      modal.querySelector('#transport-mode')?.addEventListener('change', event => {
        const select = event.target as HTMLSelectElement;
        const value = select.value;
        if (value !== 'container' && value !== 'flatbed' && value !== 'freighter' && value !== 'train') {
          select.value = mode;
          return;
        }
        mode = value;
        showPlannedLoadMeter = false;
        quantities = new Map();
        renderModal();
      });
      modal.querySelector('#transport-train-cars')?.addEventListener('change', event => {
        trainCars = Math.min(14, Math.max(1, Math.floor(Number((event.target as HTMLInputElement).value) || 1)));
        showPlannedLoadMeter = false;
        quantities = new Map();
        renderModal();
      });
      // Ne garde de chaque cargaison que ce qui manque réellement à la destination (borné par le stock disponible).
      const capCargoToGap = (cargo: TransportCargoItem[], routes: TransportRoute[]): TransportCargoItem[] => {
        const inbound = inboundFor(routes);
        const remaining = new Map<string, number>();
        return cargo
        .map(item => {
          const gap = remaining.has(item.itemName) ? -remaining.get(item.itemName)! : destinationGapFor(item.itemName, inbound);
          if (gap === null || gap >= 0) return null;
          const factor = cargoEquivalent({ ...item, quantity: 1 });
          if (factor === null) return null;
          const needed = this.getQuantityMode() === 'legacy' ? -gap : Math.ceil(-gap / factor - 1e-10);
          const quantity = Math.min(item.quantity, needed);
          if (this.getQuantityMode() !== 'legacy') remaining.set(item.itemName, Math.max(0, -gap - quantity * factor));
          return { ...item, quantity };
        })
        .filter((item): item is TransportCargoItem => item !== null && item.quantity > 0);
      };
      const runAutoFill = (onlyMissing: boolean): void => {
        // This action replaces the current route. Release its reservations BEFORE calculating
        // source availability and destination needs, while retaining every other route.
        const retainedRoutes = plannedRoutes.filter(route => route.source !== sourceName || route.destination !== destinationName);
        const availableCargo = getRemainingCargo(retainedRoutes);
        const cargo = onlyMissing ? capCargoToGap(availableCargo, retainedRoutes) : availableCargo;
        const missions = suggestTransportMissions(cargo, mode, trainCars);
        preAutoFillSnapshot = plannedRoutes.map(route => ({ ...route, missions: route.missions.map(m => ({ ...m, cargo: [...m.cargo] })) }));
        plannedRoutes = retainedRoutes;
        if (missions.length > 0) {
          plannedRoutes.push({ source: sourceName, destination: destinationName, missions });
        }
        quantities = new Map();
        showPlannedLoadMeter = true;
        renderModal();
      };
      modal.querySelector('#transport-auto-fill-all')?.addEventListener('click', () => {
        runAutoFill(false);
      });
      modal.querySelector('#transport-auto-fill-gap')?.addEventListener('click', () => {
        runAutoFill(true);
      });
      modal.querySelector('#transport-undo-auto-fill')?.addEventListener('click', () => {
        if (!preAutoFillSnapshot) return;
        plannedRoutes = preAutoFillSnapshot;
        preAutoFillSnapshot = null;
        quantities = new Map();
        showPlannedLoadMeter = true;
        renderModal();
      });
      modal.querySelector('#transport-add-line')?.addEventListener('click', () => {
        const currentMission = getDraftMission();
        if (currentMission.cargo.length === 0 || !missionFits(currentMission)) return;
        addMissionToCurrentRoute(currentMission);
        preAutoFillSnapshot = null;
        quantities = new Map();
        showPlannedLoadMeter = true;
        renderModal();
      });
      modal.querySelectorAll<HTMLButtonElement>('.transport-remove-line').forEach(button => {
        button.addEventListener('click', () => {
          const routeIndex = Number(button.getAttribute('data-route-index'));
          const missionIndex = Number(button.getAttribute('data-mission-index'));
          if (Number.isInteger(routeIndex) && Number.isInteger(missionIndex)) {
            plannedRoutes[routeIndex]?.missions.splice(missionIndex, 1);
            plannedRoutes = plannedRoutes.filter(route => route.missions.length > 0);
          }
          preAutoFillSnapshot = null;
          renderModal();
        });
      });
      attachCargoRowListeners();
      attachExclusionListeners();
      modal.querySelector<HTMLDetailsElement>('#transport-exclusions-details')?.addEventListener('toggle', event => {
        exclusionsPanelOpen = (event.target as HTMLDetailsElement).open;
      });
      modal.querySelector<HTMLInputElement>('#transport-exclusion-search')?.addEventListener('input', event => {
        exclusionSearch = (event.target as HTMLInputElement).value;
        const suggestionsBox = modal.querySelector<HTMLDivElement>('#transport-exclusion-suggestions');
        if (suggestionsBox) suggestionsBox.innerHTML = renderExclusionSuggestions();
        attachExclusionListeners();
      });
      modal.querySelector<HTMLInputElement>('#transport-item-search')?.addEventListener('input', event => {
        itemSearch = (event.target as HTMLInputElement).value;
        const tbody = modal.querySelector<HTMLTableSectionElement>('#transport-cargo-rows');
        if (tbody) tbody.innerHTML = renderCargoRows(itemSearch, categoryFilter);
        attachCargoRowListeners();
      });
      modal.querySelector<HTMLSelectElement>('#transport-category-filter')?.addEventListener('change', event => {
        categoryFilter = (event.target as HTMLSelectElement).value as CargoKind | IconCategory | 'all';
        const tbody = modal.querySelector<HTMLTableSectionElement>('#transport-cargo-rows');
        if (tbody) tbody.innerHTML = renderCargoRows(itemSearch, categoryFilter);
        attachCargoRowListeners();
      });
      const updateGlobalNotes = (event: Event) => { globalNotes = (event.target as HTMLTextAreaElement).value; updateDraftUi(); };
      for (const event of ['input', 'change']) modal.querySelector('#transport-global-notes')?.addEventListener(event, updateGlobalNotes);
      modal.querySelector<HTMLDetailsElement>('#transport-notes-details')?.addEventListener('toggle', event => {
        if ((event.target as HTMLDetailsElement).isConnected) notesOpen = (event.target as HTMLDetailsElement).open;
      });
      const updateRouteNotes = (event: Event) => { routeNotes.set(routeKey(sourceName, destinationName), (event.target as HTMLTextAreaElement).value); updateDraftUi(); };
      for (const event of ['input', 'change']) modal.querySelector('#transport-route-notes')?.addEventListener(event, updateRouteNotes);
      modal.querySelector('#transport-copy')?.addEventListener('click', async () => {
        await navigator.clipboard.writeText((modal.querySelector('#transport-preview') as HTMLTextAreaElement).value);
        const button = modal.querySelector('#transport-copy') as HTMLButtonElement | null;
        if (button) button.textContent = 'Copied!';
      });
    };

    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    renderModal();
    let displayedTech = store.tech;
    const unsubscribe = store.subscribe(() => {
      if (store.tech === displayedTech) return;
      displayedTech = store.tech;
      renderModal();
    });
    close = openWorkDialog(panel, () => {
      this.transportDraft = {
        ...capturePlan(), context: contextSignature(), categoryFilter, itemSearch, exclusionsPanelOpen,
        preClearSnapshot: preClearSnapshot ? JSON.parse(JSON.stringify(preClearSnapshot)) : null,
      };
      unsubscribe(); movement.destroy(); tooltip.remove(); modal.remove(); this.closeTransportModal = null;
    });
    this.closeTransportModal = close; movement.refresh();
  }

  private attachEvents(): void {
    this.container?.querySelector('#btn-use-crate-equivalents')?.addEventListener('click', () => this.enableCrateEquivalents());
    if (!this.container) return;

    this.container.querySelectorAll('[data-stock-view]').forEach(button => {
      button.addEventListener('click', () => {
        this.stockViewMode = button.getAttribute('data-stock-view') === 'depots' ? 'depots' : 'global';
        this.render();
      });
    });

    this.container.querySelector('#btn-prepare-transport')?.addEventListener('click', () => {
      withActionGate('Prepare Transport', [
        {
          en: "Planning a transport route only works from the stockpile numbers currently loaded — a stale or incomplete snapshot can make the plan miss what's actually needed.",
          fr: 'Planifier un trajet de transport ne se base que sur les chiffres de stock actuellement chargés — un relevé périmé ou incomplet peut fausser ce qui est réellement nécessaire.',
        },
        {
          en: 'Recognizing which needs truly belong in the Main stockpile — versus what can wait — takes experience. The same goes for the Front: oversupplying a Front stockpile is never free, it adds risk if that position is overrun or has to be evacuated.',
          fr: 'Savoir reconnaître les besoins qui doivent réellement atterrir dans le stockpile Main — plutôt que d’attendre — demande de l’expérience. Il en va de même pour le Front : sur-approvisionner un stockpile Front n’est jamais gratuit, cela ajoute un risque si la position est prise ou doit être évacuée.',
        },
      ], () => this.showTransportModal());
    });

    this.container.querySelector('#btn-stockpile-about')?.addEventListener('click', () => this.openSourceDialog());
    this.container.querySelectorAll<HTMLButtonElement>('[data-manage-role]').forEach(button => {
      button.addEventListener('click', () => this.openSourceDialog(button.dataset.manageRole as DepotRole, button.dataset.manageDepot));
    });

    // Status filter buttons
    this.container.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.filterStatus = (btn.getAttribute('data-filter') as FilterStatus) ?? 'all';
        this.render();
      });
    });

    // Generate Todolist modal
    this.container.querySelector('#btn-generate-todolist')?.addEventListener('click', () => {
      withActionGate('Generate Todolist', [
        {
          en: "Generating a plan simply applies a template on top of a stockpile snapshot — that snapshot isn't guaranteed to be up to date, complete, or aware of the current state of the war. Blindly trusting the result can lead to logistics decisions that hurt the regiment.",
          fr: 'Générer un plan ne fait qu’appliquer un template à un relevé de stock : ce relevé n’est pas forcément représentatif à l’instant T, ni complet, ni conscient de l’état actuel de la guerre. Un usage aveugle du résultat peut donc desservir le régiment.',
        },
        {
          en: 'MPF and standard Factory lists round up to full orders. Farm / Prod caps Factory output at the remaining whole-crate need. Use "MPF Todolist" or "Logi Calculator" to learn how to plan production by hand before relying on automatic generation.',
          fr: 'Les listes MPF et Factory standard arrondissent aux commandes complètes. Farm / Prod limite la production Factory aux caisses entières nécessaires. Utilisez « MPF Todolist » ou « Logi Calculator » pour apprendre à planifier la production à la main avant de vous fier à la génération automatique.',
        },
      ], () => this.showTodolistModal());
    });

    // Sort by gap toggle
    this.container.querySelector('#btn-sort-gap')?.addEventListener('click', () => {
      this.sortByGap = !this.sortByGap;
      this.render();
    });

    // Hide OK toggle
    this.container.querySelector('#btn-hide-ok')?.addEventListener('click', () => {
      this.hideOk = !this.hideOk;
      this.render();
    });

    // Search input
    this.container.querySelector('#search-items')?.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.render();
      const input = this.container?.querySelector<HTMLInputElement>('#search-items');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });

    // Section collapse toggles — no full re-render, just toggle class + arrow in place
    this.container.querySelectorAll('.section-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-section-key');
        if (!key) return;
        if (this.collapsedSections.has(key)) {
          this.collapsedSections.delete(key);
        } else {
          this.collapsedSections.add(key);
        }
        this.saveCollapsedSections();
        const wrapper = btn.nextElementSibling as HTMLElement | null;
        const arrow   = btn.querySelector('svg') as SVGElement | null;
        if (wrapper) wrapper.classList.toggle('hidden');
        if (arrow)   arrow.classList.toggle('rotate-90');
      });
    });

  }
}
