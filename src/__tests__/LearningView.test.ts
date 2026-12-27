import { chapters } from '../components/LogiCampaign';
import { path } from '../components/FieldPractice';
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
  expect(ids).toHaveLength(13);
  for (const id of ids) {
    click(`[data-guide="${id}"]`);
    const article = root.querySelector('article')!;
    expect(article.textContent!.length).toBeGreaterThan(500);
    expect(article.innerHTML).not.toContain('wiki.11e-foxhole.com');
    expect(article.querySelector('script,iframe,[src]:not(img),style')).toBeNull();
    for (const link of article.querySelectorAll('a')) {
      const href = link.getAttribute('href')!;
      if (href.startsWith('#')) expect([...ids, 'template', 'production', 'stockpiles', 'facilities', 'tech']).toContain(href.split('/').pop());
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
  const loads = [...root.querySelectorAll('.learn-cargo')];
  expect(loads).toHaveLength(4);
  for (const load of loads) {
    const counts = [...load.querySelectorAll('b')].map(node => Number(node.textContent!.slice(1)));
    expect(counts.reduce((sum, n) => sum + n, 0)).toBe(15);
  }
  expect(root.querySelector('.learning')!.lang).toBe('en');
  click('button[lang="fr"]');
  expect(root.querySelector('h1')!.textContent).toBe('Primo-logi');
  expect(root.innerHTML).not.toMatch(/foxhole\.wiki\.gg\/fr\//i);
  click('button[lang="en"]');
  expect(root.querySelector('h1')!.textContent).toBe('Supplying a new spawn');
});

test('both languages show full guides with matching sections and local illustrations', () => {
  for (const card of root.querySelectorAll<HTMLAnchorElement>('.learn-grid a')) {
    const id = card.dataset.guide!;
    new LearningView().mount(root, id);
    click('button[lang="en"]');
    expect(root.querySelector('.guide-mission,.practice-jump,.run-options,.field-practice')).toBeNull();
    const structure = () => {
      const article = root.querySelector('article')!;
      expect(article.textContent!.length).toBeGreaterThan(500);
      expect(root.querySelector('details, [data-full]')).toBeNull();
      expect(article.querySelector('figure img')).not.toBeNull();
      const scene = article.querySelector('.learn-scene img, .field-plate img[src$="/production.webp"]');
      if (['production', 'transport', 'start', 'facilities'].includes(id)) {
        expect(scene?.getAttribute('src')).toBe(`/assets/learning/${id}.webp`);
        expect(scene?.getAttribute('alt')).toBeTruthy();
      }
      for (const img of article.querySelectorAll('img:not(.learn-scene img, .reserve-limits img, .field-plate img)')) expect(img.getAttribute('src')).toMatch(/^\/assets\/icons\//);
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

test('war start shows a single refinery sequence and leads to the first delivery', () => {
  click('[data-guide="start"]');
  expect([...root.querySelectorAll('.learn-load li')].map(node => node.textContent)).toEqual([
    '1 · Emats', '2 · Bmats', '3 · Bmats', '4 · Emats', '5 · Bmats', '6 · Diesel',
  ]);
  click('article a[href="#/learning/primo"]');
  expect(root.querySelectorAll('.learn-cargo')).toHaveLength(4);
});

test('first run gives localized feedback, keeps choices and links to the full guide', () => {
  click('.run-cover a');
  expect(location.hash).toBe('#/learning/first-run');
  click('.run-options button');
  expect(root.textContent).toContain('124 rifles');
  click('.run-options button:nth-child(2)');
  click('section:nth-of-type(2) .run-options button');
  click('button[lang="fr"]');
  expect(root.textContent).toContain('Chaque réapparition');
  expect(root.textContent).toContain('Prends le détour');
  expect(root.querySelectorAll('.run-options [aria-pressed=true]')).toHaveLength(2);
  click('footer a');
  expect(location.hash).toBe('#/learning/bases');
});

test('resource links open Builder tabs and keep the reserve guide in Learning', () => {
  click('[data-guide="outils"]');
  expect([...root.querySelectorAll('.builder-tool')].map(a => a.getAttribute('href')))
    .toEqual(['#/template','#/stockpiles','#/production','#/facilities','#/tech']);
  click('a[href="#/learning/regles"]');
  expect(location.hash).toBe('#/learning/regles');
});

function playMission(id: string) {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path.slice(0,path.indexOf(id as typeof path[number]))]));
  new LearningView().mount(root,'mission-'+id);
}

test('field missions allow retries and keep the choice across translations', () => {
  for (const id of ['farm','production','stocks','transport','start','regles']) {
    playMission(id);
    expect(root.querySelector('.run-hint')).toBeTruthy();
    const results = [...root.querySelectorAll<HTMLButtonElement>('.run-options button')].map(button => {
      button.click();
      return root.querySelector<HTMLElement>('.guide-mission')!.dataset.result;
    });
    expect(results.filter(result => result === 'correct')).toHaveLength(1);
    expect(results).toContain('retry');
    click('button[lang="fr"]');
    expect(root.querySelector('.run-hint')!.textContent).toContain('Clique');
    expect(root.querySelector('.run-options button:last-child')!.getAttribute('aria-pressed')).toBe('true');
  }
});

test('shell workshop hints describe the wrong choice before revealing the correct upgrade on success', () => {
  playMission('ammo');
  for (const [lang, hint] of [['en','produces rockets'],['fr','produit des roquettes']]) {
    click(`button[lang="${lang}"]`);
    click('.run-options button:first-child');
    const report = root.querySelector('.guide-mission > p[role=status]')!;
    expect(report.textContent).toContain(hint);
    expect(report.textContent).not.toContain('Large Shell Factory');
    click('.run-options button:nth-child(3)');
    expect(report.textContent).toContain('Large Shell Factory');
  }
});


test('the convoy needs both a sound decision and a valid manifest', () => {
  playMission('primo');
  const inputs = root.querySelectorAll<HTMLInputElement>('.practice-bank input');
  const load = (counts: number[]) => counts.forEach((value,i) => {
    inputs[i].value = String(value);
    inputs[i].dispatchEvent(new Event('input'));
  });
  load([11,1,2,2]);
  click('.check-plan');
  expect(root.textContent).toContain('overloaded');
  load([10,1,2,2]);
  click('.check-plan');
  expect(root.querySelector('.practice-finish a')).toBeNull();
  click('.run-options button:nth-child(2)');
  expect(root.querySelector('.practice-finish a')!.getAttribute('href')).toBe('#/learning/mission-regles');
  new LearningView().mount(root);
  expect(root.querySelector('.run-cover a')!.getAttribute('href')).toBe('#/learning/mission-regles');
});

test('the refinery queue accepts repeated loads and supports undo', () => {
  playMission('start');
  const add = (name: string) => [...root.querySelectorAll<HTMLButtonElement>('.practice-bank button')].find(b => b.textContent === name)!.click();
  add('Diesel');
  click('.undo-plan');
  ['Emats','Bmats','Bmats','Emats','Bmats','Diesel'].forEach(add);
  click('.check-plan');
  expect(root.querySelector('.field-practice')!.getAttribute('data-result')).toBe('correct');
});

test('campaign unlocks after delivery, resumes across languages and leaves the library open', () => {
  expect(root.querySelector('.campaign-track')!.children).toHaveLength(19);
  expect(root.querySelectorAll('.campaign-track a')).toHaveLength(1);
  click('.run-cover a');
  click('.deliver');
  expect(root.querySelector('.practice-finish a')).toBeNull();
  click('.run-options button:nth-child(2)');
  click('section:nth-of-type(2) .run-options button');
  click('.deliver');
  new LearningView().mount(root);
  click('button[lang="fr"]');
  expect(root.textContent).toContain('Jean Pigeokune');
  expect(root.querySelectorAll('.learn-grid a')).toHaveLength(13);
  click('.run-cover a');
  expect(location.hash).toBe('#/learning/mission-bases');
  expect(root.querySelector('.campaign-story')!.textContent).toContain('Le rayon vide');
  click('.field-help');
  expect(location.hash).toBe('#/learning/bases');
});

test('mission two supports keyboard placement, removal and undo', () => {
  playMission('bases');
  click('.practice-bank button');
  expect(root.querySelector('[data-slot="0"]')!.textContent).toContain('Refine');
  click('[data-slot="0"]');
  expect(root.querySelector('[data-slot="0"]')!.textContent).toContain('Drop here');
  click('.undo-plan');
  expect(root.querySelector('[data-slot="0"]')!.textContent).toContain('Refine');
});

test('each campaign stage has its own local artwork', () => {
  const covers = new Set<string>();
  const stages = chapters;
  localStorage.setItem('learning.campaign.v1', JSON.stringify(stages));
  for (const stage of stages) {
    new LearningView().mount(root,stage === 'first-run' ? stage : 'mission-'+stage);
    const art = root.querySelector<HTMLElement>('.campaign-story')!.style.getPropertyValue('--art');
    expect(art).toContain('/assets/learning/');
    covers.add(art);
  }
  expect(covers.size).toBe(stages.length);
});

test('garage order gives live guidance and rechecks edits before unlocking the next mission', () => {
  playMission('farm');
  click('.run-options button:nth-child(2)');
  click('.add-lot');
  expect(root.querySelector('.refinery-report')!.textContent).toContain('200 components');
  click('button[lang="fr"]');
  click('.add-lot');
  expect(root.querySelector('.refinery-report')!.textContent).toContain('20 / 30 Rmats');
  expect(root.textContent).toContain('Vérifie ce que donne un lot.');
  click('.add-lot');
  click('.check-plan');
  expect(root.querySelector('.practice-finish a')).toBeTruthy();
  click('.add-lot');
  expect(root.querySelector('.refinery-report .mission-error')!.textContent).toContain('Réduis le nombre de lots.');
  expect(root.querySelector('.refinery-report .mission-error')!.textContent).not.toContain('10 Rmats');
  expect(root.querySelector('.practice-finish a')).toBeNull();
  click('.remove-lot');
  expect(root.textContent).toContain('600 composants');
});

test('repair order accounts for stock and shows the live salvage conversion', () => {
  playMission('production');
  click('.run-options button:nth-child(3)');
  click('.dispatch-board [data-index="0"]');
  expect(root.querySelector('.dispatch-report')!.textContent).toContain('380 / 300');
  const slider = root.querySelector<HTMLInputElement>('.production-dial input')!;
  slider.value = '440';
  slider.dispatchEvent(new Event('input'));
  expect(root.querySelector('.dispatch-report')!.textContent).toContain('80 + 220 = 300');
  click('.check-plan');
  expect(root.querySelector('.practice-finish a')).toBeTruthy();
  click('.dispatch-board [data-index="0"]');
  expect(root.querySelector('.practice-finish a')).toBeNull();
});

test('public crates cannot be assigned to a squad reserve', () => {
  playMission('stocks');
  click('[data-index="0"][data-place="1"]');
  click('[data-index="1"][data-place="1"]');
  expect(root.querySelector<HTMLButtonElement>('.check-plan')!.disabled).toBe(true);
  click('[data-index="0"][data-place="0"]');
  expect(root.querySelector<HTMLButtonElement>('.check-plan')!.disabled).toBe(false);
});

test('two full trucks must protect respawns and counter armour, in either order', () => {
  playMission('macro');
  const send = (driver: number, destination: number) => {
    click(`[data-drag="${driver}"]`);
    click(`[data-slot="${destination}"]`);
  };
  send(0,0);
  expect(root.querySelector<HTMLButtonElement>('.check-plan')!.disabled).toBe(true);
  send(1,1);
  click('.run-options button:nth-child(2)');
  click('.check-plan');
  expect(root.querySelector<HTMLElement>('.field-practice')!.dataset.result).toBe('retry');
  expect(root.textContent).toContain('nothing to stop');
  send(1,2);
  click('.check-plan');
  expect(root.querySelector('.practice-finish a')).toBeTruthy();
  send(0,2);
  expect(root.querySelector('.practice-finish a')).toBeNull();
  click('button[lang="fr"]');
  expect(root.querySelector('[data-drag="0"]')!.textContent).toContain('Charlie');
  click('.check-plan');
  expect(root.querySelector('.practice-finish a')).toBeTruthy();
  click('.run-options button:first-child');
  expect(root.querySelector('.practice-finish a')).toBeNull();
  send(1,1);
  click('.check-plan');
  expect(root.textContent).toContain('Six réapparitions');
});

test('incorrect selections and live errors clear when corrected', () => {
  playMission('stocks');
  click('[data-index="0"][data-place="1"]');
  expect(root.querySelector('.dispatch-report .mission-error')).toBeTruthy();
  expect(root.querySelector('[aria-invalid=true]')?.textContent).toContain('Squad reserve');
  click('[data-index="0"][data-place="0"]');
  expect(root.querySelector('.mission-error, [aria-invalid=true]')).toBeNull();
  playMission('farm');
  for (let n=0;n<4;n++) click('.add-lot');
  expect(root.querySelector('.refinery-report .mission-error')).toBeTruthy();
  click('.remove-lot');
  expect(root.querySelector('.mission-error')).toBeNull();
});

test('guide procedures keep steps together and separate stockpile roles and limits', () => {
  for (const lang of ['fr','en']) {
    let count = 0;
    for (const id of ['facilities','msup','transport','production','macro','stocks']) {
      new LearningView().mount(root,id);
      click('button[lang="'+lang+'"]');
      const lists = root.querySelectorAll('ol.guide-procedure');
      count += lists.length;
      for (const list of lists) expect(list.children.length).toBeGreaterThanOrEqual(3);
    }
    expect(count).toBe(17);
    expect(root.querySelectorAll('.reserve-layout li')).toHaveLength(3);
    expect([...root.querySelectorAll('.reserve-limits dd')].map(e => e.textContent)).toEqual(['3','5']);
    expect(root.querySelector('.reserve-limits img')?.getAttribute('src')).toBe('/assets/learning/stocks.webp');
  }
});

test('the first supply run separates refinery inputs from factory orders in both languages', () => {
  for (const [lang, refine, make] of [['fr','raffinerie','usine'], ['en','Refinery','Factory']]) {
    playMission('bases');
    click('button[lang="'+lang+'"]');
    expect(root.querySelector('.practice-bank [data-drag="1"]')!.textContent).toContain(refine);
    expect(root.querySelector('.practice-bank [data-drag="2"]')!.textContent).toContain(make);
    new LearningView().mount(root,'production');
    const steps = root.querySelectorAll('.guide-procedure:first-of-type li');
    expect(steps[1].textContent!.toLowerCase()).toContain(refine.toLowerCase());
    expect(steps[2].textContent).toContain('Soldier Supplies');
    expect(root.textContent).not.toMatch(/shirts \(Uniforms\)|Uniformes \(Shirts\)/i);
  }
});

test('bunker delivery requires a full mixed load and accepts different repair priorities', () => {
  playMission('transport');
  click('.run-options button:nth-child(2)');
  const inputs = root.querySelectorAll<HTMLInputElement>('.practice-bank input');
  const validate = (load: number[]) => {
    load.forEach((value,i) => {
      inputs[i].value = String(value);
      inputs[i].dispatchEvent(new Event('input'));
    });
    click('.check-plan');
    return root.querySelector('.practice-finish a') !== null;
  };
  expect(validate([5,4,2,1])).toBe(false);
  expect(root.textContent).toContain('Empty slots: 3');
  expect(validate([7,4,2,1])).toBe(false);
  expect(validate([8,5,2,1])).toBe(false);
  expect(validate([9,4,2,0])).toBe(false);
  expect(validate([5.5,6.5,2,1])).toBe(false);
  for (let i=0;i<=3;i++) expect(validate([5+i,7-i,2,1])).toBe(true);
});

test('the epilogue unlocks only after the full campaign and persists in French', () => {
  const stages = chapters;
  localStorage.setItem('learning.campaign.v1', JSON.stringify(stages.slice(0,-1)));
  new LearningView().mount(root);
  expect(root.querySelector('.promoted')).toBeNull();
  new LearningView().mount(root, 'epilogue');
  expect(root.querySelector('.campaign-epilogue')).toBeNull();
  localStorage.setItem('learning.campaign.v1', JSON.stringify(stages));
  new LearningView().mount(root);
  expect(root.querySelector('.promoted h2')?.textContent).toBe('Justin Case');
  expect(root.querySelector('.promoted small')?.textContent).toContain('Squad Lead');
  click('button[lang="fr"]');
  expect(root.querySelector('.promoted h2')?.textContent).toBe('Jean Pigeokune');
  expect(root.querySelector('.promoted a[download]')?.getAttribute('href')).toBe('/assets/learning/squad-lead.webp');
  expect(root.querySelectorAll('.campaign-track a')).toHaveLength(stages.length);
  click('.promoted a[href="#/learning/epilogue"]');
  expect(root.querySelector('.campaign-epilogue h1')?.textContent).toBe('Une squad à toi');
  expect(root.querySelector('.epilogue-notebook li')?.textContent).toContain('Vérifier le stock');
  click('button[lang="en"]');
  expect(root.querySelector('.campaign-epilogue h1')?.textContent).toBe('A squad of your own');
});

test('existing graduates reconcile the import, forecast usage and handle the op lead handoff', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-reroute');
  expect(root.querySelector('.logi-op')).toBeNull();
  click('a[href="#/learning/mission-backline"]');
  const pick = (i:number,k:number) => click(`[data-row="${i}"][data-pick="${k}"]`);
  const add = (i:number,n:number) => {
    for (let j=0;j<n;j++) click(`[data-row="${i}"][data-step="1"]`);
  };
  const submit = () => click('.op-submit');
  click('.run-options button:nth-child(2)'); pick(9,1); pick(4,2); pick(5,1); pick(6,3); pick(10,2);
  add(0,3); add(1,4); submit();
  expect(root.querySelector('.mission-error')!.textContent).toContain('pickup');
  add(0,2); add(3,1); submit();
  expect(root.querySelector('.mission-error')!.textContent).toContain('last batch');
  click('[data-buffer="0"]'); submit();
  expect(root.querySelector('.mission-error')!.textContent).toContain('ammo');
  expect(root.querySelector('.practice-finish')).toBeNull();
  click('[data-buffer="3"]'); submit();
  click('.practice-finish a');
  click('.run-options button:first-child');
  add(0,7); add(1,5); add(2,2); add(3,1); submit();
  expect(root.querySelector('.mission-error')!.textContent).toContain('ridge');
  click('[data-row="0"][data-step="-1"]');
  submit();
  expect(root.querySelector('.mission-error')!.textContent).toContain('15');
  add(3,1); submit();
  click('.practice-finish a');
  click('.run-options button:first-child');
  expect(root.querySelector('.guide-mission > [role=status]')!.textContent).toContain('escort');
  click('.run-options button:nth-child(2)');
  click('button[lang="fr"]');
  pick(1,1); submit();
  expect(root.querySelector('a[href="#/learning/epilogue"]')).toBeNull();
  pick(2,3); submit();
  expect(JSON.parse(localStorage.getItem('learning.campaign.v1')!)).toEqual(chapters);
  click('.practice-finish a[href="#/learning/epilogue"]');
  expect(location.hash).toBe('#/learning/epilogue');
  expect(root.querySelector('.campaign-epilogue h1')?.textContent).toBe('Une squad à toi');
});

test('backline accepts an ammo buffer but rejects double booking reserved 40 mm', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-backline');
  click('.run-options button:nth-child(2)');
  for (const [i,k] of [[9,1],[4,2],[5,1],[6,3],[10,1]]) {
    click(`[data-row="${i}"][data-pick="${k}"]`);
  }
  [5,4,0,1].forEach((amount,i) => {
    for (let j=0;j<amount;j++) click(`[data-row="${i}"][data-step="1"]`);
  });
  click('[data-buffer="3"]');
  click('.op-submit');
  expect(root.querySelector('.mission-error')!.textContent).toContain('owner');
  click('[data-row="10"][data-pick="2"]');
  click('.op-submit');
  expect(root.querySelector('.practice-finish')!.textContent).toContain('120 shirt crates and 100 ammo');
});

test.each(['backline','orders','reroute'])('%s uses the campaign decision and exercise layout', id => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(chapters.slice(0,-1)));
  new LearningView().mount(root,'mission-'+id);
  expect(root.querySelectorAll('.campaign-reader .guide-mission > .step-tag')).toHaveLength(2);
  expect(root.querySelector('.field-practice .practice-controls .check-plan')).toBeTruthy();
  click('.run-options button:first-child');
  click('.field-help');
  expect(root.querySelector('.guide-mission')).toBeNull();
  click('.field-help');
  expect(location.hash).toBe('#/learning/mission-'+id);
  click('button[lang="fr"]');
  expect(root.querySelector('.run-options button:first-child')?.getAttribute('aria-pressed')).toBe('true');
});

