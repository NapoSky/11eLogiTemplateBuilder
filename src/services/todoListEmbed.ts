import { TODO_CATEGORY_LABELS, type TodoProductionEntry } from '../types';
import { normalizeGameName } from './gameData';

export interface TodoInputLine { text: string; textOnly?: boolean; }
interface Boundary { start: number; end: number; kind: 'category' | 'item'; text: string; }
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const H = '[ \\t\\u00a0]*';
const MARKER = String.raw`(?:\[([\u{1F1E6}-\u{1F1FF}])\]\(https?:\/\/[^\s)]+\)|([\u{1F1E6}-\u{1F1FF}])|:regional_indicator_([a-z]):)[ \t]*[・·-][ \t]*`;

/** Recover Discord embed structure while leaving the .txt parser and free text intact. */
export function readEmbedTodoList(raw: string, entries: TodoProductionEntry[]): { lines: TodoInputLine[]; warnings: string[] } | null {
  const protectedRanges = [...raw.matchAll(/```[\s\S]*?(?:```|$)|`[^`\r\n]*`/g)]
    .map(match => [match.index!, match.index! + match[0].length]);
  const inCode = (index: number) => protectedRanges.some(([start, end]) => index >= start && index < end);
  const markers: Boundary[] = [...raw.matchAll(new RegExp(MARKER, 'giu'))].filter(match => !inCode(match.index!)).map(match => ({
    start: match.index!, end: match.index! + match[0].length, kind: 'item',
    text: match[1] ?? match[2] ?? String.fromCodePoint(0x1f1e6 + match[3].toLowerCase().charCodeAt(0) - 97),
  }));
  if (!markers.length) return null;
  // Ordinary exports retain their existing parsing, including notes without task prefixes.
  const canonicalTitle = /^\s*__\*\*[^\r\n]+?\*\*__/.test(raw);
  const hasLinkedMarkers = markers.some(marker => raw[marker.start] === '[' || raw[marker.start] === ':');
  if (canonicalTitle && !hasLinkedMarkers) return null;

  const title = raw.match(/^\s*(?:__\*\*(.+?)\*\*__|\*\*(.+?)\*\*|__(.+?)__|((?:TODOLIST)(?:[ \t]+\d{2}\/\d{2})?))(?=\s|$)/i);
  const titleEnd = title?.[0].length ?? 0;
  const labels = Object.values(TODO_CATEGORY_LABELS).sort((a, b) => b.length - a.length);
  const categories: Boundary[] = [];
  const categoryPattern = new RegExp(`(?<![\\p{L}\\p{N}_])(?:__\\*\\*|\\*\\*__|__|\\*\\*)?(${labels.map(escapeRegex).join('|')})(?:\\*\\*__|__\\*\\*|__|\\*\\*)?(?![\\p{L}\\p{N}_])`, 'giu');
  const links = [...raw.matchAll(/\[[^\]\r\n]*\]\([^\r\n)]*\)/g)].map(match => [match.index!, match.index! + match[0].length]);
  for (const match of raw.matchAll(categoryPattern)) {
    const start = match.index!, end = start + match[0].length;
    if (start < titleEnd || inCode(start) || links.some(([left, right]) => start >= left && start < right)) continue;
    const before = raw.slice(titleEnd, start);
    const after = raw.slice(end);
    const lineStart = !before.trim() || /(?:^|\n)[ \t]*$/.test(before);
    const standalone = lineStart && /^[ \t]*(?:\r?\n|$)/.test(after);
    const formatted = /^[_*]/.test(match[0]);
    const separated = /[ \t\u00a0]{2}$/.test(before);
    const beforeTask = new RegExp(`^\\s*${MARKER}`, 'iu').test(after);
    if (!before.trim() || standalone || (lineStart && formatted) || separated || beforeTask) {
      categories.push({ start, end, kind: 'category', text: `__${match[1]}__` });
    }
  }
  if (!hasLinkedMarkers && categories.every(category => /^[_*]/.test(raw.slice(category.start, category.end)))) return null;
  if (!categories.some(category => markers.some(marker => marker.start > category.end))) return null;

  const names = [...new Set(entries.flatMap(entry => [entry.itemName, ...(entry.aliases ?? [])]))]
    .sort((a, b) => b.length - a.length)
    .map(name => escapeRegex(normalizeGameName(name)).replaceAll(' ', '[ \\t\\u00a0]+').replaceAll("'", "['‘’]").replaceAll('"', '["“”]').replaceAll('/', '[/⧸]'));
  const cost = `${H}[–—-]${H}\\d+(?:[.,]\\d+)?${H}(?:HEmats|Emats|Rmats|Bmats)\\b`;
  const order = `${H}\\(x\\d+\\)`;
  const core = `(?:${names.join('|') || '(?!)'})(?=$|[\\s–—(\\[-])(?:${H}\\[(?:Factory|MPF):${H}\\d+${H}crates/order\\])?(?:${cost})*(?:${order})?`;
  const taskPattern = new RegExp(`^(?:~~${core}~~(?:${order})?|${core})(?=$|\\s)`, 'iu');
  const boundaries = [...categories, ...markers].sort((a, b) => a.start - b.start);
  const lines: TodoInputLine[] = [];
  const warnings: string[] = [];
  const appendText = (text: string) => {
    const content = text.trim();
    if (content) lines.push(...content.split(/\r?\n/).map(text => ({ text, textOnly: true })));
  };
  if (title) lines.push({ text: `__**${title[1] ?? title[2] ?? title[3] ?? title[4]}**__` });
  let cursor = titleEnd;
  let categorySeen = false;
  for (let index = 0; index < boundaries.length; index++) {
    const boundary = boundaries[index];
    if (boundary.start < cursor) continue;
    appendText(raw.slice(cursor, boundary.start));
    cursor = boundary.end;
    if (boundary.kind === 'category') {
      lines.push({ text: boundary.text });
      categorySeen = true;
      continue;
    }
    if (!categorySeen) { appendText(raw.slice(boundary.start, boundary.end)); continue; }
    const body = raw.slice(cursor, boundaries[index + 1]?.start ?? raw.length);
    const task = body.match(taskPattern);
    if (!task) {
      const content = raw.slice(boundary.start, boundaries[index + 1]?.start ?? raw.length).trim();
      warnings.push(`Unrecognized task kept as text: "${content}"`);
      appendText(content);
      cursor += body.length;
      continue;
    }
    lines.push({ text: `${boundary.text}・${task[0].replaceAll('~~', '')}` });
    cursor += task[0].length;
  }
  appendText(raw.slice(cursor));
  return { lines, warnings };
}
