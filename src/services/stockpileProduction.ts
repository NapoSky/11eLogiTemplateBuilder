import { generateId } from '../types';
import type { MpfDataEntry, TodoList, TodoListItem, TodoProductionEntry } from '../types';
import { fullOrderCost } from './mpfCalculator';
import { FACTORY_QUEUE_CAPACITY, MATERIAL_KEYS, MATERIALS } from './productionPlanner';
import type { MaterialTotals } from './productionPlanner';
import { renderTodoList } from './todoListExporter';

export interface MpfProductionNeed {
  entry: MpfDataEntry;
  itemName: string;
  orderCount: number;
}

export interface FactoryProductionNeed {
  entry: TodoProductionEntry;
  itemName: string;
  toProduce: number;
}

const factoryOrderCount = (need: FactoryProductionNeed): number => Math.ceil(need.toProduce / FACTORY_QUEUE_CAPACITY);

export function productionNeedTotals(
  mpf: readonly MpfProductionNeed[],
  factory: readonly FactoryProductionNeed[],
  exactFactory = false,
): MaterialTotals {
  const total: MaterialTotals = { bmat: 0, rmat: 0, emat: 0, hemat: 0 };
  for (const { entry, orderCount } of mpf) {
    const cost = fullOrderCost(entry.cost, entry.maxCrates);
    for (const material of MATERIAL_KEYS) total[material] += cost[material] * orderCount;
  }
  for (const need of factory) {
    const crates = exactFactory ? Math.ceil(need.toProduce) : factoryOrderCount(need) * FACTORY_QUEUE_CAPACITY;
    for (const material of MATERIAL_KEYS) total[material] += (need.entry.cost[material] ?? 0) * crates;
  }
  return total;
}

export function formatProductionMaterials(total: MaterialTotals): string {
  return MATERIAL_KEYS.filter(material => total[material] > 0)
    .map(material => `${total[material].toLocaleString('en-GB')} ${MATERIALS[material].label}`).join(' / ') || '—';
}

/** Use the same complete document for previewing and opening it in the MPF editor. */
export function mpfProductionTodoList(
  mpf: readonly MpfProductionNeed[],
  title: string,
): TodoList {
  const orders = mpf.filter(need => need.orderCount > 0);
  const items: TodoListItem[] = orders.map(({ entry, itemName, orderCount }) => ({
    ...entry, id: generateId(), itemName, category: entry.itemCategory, orderCount,
  }));
  return { title, autoDate: true, faction: 'all', items, textBlocks: [] };
}

/** Preserve the regiment MPF export format, independently of Factory needs. */
export function renderMpfProductionNeeds(
  mpf: readonly MpfProductionNeed[],
  title: string,
  now = new Date(),
): string {
  const document = mpfProductionTodoList(mpf, title);
  return document.items.length ? renderTodoList(document, now) : '*(nothing to order)*';
}

/** One line per item, rounded up to full four-crate orders like the MPF regiment list. */
export function renderFactoryProductionNeeds(
  factory: readonly FactoryProductionNeed[],
  title: string,
  now = new Date(),
  exact = false,
): string {
  const crates = factory.filter(need => need.toProduce > 0);
  if (!crates.length) return '*(nothing to order)*';
  const items: TodoListItem[] = crates.flatMap(need => {
    const item: TodoListItem = {
      ...need.entry, id: generateId(), itemName: need.itemName, productionSource: 'factory',
      maxCrates: FACTORY_QUEUE_CAPACITY, orderCount: factoryOrderCount(need),
    };
    if (!exact) return [item];
    const quantity = Math.ceil(need.toProduce);
    const fullOrders = Math.floor(quantity / FACTORY_QUEUE_CAPACITY);
    const remainder = quantity % FACTORY_QUEUE_CAPACITY;
    const orders: TodoListItem[] = [];
    if (fullOrders) orders.push({ ...item, orderCount: fullOrders });
    if (remainder) orders.push({ ...item, id: generateId(), orderCount: 1, cratesPerOrder: remainder });
    return orders;
  });
  return renderTodoList({ title, autoDate: true, faction: 'all', items, textBlocks: [] }, now, !exact);
}