test('operation questions give independent immediate feedback and reset it', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-backline');
  const techFeedback = () => root.querySelector('[data-question="9"] + [role=status]')?.textContent;
  click('[data-row="9"][data-pick="3"]');
  expect(techFeedback()).toContain('shortage report');
  click('[data-row="9"][data-pick="2"]');
  expect(techFeedback()).toContain('mill still needs its 7.62 mm');
  click('[data-row="4"][data-pick="2"]');
  expect(root.querySelector('.op-question[data-result="correct"] [role=status]')?.textContent).toContain('Sam');
  click('button[lang="fr"]');
  expect(techFeedback()).toContain('Le moulin a toujours besoin de 7,62 mm');
  click('[data-row="9"][data-pick="3"]');
  expect(techFeedback()).toContain('relevé de pénurie');
  expect(techFeedback()).not.toContain('mets des matériaux de côté');
  click('[data-row="9"][data-pick="1"]');
  expect(root.querySelectorAll('.op-question[data-result="correct"]')).toHaveLength(2);
  click('.op-reset');
  expect(root.querySelector('.op-question[data-result]')).toBeNull();
});

test('production can be checked locally, edited and rechecked without clearing the mission', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-backline');
  click('.run-options button:nth-child(2)');
  click('.op-check');
  expect(root.querySelector('.op-verdict[data-result=retry]')?.textContent).not.toMatch(/\d+ crates/);
  [5,4,0,1].forEach((n,i) => {
    for (let j=0;j<n;j++) click(`[data-row="${i}"][data-step="1"]`);
  });
  click('[data-buffer="3"]');
  click('.op-check');
  expect(root.querySelector('.op-verdict[data-result=correct]')).toBeTruthy();
  click('[data-row="3"][data-step="1"]');
  expect(root.querySelector('.op-verdict')!.textContent).toBe('');
  click('.op-check');
  expect(root.querySelector('.op-verdict[data-result=retry]')).toBeTruthy();
  click('[data-row="3"][data-step="-1"]');
  click('.op-submit');
  expect(root.querySelector('[data-question="4"] + [role=status]')?.textContent).toContain('Choose');
  expect(root.querySelector('.practice-finish')).toBeNull();
});

