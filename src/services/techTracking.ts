import { normalizeGameName } from './gameData';
import type { FactionFilter } from '../types';

export const TECH_STORAGE_KEY = 'techTracking.v1';
export type TechFaction = Exclude<FactionFilter, 'all'>;
export type TechBranch = 'vehicles' | 'equipment';
export type TechStatus = 'unlocked' | 'locked' | 'unknown' | 'inactive' | 'different-faction';
export type TechObservation = 'unlocked' | 'locked';

export interface TechResearch {
  observed: Record<string, TechObservation>;
  simulated: boolean;
  updatedAt: string | null;
  resetCount: number;
}

export interface TechState {
  version: 2;
  enabled: boolean;
  faction: TechFaction;
  research: Record<TechFaction, TechResearch>;
}

export interface TechChange { name: string; status: TechObservation; }

export const TECH_STATUS_LABELS: Record<TechStatus, string> = {
  unlocked: 'Unlocked', locked: 'Locked', unknown: 'Needs review',
  inactive: 'Tracking off', 'different-faction': 'Different faction',
};

export const techKey = (name: string): string => normalizeGameName(name).toLowerCase();
export const techFactionLabel = (faction: TechFaction): string => faction === 'warden' ? 'Warden' : 'Colonial';

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const validKey = (key: string) => key.length > 0 && key.length <= 240 && !['__proto__', 'constructor', 'prototype'].includes(key);

export const isTechFaction = (value: unknown): value is TechFaction => value === 'warden' || value === 'colonial';

const isTechResearch = (value: unknown): value is TechResearch => object(value) &&
  typeof value.simulated === 'boolean' &&
  typeof value.resetCount === 'number' && Number.isSafeInteger(value.resetCount) && value.resetCount >= 0 &&
  (value.updatedAt === null || (typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt)))) &&
  object(value.observed) && Object.entries(value.observed).every(([key, status]) =>
    validKey(key) && (status === 'locked' || status === 'unlocked'));

export function isTechState(value: unknown): value is TechState {
  return object(value) && value.version === 2 && typeof value.enabled === 'boolean' &&
    isTechFaction(value.faction) && object(value.research) &&
    isTechResearch(value.research.warden) && isTechResearch(value.research.colonial);
}

export const emptyTechResearch = (): TechResearch => ({ observed: {}, simulated: false, updatedAt: null, resetCount: 0 });
export const emptyTechState = (): TechState => ({
  version: 2, enabled: false, faction: 'warden', research: { warden: emptyTechResearch(), colonial: emptyTechResearch() },
});

/** Old saves put each edited profile at the end of the array. */
export function migrateTechState(value: unknown): TechState | undefined {
  if (!object(value) || value.version !== 1 || typeof value.enabled !== 'boolean' || !Array.isArray(value.profiles)) return;
  const state = emptyTechState();
  const active = object(value.active) && isTechFaction(value.active.faction) ? value.active : undefined;
  state.enabled = value.enabled && !!active;
  if (active && isTechFaction(active.faction)) state.faction = active.faction;
  let selectedResearch: TechResearch | undefined;
  for (const profile of value.profiles) {
    if (!object(profile) || !object(profile.context) || !isTechFaction(profile.context.faction)) continue;
    const { observed, simulated, updatedAt, resetCount = 0 } = profile;
    const research = { observed, simulated, updatedAt, resetCount };
    if (!isTechResearch(research)) continue;
    const { faction, shard, war } = profile.context;
    state.research[faction] = research;
    if (active && faction === active.faction && shard === active.shard && war === active.war) selectedResearch = research;
  }
  if (selectedResearch) state.research[state.faction] = selectedResearch;
  return state;
}

export function applyTechObservations(
  research: TechResearch, changes: readonly TechChange[], timestamp: string, { allowRelock = false } = {},
): TechResearch {
  const observed = { ...research.observed };
  let changed = false;
  for (const { name, status } of changes) {
    const key = techKey(name);
    if (!validKey(key) || (status !== 'unlocked' && status !== 'locked')) continue;
    if (observed[key] === status || (!allowRelock && observed[key] === 'unlocked')) continue;
    observed[key] = status;
    changed = true;
  }
  return changed ? { ...research, observed, updatedAt: timestamp } : research;
}

export const FACILITY_TIER_TECH = { 2: 'Tier 2 Facilities', 3: 'Tier 3 Facilities' } as const;

export const TECH_RESEARCH_NAMES = [
  FACILITY_TIER_TECH[2], FACILITY_TIER_TECH[3], 'Support Bunkers (Tier 3)',
] as const;

