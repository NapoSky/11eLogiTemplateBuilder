import referenceOrder from '../data/techResearchOrder.json';
import { techKey, type TechBranch, type TechFaction } from './techTracking';

const rankByName = (rows: readonly (readonly string[])[]): ReadonlyMap<string, number> =>
  new Map(rows.flatMap((names, row) => names.map(name => [techKey(name), row] as const)));

const referenceRanks: Record<TechFaction, Record<TechBranch, ReadonlyMap<string, number>>> = {
  warden: {
    vehicles: rankByName(referenceOrder.warden.vehicles),
    equipment: rankByName(referenceOrder.warden.equipment),
  },
  colonial: {
    vehicles: rankByName(referenceOrder.colonial.vehicles),
    equipment: rankByName(referenceOrder.colonial.equipment),
  },
};

export function researchRank(name: string, faction: TechFaction, branch: TechBranch): number | undefined {
  return referenceRanks[faction][branch].get(techKey(name));
}