test('switching the extra batch moves ten crates without increasing factory work', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-backline');
  const amounts = () => Array.from(root.querySelectorAll('.projected'), el => el.textContent);
  expect(amounts()).toEqual(['70','160','60','90']);
  [5,4,0,1].forEach((n,i) => {
    for (let j=0;j<n;j++) click(`[data-row="${i}"][data-step="1"]`);
  });
  expect(amounts()).toEqual(['120','200','60','100']);
  click('[data-buffer="0"]');
  expect(root.querySelector('.op-buffer')!.getAttribute('data-result')).toBe('retry');
  click('[data-buffer="3"]');
  expect(amounts()).toEqual(['120','200','60','100']);
  expect(root.querySelector('.op-buffer')!.getAttribute('data-result')).toBe('correct');
  expect(root.querySelector('.op-count')!.textContent).toContain('70 / 70');
});

test('backline briefing introduces both leads and assignment mistakes refer back to their roles', () => {
  localStorage.setItem('learning.campaign.v1', JSON.stringify(['first-run', ...path]));
  new LearningView().mount(root,'mission-backline');
  for (const lang of ['en','fr']) {
    click(`button[lang="${lang}"]`);
    expect(root.querySelector('.campaign-story')!.textContent).toMatch(/Sam.*Bmats.*Mia.*(salvage|ferraille)/);
    for (const [row,wrong,right] of [[4,1,2],[5,2,1]]) {
      const report = root.querySelector(`[data-question="${row}"] + p`)!;
      click(`[data-row="${row}"][data-pick="${wrong}"]`);
      expect(report.textContent).toContain(lang === 'fr' ? 'qui fait quoi' : 'who does what');
      click(`[data-row="${row}"][data-pick="${right}"]`);
      expect(report.textContent).not.toContain('briefing');
    }
  }
});