// Sources and acquisition methods for the starting catalogue are documented in docs/game-data.md.
// Production views still require a recipe in the relevant catalogue.
const startingEquipment = new Set([
  'Bandages', 'Barbed Wire', 'Blood Plasma', 'First Aid Kit', 'Mammon 91-b',
  'Metal Beam', 'Radio', 'Sandbag', 'Shovel', 'Soldier Supplies', 'Trauma Kit', 'Wrench',
  'Gas Mask Filter', 'Tripod', 'Water Bucket',
  'BMS - Class 2 Mobile Auto-Crane', 'BMS - Universal Assembly Rig',
  'BMS - Aquatipper', 'BMS - Ironship',
  'BMS Linerunner', 'BMS Mineseeker', 'BMS Railtruck', 'BMS Stowheel', 'BMS Tinderbox',
  'Liquid Container', 'Material Pallet', 'Resource Container', 'Shipping Container',
].map(techKey));
// Ammunition without its own research unlock. Facilities checks the recipe's building and upgrade separately.
const startingAmmunition = new Set([
  '.44 Mag', '7.62mm', '7.92mm', '8mm', '9mm', '12.7mm', '14.5mm', '20mm', 'Buckshot', 'Absol Anti-Aircraft Rounds',
  '30mm', '40mm', '68mm', '75mm', '94.5mm', '950-70b Anti-Aircraft Shell', '120mm', '150mm', '300mm',
  'Mortar Shell', 'Flare Mortar Shell', 'Shrapnel Mortar Shell', 'Incendiary Mortar Shell', 'White Ember Bomblet',
  'RPG', 'AP/RPG', 'ARC/RPG', '3C-High Explosive Rocket', '4C-Fire Rocket', '921 Ogre Rocket',
  '250mm "Fury" Shell', '250mm "Purity" Shell', 'Shatter Missile', 'Flame Ammo',
  'Tremola Grenade GPb-1',
  'Moray Torpedo', 'Quillback Torpedo', 'Tenta Torpedo', 'E680-S Rudder Lock', 'E681-B Hullbreaker Mine', 'Naval Buoy',
  'Model-7 "Evie"', 'Model-8 "Kappa"', 'Mark II Raidbreaker',
].map(techKey));
const factionStartingEquipment: Record<TechFaction, ReadonlySet<string>> = {
  warden: new Set([
    'No.2 Loughcaster', 'A3 Harpa Fragmentation Grenade', "Willow's Bane Ammo", 'Dunne Transport', 'Dunne Loadlugger 3c',
    'B2 Varsi Anti-Tank Grenade', 'Cloud Tooth Rocket', 'Dunne Fuelrunner 2d',
  ].map(techKey)),
  colonial: new Set([
    'Argenti r.II Rifle', 'Bomastone Grenade', '"Molten Wind" v.II Ammo', 'R-1 Hauler', 'R-5 "Atlas" Hauler',
    '912 Shrike Rounds', 'RR-3 "Stolon" Tanker',
  ].map(techKey)),
};
const startingResources = new Set([
  'Aluminum', 'Coal', 'Components', 'Copper', 'Iron', 'Oil', 'Salvage', 'Sulfur', 'Water',
  'Aluminum Alloy', 'Basic Materials', 'Copper Alloy', 'Diesel', 'Explosive Powder', 'Gravel',
  'Heavy Explosive Powder', 'Iron Alloy', 'Refined Materials',
  'Assembly Materials I', 'Assembly Materials II', 'Coke', 'Construction Materials', 'Maintenance Supplies', 'Petrol',
].map(techKey));
const spawnPistols: Record<TechFaction, string> = { warden: 'Ahti Model 2', colonial: 'Ferro 879' };
const productionRequirements = new Map([
  [techKey('Assembly Materials V'), FACILITY_TIER_TECH[3]],
]);

export function startingTechLabel(name: string, faction: TechFaction): string | undefined {
  const key = techKey(name);
  if (startingAmmunition.has(key) || startingEquipment.has(key) || factionStartingEquipment[faction].has(key)) return 'Starting tech';
  if (startingResources.has(key)) return 'Starting resource';
  if (key === techKey('Hammer') || key === techKey(spawnPistols[faction])) return 'Spawn equipment';
  if (key === techKey('Blumfield LK205')) return 'Map spawn';
}

export function techStatus(
  state: TechState, name: string, factions: readonly TechFaction[] = [], context: FactionFilter = 'all',
): Exclude<TechStatus, 'unknown'> {
  if (!state.enabled) return 'inactive';
  const { faction } = state;
  const research = state.research[faction];
  if ((context !== 'all' && context !== faction) ||
    (factions.length && !factions.includes(faction))) return 'different-faction';
  if (research.simulated || startingTechLabel(name, faction)) return 'unlocked';
  const key = techKey(name);
  const observed = research.observed[key];
  if (observed === 'unlocked' || observed === 'locked') return observed;
  const requirement = productionRequirements.get(key);
  return requirement ? techStatus(state, requirement, [], context) : 'locked';
}

export function isTechConfirmed(status: TechStatus): boolean {
  return status === 'unlocked' || status === 'inactive';
}

export function techStatusMessage(state: TechState, context: FactionFilter = 'all'): string {
  if (!state.enabled) return '';
  const label = techFactionLabel(state.faction);
  if (context !== 'all' && state.faction !== context) return `${label} tech · choose the matching faction in Tech`;
  return `${label} tech${state.research[state.faction].simulated ? ' · Simulation: all tech unlocked' : ''}`;
}
