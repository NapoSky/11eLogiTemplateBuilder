import { TODO_CATEGORIES, TODO_CATEGORY_LABELS } from '../types';
import type { ProductionSource, TodoCategory } from '../types';
import { regionalIndicator } from './discordPreview';
import type { Material } from './productionPlanner';
import type { DepotRole } from './stockpileLogistics';

export const FORGE_TODOLIST_LIMIT = 4000;
export const FARM_PROD_FACTORY_DEFAULTS = new Set(['Soldier Supplies']);
const assetNames = new Intl.Collator('en', { ignorePunctuation: true, numeric: true });
export const FARM_PROD_DEPOT_LABELS: Record<DepotRole, string> = {
  backline: 'Prod Stockpile', intermediate: 'Main Stockpile', front: 'Front Stockpile',
};
export const FARM_PROD_PRIORITIES = {
  high: { emoji: '🟥', label: 'High priority' },
  mid: { emoji: '🔶', label: 'Mid priority' },
  low: { emoji: '🟢', label: 'Low priority' },
  pause: { emoji: '❌', label: 'Stop/Pause' },
} as const;
export type FarmProdPriority = keyof typeof FARM_PROD_PRIORITIES;
export const FARM_PROD_STATUSES = {
  ...FARM_PROD_PRIORITIES,
  covered: { emoji: '❌', label: 'Covered' },
} as const;
export type FarmProdStatus = keyof typeof FARM_PROD_STATUSES;

export interface FarmProdChoices {
  priorities: Map<string, FarmProdPriority>;
  sources: Map<string, ProductionSource>;
  overrides: Set<string>;
}

export interface FarmProdDraft {
  title: string;
  depots: Record<DepotRole, string>;
  showCovered: boolean;
}

export interface FarmProdItem {
  key: string;
  name: string;
  iconPath: string;
  stock: number;
  target: number;
  targetUnit: 'crates' | 'units';
  backline: number;
  remaining: number;
  priority: FarmProdPriority;
  category: TodoCategory;
  defaultSource: ProductionSource;
  source: ProductionSource;
  canSwitchSource: boolean;
  overridden: boolean;
}

export interface FarmProdMaterialStock {
  key: string;
  name: string;
  iconPath: string;
  material: Material;
  stockUnits: number;
  reserveUnits: number | null;
}

export interface FarmProdRefineryLine extends FarmProdMaterialStock {
  workshopUnits: number;
  suggestedStatus: FarmProdStatus;
  priorityOverride?: FarmProdPriority;
}

export function farmProdCategoryLabel(category: TodoCategory): string {
  return category === 'utility' ? 'Support / Utility' : TODO_CATEGORY_LABELS[category];
}

export function farmProdStockPriority(covered: number, target: number): FarmProdPriority {
  if (covered >= target) return 'pause';
  const coverage = covered / target;
  if (coverage < 0.25) return 'high';
  return coverage < 0.75 ? 'mid' : 'low';
}

export function farmProdItems(rows: readonly FarmProdItem[], showCovered: boolean) {
  return rows.filter(row => row.remaining > 0 || row.overridden || showCovered)
    .sort((left, right) => assetNames.compare(left.name, right.name));
}

export function farmProdRefineryStatus(stockUnits: number, reserveUnits: number | null, workshopUnits: number): FarmProdStatus {
  const targetUnits = Math.max(reserveUnits ?? 0, workshopUnits);
  return stockUnits >= targetUnits ? 'covered' : farmProdStockPriority(stockUnits, targetUnits);
}

export function renderFarmProdBriefing(
  draft: FarmProdDraft,
  rows: readonly FarmProdItem[],
  refinery: readonly FarmProdRefineryLine[],
): string {
  const singleLine = (text: string) => text.replace(/\s+/g, ' ').trim();
  const lines = [`**__${singleLine(draft.title) || 'LOGISTIC FARM/PROD ORG'}__**`, ''];
  for (const role of Object.keys(FARM_PROD_DEPOT_LABELS) as DepotRole[]) {
    lines.push(`*${FARM_PROD_DEPOT_LABELS[role]} : ${singleLine(draft.depots[role]) || '—'}*`);
  }
  lines.push('', '__Kind reminder:__',
    '🟥 High priority / 🔶 Mid priority',
    '🟢 Low priority / ❌ Stop/Pause');

  const priorityForBriefing = (row: FarmProdItem): FarmProdPriority => row.remaining === 0 ? 'pause' : row.priority;
  if (refinery.length) {
    lines.push('', '**__Raffinerie / Refinery__**',
      ...refinery.map(row => {
        const status = row.priorityOverride ?? row.suggestedStatus;
        return `${FARM_PROD_STATUSES[status].emoji} ${row.name}`;
      }));
  }

  const production = farmProdItems(rows, draft.showCovered);
  if (production.length) {
    lines.push('', '**__Usine / Factory__**',
      '🇫🇷 Produisez par ordre de priorité en respectant les cibles du template.',
      '🇬🇧 Produce by priority and follow the stockpile template targets.');
  }
  for (const category of TODO_CATEGORIES) {
    const group = production.filter(row => row.category === category);
    const listedRows = group.filter(row => row.source === 'factory' || row.overridden || row.source !== row.defaultSource || row.remaining === 0);
    const hasMpfOrders = group.some(row => row.source === 'mpf' && row.remaining > 0 && row.priority !== 'pause');
    if (!listedRows.length && !hasMpfOrders) continue;
    lines.push('', `**${farmProdCategoryLabel(category)}**`);
    if (hasMpfOrders) lines.push('Follow MPF Todolist');
    for (const priority of Object.keys(FARM_PROD_PRIORITIES) as FarmProdPriority[]) {
      const names = listedRows.filter(row => priorityForBriefing(row) === priority).map(row =>
        row.source === 'mpf' && priority !== 'pause' ? `${row.name} (MPF)` : row.name,
      );
      for (let i = 0; i < names.length; i += 3) {
        lines.push(`${FARM_PROD_PRIORITIES[priority].emoji} ${names.slice(i, i + 3).join(', ')}`);
      }
    }
  }
  lines.push('', `${regionalIndicator(0)}・For Quartermaster, don't touch.`);
  return lines.join('\n');
}
