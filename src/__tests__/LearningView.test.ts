import { LearningView } from '../components/LearningView';

const root = document.createElement('main');
const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();

beforeEach(() => {
  localStorage.clear();
  new LearningView().mount(root);
});

test('each guide is local and all cross-references resolve', () => {
  const ids = [...root.querySelectorAll<HTMLElement>('[data-guide]')].map(el => el.dataset.guide);
  expect(ids).toHaveLength(12);
  for (const id of ids) {
    click(`[data-guide="${id}"]`);
    const article = root.querySelector('article')!;
    expect(article.textContent!.length).toBeGreaterThan(500);
    expect(article.innerHTML).not.toContain('wiki.11e-foxhole.com');
    expect(article.querySelector('script,iframe,[src],style')).toBeNull();
    for (const link of article.querySelectorAll('a')) {
      const href = link.getAttribute('href')!;
      if (href.startsWith('#')) expect(ids).toContain(href.slice(1));
      else expect(href).toMatch(/^https:\/\/(foxhole\.wiki\.gg|github\.com)\//);
    }
    click('[data-guide=""]');
  }
});

test('search ignores accents and completion survives remount', () => {
  const input = root.querySelector('input')!;
  input.value = 'recolte';
  input.dispatchEvent(new Event('input'));
  click('[data-guide="farm"]');
  click('.learn-done');
  new LearningView().mount(root);
  expect(root.querySelector('[data-guide="farm"]')!.textContent).toContain('Terminé');
  click('[data-guide="guerre"]');
  click('a[href="#start"]');
  expect(root.querySelector('h1')!.textContent).toBe('Start de War');
});
