import { isFacilityMission, isFacilityProfile } from './facilitiesPlanner';
import { isTechState, techFactionLabel, TECH_STORAGE_KEY, type TechState } from './techTracking';
import { isValidBackground } from '../types';
export const LOCAL_DATA_EVENT = 'local-data:changed';
const META_KEY = '11e.localData.timestamps.v1';
const failures = new Map<string, string>();
type Group = 'Template' | 'Production' | 'Stockpiles' | 'Facilities' | 'Tech' | 'Preferences' | 'Recovery copies';
export interface LocalDataEntry { key: string; group: Group; name: string; json?: boolean; shape?: (value: any) => boolean; summary?: (value: any) => string; }
const array = (value: any) => Array.isArray(value);
const document = (value: any) => value && array(value.items) && (value.textBlocks === undefined || array(value.textBlocks));
const template = (value: any) => value && array(value.sections) && value.sections.every((section: any) => section && array(section.icons));
const count = (amount: number, label: string) => `${amount} ${label}${amount === 1 ? '' : 's'}`;
const todoSummary = (value: any) => `${value.title ? `${value.title} · ` : ''}${count(value.items.length, 'order')}${value.textBlocks?.length ? ` · ${count(value.textBlocks.length, 'text block')}` : ''}`;
export const LOCAL_DATA_ENTRIES: readonly LocalDataEntry[] = [
  { key: '11e.clearConfirmations.v1', group: 'Preferences', name: 'Clear confirmations', json: true, shape: value => array(value) && value.every((entry: unknown) => typeof entry === 'string'), summary: value => value.length ? `${value.length} confirmations skipped` : 'All confirmations enabled' },
  { key: 'template', group: 'Template', name: 'Template', json: true, shape: template, summary: value => `${count(value.sections.length, 'section')} · ${count(value.sections.reduce((sum: number, section: any) => sum + section.icons.length, 0), 'icon')}` },
  { key: 'templateBackground', group: 'Template', name: 'Background', json: true, shape: isValidBackground, summary: value => value.kind === 'upload' ? 'Uploaded image' : value.kind === 'preset' ? 'Background preset' : value.kind === 'url' ? 'Image URL' : 'Solid color' },
  { key: 'todolist', group: 'Production', name: 'MPF Todolist', json: true, shape: document, summary: todoSummary },
  { key: 'productionRun', group: 'Production', name: 'Logi Calculator profiles', json: true, shape: value => value && (document(value) || ([2, 3].includes(value.version) && value.runs && ['factory', 'mpf'].every(source => value.version === 3 ? array(value.runs[source]) && value.runs[source].length === 2 && value.runs[source].every(document) : document(value.runs[source])))), summary: value => value.runs ? ['factory', 'mpf'].flatMap(source => (array(value.runs[source]) ? value.runs[source] : [value.runs[source]]).map((run: any, index: number) => run.items.length || run.textBlocks?.length ? `${source === 'factory' ? 'Factory' : 'MPF'} ${index + 1}: ${count(run.items.length, 'order')}` : '').filter(Boolean)).join(' · ') || 'No calculator orders saved' : todoSummary(value) },
  { key: 'stockpile_csv_entries', group: 'Stockpiles', name: 'Stockpile snapshots', json: true, shape: value => array(value) && value.every((entry: any) => entry && typeof entry.id === 'string' && entry.items && typeof entry.items === 'object'), summary: value => `${value.length} snapshots · ${new Set(value.map((entry: any) => entry.depotName || entry.label)).size} depots` },
  { key: 'stockpile_tpl_file', group: 'Stockpiles', name: 'Imported comparison template', json: true, shape: template, summary: value => `${value.sections.length} sections` },
  { key: 'stockpile_tpl_filename', group: 'Stockpiles', name: 'Comparison file name' },
  { key: 'stockpile_tpl_source', group: 'Stockpiles', name: 'Comparison source' },
  { key: 'stockpile_calculation_roles', group: 'Stockpiles', name: 'Roles included in calculations', json: true, shape: array, summary: value => `${value.length} selected roles` },
  { key: 'stockpile_transport_exclusions', group: 'Stockpiles', name: 'Transport exclusions', json: true, shape: array, summary: value => `${value.length} exclusions` },
  { key: 'stockpile_deduct_backline', group: 'Stockpiles', name: 'Backline deduction' },
  { key: 'facilitiesMission.v1', group: 'Facilities', name: 'Task force mission and allocated stock', json: true, shape: isFacilityMission, summary: value => `${value.title || 'Unnamed task force'} · ${count(value.objectives.length, 'objective')}${Object.values(value.available).some(amount => Number(amount) > 0) ? ` · ${count(Object.values(value.available).filter(amount => Number(amount) > 0).length, 'allocated material')}` : ''}` },
  { key: 'facilitiesProfile.v1', group: 'Facilities', name: 'Facility profile', json: true, shape: isFacilityProfile, summary: value => `${value.name}${value.location ? ` · ${value.location}` : ''}` },
  { key: TECH_STORAGE_KEY, group: 'Tech', name: 'Research progress', json: true, shape: isTechState, summary: (value: TechState) => {
    const { faction, research } = value;
    const unlocks = Object.values(research[faction].observed).filter(status => status === 'unlocked').length;
    return `${techFactionLabel(faction)} selected · ${count(unlocks, 'confirmed unlock')}`;
  } },
  ...['iconScale', 'templateFaction', 'viewMode', 'productionWorkspace', 'productionRunTransport', '11e-caution-notice-dismissed'].map(key => ({ key, group: 'Preferences' as const, name: ({ iconScale: 'Icon size', templateFaction: 'Template faction', viewMode: 'Last workspace', productionWorkspace: 'Production workspace', productionRunTransport: 'Legacy transport choice', '11e-caution-notice-dismissed': 'Information notice' } as Record<string, string>)[key] })),
  { key: 'stockpile_collapsed', group: 'Preferences', name: 'Collapsed stockpile sections', json: true, shape: array, summary: value => `${value.length} collapsed sections` },
  ...['productionRun_beforeSingleQueue', 'productionRun_beforeSingleOrder', 'productionRun_beforeFactoryCapacity'].map((key, index) => ({ key, group: 'Recovery copies' as const, name: ['Before queue migration', 'Before order migration', 'Before Factory capacity migration'][index], json: true })),
  ...['stockpile_csv_items', 'stockpile_csv_header', 'stockpile_csv_filename', 'stockpile_todolist_roles'].map(key => ({ key, group: 'Recovery copies' as const, name: `Legacy ${key.replace('stockpile_', '').replaceAll('_', ' ')}`, json: key !== 'stockpile_csv_filename' })),
];
const announce = () => window.dispatchEvent(new Event(LOCAL_DATA_EVENT));
function dates(): Record<string, string> {
  try { const value = JSON.parse(localStorage.getItem(META_KEY) ?? '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
function changed(key: string): void {
  failures.delete(key);
  try { localStorage.setItem(META_KEY, JSON.stringify({ ...dates(), [key]: new Date().toISOString() })); } catch { /* The data write succeeded; an unavailable timestamp is not a failed save. */ }
  announce();
}
export function writeLocalValue(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch (error) { failures.set(key, 'Latest changes could not be saved. Export a copy of your work.'); announce(); throw error; }
  changed(key);
}
export function removeLocalValue(key: string): void {
  try { localStorage.removeItem(key); } catch (error) { failures.set(key, 'The saved data could not be removed.'); announce(); throw error; }
  changed(key);
}
/** Editing remains usable when persistence is blocked; the global status retains the failure. */
export function tryWriteLocalValue(key: string, value: string): boolean { try { writeLocalValue(key, value); return true; } catch { return false; } }
export function tryRemoveLocalValue(key: string): boolean { try { removeLocalValue(key); return true; } catch { return false; } }
export function localSaveFailureCount(): number { return failures.size; }
export function latestLocalWrite(): { name: string; at: string } | null {
  const timestamps = dates();
  const entry = LOCAL_DATA_ENTRIES.filter(entry => typeof timestamps[entry.key] === 'string' && Number.isFinite(Date.parse(timestamps[entry.key]))).sort((a, b) => timestamps[b.key].localeCompare(timestamps[a.key]))[0];
  return entry ? { name: entry.name, at: timestamps[entry.key] } : null;
}
export interface LocalDataRow extends LocalDataEntry { state: 'Saved' | 'Empty' | 'Not saved' | 'Needs review' | 'Save failed' | 'Unavailable'; detail: string; savedAt: string | null; bytes: number; }
export function readLocalData(): LocalDataRow[] {
  const timestamps = dates();
  return LOCAL_DATA_ENTRIES.map(entry => {
    let raw: string | null;
    try { raw = localStorage.getItem(entry.key); } catch { return { ...entry, state: 'Unavailable', detail: 'Browser storage cannot be read.', savedAt: null, bytes: 0 }; }
    const savedAt = typeof timestamps[entry.key] === 'string' && Number.isFinite(Date.parse(timestamps[entry.key])) ? timestamps[entry.key] : null;
    const base = { ...entry, savedAt, bytes: (raw?.length ?? 0) * 2 };
    if (failures.has(entry.key)) return { ...base, state: 'Save failed', detail: failures.get(entry.key)! };
    if (raw === null) return { ...base, state: 'Not saved', detail: 'No local copy. The workspace uses its defaults.' };
    try {
      const value = entry.json ? JSON.parse(raw) : raw;
      if (entry.shape && !entry.shape(value)) throw new Error('Unrecognized structure');
      const empty = raw === '' || (Array.isArray(value) && value.length === 0) || (value?.sections?.length === 0) || (value?.items?.length === 0 && !value?.textBlocks?.length) || (value?.objectives?.length === 0 && !Object.values(value.available ?? {}).some(amount => Number(amount) > 0));
      return { ...base, state: empty ? 'Empty' : 'Saved', detail: entry.summary ? entry.summary(value) : entry.json ? 'Saved local data' : raw };
    } catch { return { ...base, state: 'Needs review', detail: 'The local copy could not be read in its expected format.' }; }
  });
}
