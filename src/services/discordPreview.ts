import { discordEmojiAssetUrl, findDiscordEmoji, normalizeDiscordEmojiNames } from './discordEmojis';

/** The same A–Z points used by the MPF Todolist, reset within each section. */
export function regionalIndicator(index: number): string {
  if (index < 0 || index > 25) return '•';
  return String.fromCodePoint(0x1F1E6 + index);
}

/** Render the limited Discord formatting used by our previews, escaping HTML first. */
export function renderDiscordPreviewHtml(raw: string): string {
  let text = normalizeDiscordEmojiNames(raw);
  text = text.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!));
  text = text.replace(/\*\*\*(.+?)\*\*\*/gs, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>')
    .replace(/__(.+?)__/gs, '<u>$1</u>')
    .replace(/\*([^*]+?)\*/gs, '<em>$1</em>');
  return text.replace(/&lt;(?:a?):([A-Za-z0-9_]{2,32}):(\d+)&gt;|:([A-Za-z0-9_]{1,32}):/g,
    (match, tokenName: string | undefined, id: string | undefined, shortcode: string | undefined) => {
      const emoji = findDiscordEmoji(tokenName ?? shortcode!, id);
      if (!emoji) return match;
      const alt = id ? `&lt;${emoji.animated ? 'a' : ''}:${tokenName}:${id}&gt;` : `:${shortcode}:`;
      return `<img src="${discordEmojiAssetUrl(emoji)}" alt="${alt}" title=":${emoji.name}:" class="discord-emoji" />`;
    });
}
