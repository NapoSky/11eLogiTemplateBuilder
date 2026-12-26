import { showToast } from './toast';
export type UndoScope = 'template' | 'todolist' | 'stockpile' | 'facilities' | 'tech' | 'learning' | `run:${string}:${number}`;
interface Binding<T> {
  read: () => T;
  write: (value: T) => void;
  validateRestore?: (value: T, context: { current: T; desired: T }) => void;
  canRestore?: () => boolean;
}
interface Entry extends Binding<any> { label: string; before: any; after: any; bytes: number; group?: object; }
interface UndoOptions {
  /** Consecutive edits sharing this token form one step; any other action ends the group. */
  group?: object;
  toast?: boolean;
}
const histories = new Map<UndoScope, { undo: Entry[]; redo: Entry[] }>();
let active: UndoScope = 'template';
let nested = 0;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const equal = (a: any, b: any) => JSON.stringify(a) === JSON.stringify(b);
const object = (value: any) => value !== null && typeof value === 'object' && !Array.isArray(value);
const conflict = () => { throw new Error('This change conflicts with newer edits. They have been kept.'); };
const history = (scope: UndoScope) => { if (!histories.has(scope)) histories.set(scope, { undo: [], redo: [] }); return histories.get(scope)!; };
const notify = () => window.dispatchEvent(new Event('undo:changed'));
const blocked = (message: string): false => { showToast(message, { id: 'workspace-undo-feedback', type: 'error' }); return false; };