test('the library shows illustrated cards and finds the relevant passage inside a guide', () => {
  expect([...root.querySelectorAll('.learn-grid')].map(grid => grid.children.length)).toEqual([4,4,3,2]);
  expect(root.querySelectorAll('.learn-grid [style*="template_"]')).toHaveLength(13);
  click('button[lang="fr"]');
  const input = root.querySelector('input')!;
  input.value = 'betonniere';
  input.dispatchEvent(new Event('input'));
  click('[data-guide="farm"]');
  expect(root.querySelector('.guide-match')?.textContent).toContain('Bétonnière');
  expect(root.querySelectorAll('nav option').length).toBe(root.querySelectorAll('nav button').length + 1);
});

test('production pairs each refinery output with its icon, input and use in both languages', () => {
  new LearningView().mount(root, 'production');
  for (const lang of ['fr', 'en']) {
    click('button[lang="' + lang + '"]');
    const rows = [...root.querySelectorAll('article .material-index tbody tr')];
    expect(rows.map(row => row.querySelector('strong')?.textContent)).toEqual(['Bmats', 'Rmats', 'Emats', 'HEmats', 'Diesel']);
    for (const row of rows) {
      expect(row.querySelector('img')).not.toBeNull();
      expect(row.querySelectorAll('td')).toHaveLength(3);
      for (const cell of row.children) expect(cell.textContent?.trim()).toBeTruthy();
    }
  }
});

