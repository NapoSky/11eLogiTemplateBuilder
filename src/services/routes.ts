import type { ViewMode } from '../types';

const paths: Record<ViewMode, string> = {
  template: 'template', todolist: 'production', stockpile: 'stockpiles',
  facilities: 'facilities', tech: 'tech', learning: 'learning',
};

export function route(mode: ViewMode, guide?: string) {
  return '#/' + paths[mode] + (mode === 'learning' && guide ? '/' + guide : '');
}

export function readRoute(hash: string) {
  const [, path, guide] = hash.split('/');
  const mode = (Object.keys(paths) as ViewMode[]).find(key => paths[key] === path);
  return { mode, guide: mode === 'learning' ? guide : undefined };
}