/** Restore only changed fields. Unrelated edits and newly added rows survive. */
export function mergeUndo(expected: any, desired: any, current: any): any {
  if (equal(expected, desired)) return current;
  if (equal(current, desired)) return current;
  if (equal(current, expected)) return clone(desired);
  if ([expected, desired, current].every(object)) {
    const result = { ...current };
    for (const key of new Set([...Object.keys(expected), ...Object.keys(desired)])) {
      if (equal(expected[key], desired[key])) continue;
      if (['__proto__', 'prototype', 'constructor'].includes(key)) conflict();
      if (!Object.hasOwn(desired, key)) { if (!equal(current[key], expected[key])) conflict(); delete result[key]; }
      else if (!Object.hasOwn(expected, key)) { if (Object.hasOwn(current, key) && !equal(current[key], desired[key])) conflict(); result[key] = clone(desired[key]); }
      else result[key] = mergeUndo(expected[key], desired[key], current[key]);
    }
    return result;
  }
  if ([expected, desired, current].every(Array.isArray)) {
    const key = ['id', 'itemId'].find(key => [...expected, ...desired, ...current].every(row => object(row) && typeof row[key] === 'string') && [expected, desired, current].every(rows => new Set(rows.map((row: any) => row[key])).size === rows.length));
    if (!key) conflict();
    const identity = key!;
    const before = new Map<string, any>(expected.map((row: any) => [row[identity], row]));
    const after = new Map<string, any>(desired.map((row: any) => [row[identity], row]));
    const result = current.slice();
    for (const id of new Set([...before.keys(), ...after.keys()])) {
      const index = result.findIndex((row: any) => row[identity] === id);
      if (equal(before.get(id), after.get(id))) continue;
      if (!after.has(id)) { if (index >= 0) { if (!equal(result[index], before.get(id))) conflict(); result.splice(index, 1); } }
      else if (!before.has(id)) {
        if (index >= 0) { if (!equal(result[index], after.get(id))) conflict(); continue; }
        const desiredIndex = desired.findIndex((row: any) => row[identity] === id);
        const previous = desired.slice(0, desiredIndex).reverse().find((row: any) => result.some((candidate: any) => candidate[identity] === row[identity]));
        const next = desired.slice(desiredIndex + 1).find((row: any) => result.some((candidate: any) => candidate[identity] === row[identity]));
        const position = previous ? result.findIndex((row: any) => row[identity] === previous[identity]) + 1 : next ? result.findIndex((row: any) => row[identity] === next[identity]) : Math.min(desiredIndex, result.length);
        result.splice(position, 0, clone(after.get(id)));
      } else {
        if (index < 0) conflict();
        result[index] = mergeUndo(before.get(id), after.get(id), result[index]);
      }
    }
    const shared = new Set([...before.keys()].filter(id => after.has(id)));
    const order = (rows: any[]) => rows.map(row => row[identity]).filter(id => shared.has(id));
    if (!equal(order(expected), order(desired))) {
      const currentIds = new Set(result.map((row: any) => row[identity]));
      if (!equal(order(result), order(expected).filter(id => currentIds.has(id)))) conflict();
      const ordered = desired.filter((row: any) => shared.has(row[identity]) && currentIds.has(row[identity])).map((row: any) => result.find((candidate: any) => candidate[identity] === row[identity]));
      let index = 0;
      return result.map((row: any) => shared.has(row[identity]) ? ordered[index++] : row);
    }
    return result;
  }
  return conflict();
}
export function setUndoScope(scope: UndoScope): void { active = scope; notify(); }
export function undoState(scope: UndoScope = active): { undo: string | null; redo: string | null } {
  const state = history(scope);
  const label = (entry?: Entry) => entry && (!entry.canRestore || entry.canRestore()) ? entry.label : null;
  return { undo: label(state.undo.at(-1)), redo: label(state.redo.at(-1)) };
}
export function undoable<T, R>(scope: UndoScope, label: string, binding: Binding<T>, action: () => R, options: UndoOptions = {}): R {
  if (nested) return action();
  const before = clone(binding.read()); nested++;
  try { return action(); } finally {
    nested--;
    const after = clone(binding.read());
    if (!equal(before, after)) {
      const state = history(scope), previous = state.undo.at(-1);
      if (options.group && previous?.group === options.group && !state.redo.length && equal(previous.after, before)) {
        previous.after = after;
        previous.bytes = JSON.stringify([previous.before, after]).length * 2;
        if (equal(previous.before, after)) state.undo.pop();
      } else {
        state.undo.push({ ...binding, label, before, after, bytes: JSON.stringify([before, after]).length * 2, group: options.group });
      }
      state.redo = [];
      while (state.undo.length > 1 && (state.undo.length > 30 || state.undo.reduce((sum, item) => sum + item.bytes, 0) > 16_000_000)) state.undo.shift();
      notify();
      if (options.toast !== false) showToast(label, { id: 'workspace-undo-toast', duration: 6000, actionLabel: 'Undo', onAction: () => undoAction(scope) });
    }
  }
}
export function undoAction(scope: UndoScope = active, redo = false): boolean {
  if (scope !== active) return blocked('Open the original workspace to undo this change.');
  if (document.querySelector('[data-pause-workspace-history]')) return blocked('Close the planning window before using workspace Undo or Redo.');
  const state = history(scope), from = redo ? state.redo : state.undo, to = redo ? state.undo : state.redo;
  const entry = from.at(-1); if (!entry) return false;
  if (entry.canRestore && !entry.canRestore()) return blocked('Wait for this workspace to finish loading before undoing.');
  try {
    const original = clone(entry.read());
    const desired = redo ? entry.after : entry.before;
    const value = mergeUndo(redo ? entry.before : entry.after, desired, original);
    entry.validateRestore?.(value, { current: original, desired });
    const intended = clone(value);
    nested++;
    try {
      entry.write(value);
      if (!equal(entry.read(), intended)) throw new Error('The change could not be applied. Undo history has been kept.');
    } catch (error) {
      try { entry.write(original); } catch { /* The storage error remains visible in Local data. */ }
      throw error;
    } finally { nested--; }
    entry.group = undefined;
    from.pop(); to.push(entry); document.getElementById('workspace-undo-toast')?.remove(); document.getElementById('workspace-undo-feedback')?.remove(); notify(); return true;
  } catch (error) { return blocked(error instanceof Error ? error.message : 'This change could not be undone.'); }
}
export function clearUndoHistory(): void { histories.clear(); document.getElementById('workspace-undo-toast')?.remove(); document.getElementById('workspace-undo-feedback')?.remove(); notify(); }
window.addEventListener('storage', event => {
  if (event.key === null) { clearUndoHistory(); return; }
  const key = event.key;
  const affected = key === 'todolist' ? ['todolist'] : key === 'productionRun' ? [...histories.keys()].filter(scope => scope.startsWith('run:')) : key === 'techTracking.v1' ? ['tech'] : key.startsWith('facilities') ? ['facilities'] : key.startsWith('stockpile_') ? ['stockpile'] : ['template', 'templateBackground', 'iconScale'].includes(key) ? ['template'] : [];
  for (const scope of affected) histories.delete(scope as UndoScope);
  if (affected.length) notify();
});