test.each([
  ['msup', 2, [5], 'ammo'],
  ['ammo', 3, [40,60], 'ikf'],
  ['ikf', 1, [20,3], 'facilities'],
] as const)('facility mission %s requires a decision and a valid plan', (id,choice,values,next) => {
  playMission(id);
  expect(root.querySelector('.field-help')!.getAttribute('href')).toBe(id === 'msup' ? '#/learning/msup' : '#/learning/facilities');
  click('.check-plan');
  expect(root.querySelector('.mission-error')!.textContent).toBeTruthy();
  const sliders = () => [...root.querySelectorAll<HTMLInputElement>('.facility-lab input[type=range]')];
  values.forEach((value,i) => {
    const input = sliders()[i];
    input.value = String(value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  if (id === 'msup') {
    click('.check-plan');
    const destinationHint = root.querySelector('.mission-error')!.textContent;
    expect(destinationHint).toContain('upkeep');
    expect(destinationHint).not.toContain('Maintenance Tunnel');
    click('input[name=unload][value="1"]');
    root.querySelector('input[name=unload]:checked')!.dispatchEvent(new Event('input',{bubbles:true}));
  }
  click('button[lang=fr]');
  expect(sliders().map(input=>input.valueAsNumber)).toEqual(values);
  click('.check-plan');
  expect(root.querySelector('.lab-success')!.textContent).toBeTruthy();
  expect(root.querySelector('.practice-finish a')).toBeNull();
  click('.run-options button:nth-child('+choice+')');
  expect(root.querySelector('.practice-finish a')!.getAttribute('href')).toBe('#/learning/mission-'+next);
  click('.reset-plan');
  expect(root.querySelector('.practice-finish a')).toBeNull();
  expect(sliders().every(input=>input.valueAsNumber===0)).toBe(true);
});

test('returning graduates can replay completed chapters and resume at the new factory missions', () => {
  const previous = chapters.filter(id=>!['msup','ammo','ikf'].includes(id));
  localStorage.setItem('learning.campaign.v1', JSON.stringify(previous));
  new LearningView().mount(root);
  expect(root.querySelector('.run-cover a')!.getAttribute('href')).toBe('#/learning/mission-msup');
  click('.campaign-track a[href="#/learning/mission-reroute"]');
  expect(root.querySelector('.logi-op')).not.toBeNull();
  expect(root.querySelector('.campaign-story')!.textContent).not.toContain('undefined');
});

test('Msupps guide separates deliveries from production and keeps readings across languages', () => {
  click('[data-guide="msup"]');
  const results = () => [...root.querySelectorAll('.upkeep-plan b')].map(el=>el.textContent);
  const set = (index:number,value:string) => {
    const input = root.querySelectorAll<HTMLInputElement>('.upkeep-plan input')[index];
    input.value = value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  expect(results()).toEqual(['3 h 0 min','400 Msupps','400 Msupps']);
  set(4,'101');
  click('button[lang="fr"]');
  expect(results()).toEqual(['3 h 0 min','400 Msupps','300 Msupps']);
  set(0,'1000');
  expect(results()).toEqual(['8 h 20 min','0 Msupps','0 Msupps']);
  set(1,'0');
  expect(results()).toEqual([]);
  click('.upkeep-plan button');
  expect(results()[2]).toBe('400 Msupps');
});
