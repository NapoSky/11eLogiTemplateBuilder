import { FACILITY_TIER_TECH, type TechFaction } from './techTracking';

const labelKey = (text: string): string => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

function differsByOneCharacter(first: string, second: string): boolean {
  const [shorter, longer] = first.length <= second.length ? [first, second] : [second, first];
  if (longer.length - shorter.length > 1) return false;
  const mismatch = [...shorter].findIndex((character, i) => character !== longer[i]);
  if (mismatch < 0) return longer.length === shorter.length + 1;
  return shorter.slice(mismatch + Number(shorter.length === longer.length)) === longer.slice(mismatch + 1);
}

export interface TechNotification {
  faction: TechFaction;
  names: string[];
  unmatched: number;
}

/** Match only catalogue names from a notification with an explicit faction and unlock heading. */
export function parseTechNotification(text: string, catalogue: readonly string[]): TechNotification | undefined {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const heading = lines.findIndex(line => /^(?:wardens|colonials)haveunlockedtechnolog(?:y|v)$/.test(labelKey(line)));
  if (heading < 0) return undefined;
  const faction = labelKey(lines[heading]).startsWith('wardens') ? 'warden' : 'colonial';
  const labels = new Map<string, string | undefined>();
  const register = (label: string, name: string) => {
    const key = labelKey(label);
    labels.set(key, labels.has(key) && labels.get(key) !== name ? undefined : name);
  };
  for (const name of catalogue) register(name, name);
  for (const tier of [2, 3] as const) {
    if (catalogue.includes(FACILITY_TIER_TECH[tier])) register(`Facilities (Tier ${tier})`, FACILITY_TIER_TECH[tier]);
  }
  const names: string[] = [];
  let unmatched = 0;
  for (const line of lines.slice(heading + 1)) {
    // The part in parentheses can be the in-game class. Tier numbers are part of the name.
    const text = line.replace(/^\W*5C(?=[\s-]*\d)/i, 'SC');
    const label = labelKey(text.replace(/\s+[(\[](?!tier\b)[^()\[\]]+[)\]|]?\s*$/i, ''));
    let name = labels.get(labelKey(text)) ?? labels.get(label);
    if (!name && label.length >= 10 && !labels.has(label)) {
      // Allow one misread letter only when it leaves a single name and retains every model digit.
      const digits = label.replace(/[^0-9]/g, '');
      const nearby = new Set([...labels].flatMap(([key, match]) =>
        match && key.replace(/[^0-9]/g, '') === digits && differsByOneCharacter(key, label) ? [match] : []));
      if (nearby.size === 1) name = nearby.values().next().value;
    }
    if (name) names.push(name);
    else unmatched++;
  }
  return { faction, names, unmatched };
}
