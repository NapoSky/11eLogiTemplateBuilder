import catalogue from '../data/forgeEmojis.json';
import { getBaseUrl } from '../config';

export interface DiscordEmoji {
  id: string;
  name: string;
  animated: boolean;
  label: string;
  asset: string;
}

/** Snapshot of the application emojis resolved by 11eForge on publication. */
export const FORGE_EMOJIS: readonly DiscordEmoji[] = catalogue.emojis.map(emoji => ({
  ...emoji,
  asset: `assets/emojis/forge/${emoji.name}.${emoji.animated ? 'gif' : 'png'}`,
}));

const LEGACY_ALARM: DiscordEmoji = {
  id: '1308239734618984508', name: 'alarm', animated: true, label: 'Alarm',
  asset: 'assets/emojis/alarm_icon.gif',
};

// Match 11eForge's ApplicationEmojiService alias, while retaining the real name in the picker.
const ALIASES: Record<string, string> = { x: 'rx' };

export function findDiscordEmoji(name: string, id?: string): DiscordEmoji | undefined {
  if (id) return FORGE_EMOJIS.find(emoji => emoji.id === id) ?? (id === LEGACY_ALARM.id ? LEGACY_ALARM : undefined);
  const key = name.toLowerCase();
  return FORGE_EMOJIS.find(emoji => emoji.name.toLowerCase() === (ALIASES[key] ?? key));
}

export function discordEmojiAssetUrl(emoji: DiscordEmoji): string {
  return `${getBaseUrl()}${emoji.asset}`;
}

const UNICODE_EMOJIS: Record<string, string> = {
  grey_exclamation: '❕', warning: '⚠️', checkmark: '✅', x: '❌',
  information_source: 'ℹ️', question: '❓', heavy_check_mark: '✔️',
  white_check_mark: '✅', negative_squared_cross_mark: '❎', exclamation: '❗', bulb: '💡',
};

/** Keep custom tokens and Forge shortcodes intact through import/export. */
export function normalizeDiscordEmojiNames(raw: string): string {
  return raw.replace(/<a?:[A-Za-z0-9_]{2,32}:\d+>|:([A-Za-z0-9_]{1,32}):/g, (match, name: string | undefined) => {
    if (!name || findDiscordEmoji(name)) return match;
    return UNICODE_EMOJIS[name.toLowerCase()] ?? match;
  });
}
