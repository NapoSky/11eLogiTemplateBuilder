import { tryWriteLocalValue } from './localData';

export const CLEAR_CONFIRMATIONS_KEY = '11e.clearConfirmations.v1';
export const CLEAR_CONFIRMATIONS = [
  { id: 'mpf-todolist', label: 'MPF Todolist', detail: 'Clear the entire regiment todolist.' },
  { id: 'calculator', label: 'Logi Calculator', detail: 'Clear the displayed Factory or MPF draft.' },
  { id: 'template', label: 'Template', detail: 'Clear the entire template.' },
  { id: 'stockpile-csv', label: 'Stockpile CSV', detail: 'Clear all loaded stockpile snapshots.' },
  { id: 'comparison-template', label: 'Comparison template', detail: 'Clear the imported comparison template.' },
  { id: 'transport-plan', label: 'Prepare transport', detail: 'Clear all planned routes, draft quantities and notes.' },
  { id: 'facility-mission', label: 'Facility mission', detail: 'Clear the mission and its allocated stock.' },
  { id: 'facility-stock', label: 'Facility allocated stock', detail: 'Clear every allocated quantity, including filtered items.' },
  { id: 'facility-recipes', label: 'Facility recipes', detail: 'Reset all recipe choices to defaults.' },
  { id: 'tech-research', label: 'Tech research', detail: 'Clear recorded research and end simulations for both factions.' },
] as const;
export type ClearConfirmation = typeof CLEAR_CONFIRMATIONS[number]['id'];

function skippedConfirmations(): ClearConfirmation[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CLEAR_CONFIRMATIONS_KEY) ?? '[]');
    return Array.isArray(value) ? CLEAR_CONFIRMATIONS.filter(action => value.includes(action.id)).map(action => action.id) : [];
  } catch { return []; }
}

export function isClearConfirmationSkipped(action: ClearConfirmation): boolean {
  return skippedConfirmations().includes(action);
}

export function setClearConfirmationSkipped(action: ClearConfirmation, skip: boolean): boolean {
  const skipped = new Set(skippedConfirmations());
  if (skip) skipped.add(action); else skipped.delete(action);
  return tryWriteLocalValue(CLEAR_CONFIRMATIONS_KEY, JSON.stringify([...skipped]));
}
