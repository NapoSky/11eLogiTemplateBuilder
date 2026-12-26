import { LearningView } from '../components/LearningView';

const root = document.createElement('main');
const click = (selector: string) => root.querySelector<HTMLElement>(selector)!.click();

beforeEach(() => {
  localStorage.clear();
  new LearningView().mount(root);
});

test('each guide is local and all cross-references resolve', () => {
  expect(root.querySelector('h1')!.textContent).toBe('Logistics training');
  click('button[lang="fr"]');
  const ids = [...root.querySelectorAll<HTMLElement>('[data-guide]')].map(el => el.dataset.guide);
  expect(ids).toHaveLength(12);
  for (const id of ids) {
    click(`[data-guide="${id}"]`);
    const article = root.querySelector('article')!;
    expect(article.textContent!.length).toBeGreaterThan(500);
    expect(article.innerHTML).not.toContain('wiki.11e-foxhole.com');
    expect(article.querySelector('script,iframe,[src]:not(img),style')).toBeNull();
    for (const link of article.querySelectorAll('a')) {
      const href = link.getAttribute('href')!;
      if (href.startsWith('#')) expect(ids).toContain(href.split('/').pop());
      else expect(href).toMatch(/^https:\/\/(foxhole\.wiki\.gg|github\.com)\//);
    }
    click('[data-guide=""]');
  }
});

test('search ignores accents and completion survives remount', () => {
  click('button[lang="fr"]');
  const input = root.querySelector('input')!;
  input.value = 'recolte';
  input.dispatchEvent(new Event('input'));
  click('[data-guide="farm"]');
  click('.learn-done');
  new LearningView().mount(root);
  expect(root.querySelector('[data-guide="farm"]')!.textContent).toContain('Terminé');
  click('[data-guide="guerre"]');
  click('a[href="#/learning/start"]');
  expect(root.querySelector('h1')!.textContent).toBe('Start de War');
});

test('language switch keeps the route and loadout', () => {
  click('[data-guide="primo"]');
  expect(location.hash).toBe('#/learning/primo');
  expect(root.querySelectorAll('.learn-load li')).toHaveLength(15);
  expect(root.querySelector('.learning')!.lang).toBe('en');
  click('button[lang="fr"]');
  expect(root.querySelector('h1')!.textContent).toBe('Primo-logi');
  expect(root.innerHTML).not.toMatch(/foxhole\.wiki\.gg\/fr\//i);
  click('button[lang="en"]');
  expect(root.querySelector('h1')!.textContent).toBe('First delivery');
});

test('both languages show full guides with matching sections and local illustrations', () => {
  for (const card of root.querySelectorAll<HTMLAnchorElement>('.learn-grid a')) {
    const id = card.dataset.guide!;
    new LearningView().mount(root, id);
    click('button[lang="en"]');
    expect(root.querySelectorAll('.learn-steps img')).toHaveLength(3);
    const structure = () => {
      const article = root.querySelector('article')!;
      expect(article.textContent!.length).toBeGreaterThan(500);
      expect(root.querySelector('details, [data-full]')).toBeNull();
      expect(article.querySelector('figure img')).not.toBeNull();
      for (const img of article.querySelectorAll('img')) expect(img.getAttribute('src')).toMatch(/^\/assets\/icons\//);
      return ['h2', 'h3', 'li', 'td', 'th', 'table', 'a'].map(tag => article.querySelectorAll(tag).length);
    };
    const en = structure();
    click('button[lang="fr"]');
    expect(structure()).toEqual(en);
    for (const link of root.querySelectorAll<HTMLAnchorElement>('a')) {
      if (link.hostname === 'foxhole.wiki.gg') expect(link.pathname).toMatch(/^\/(wiki\/|$)/);
    }
  }
});
