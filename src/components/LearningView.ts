import { mountUpkeepPlan } from './UpkeepPlan';
import { mountPractice, path } from './FieldPractice';
import { type MissionId, missions, mountMission } from './LearningMissions';
import { mountOperation } from './LogiOperation';
import { Campaign, briefing, chapterTitle, epilogue, chapters as stages } from './LogiCampaign';
import { FirstRun } from './FirstRun';
import english from '../data/learning.en.json';
import { illustrate } from '../data/learningFigures';
import chapters from '../data/learning.json';
import { mountExercise } from './LearningExercise';
import { guides, type Guide } from '../data/fieldGuides';
import { route } from '../services/routes';

const guideScenes: Partial<Record<Guide, string>> = {
  transport: 'delivery', stocks: 'harbor', start: 'planning', production: 'refinery', facilities: 'power', msup: 'facilities',
};

type Lesson = { title: string; summary: string; icon: string };
const lessons: Record<Guide, Lesson> = {
  bases: { title: 'Débuter en logistique', summary: 'Du premier coup de marteau à la livraison au front.', icon: 'ItemIcons/HammerIcon' },
  start: { title: 'Start de War', summary: 'Choisis ton rôle, prépare les premières rotations et anticipe les files.', icon: 'ItemIcons/RadioItemIcon' },
  primo: { title: 'Primo-logi', summary: 'Équipe un nouveau point de spawn avec un ou trois camions.', icon: 'VehicleIcons/TruckWarVehicleIcon' },
  guerre: { title: 'Comprendre le départ', summary: 'Les groupes et leurs missions en début de guerre.', icon: 'ItemIcons/WorkWrench' },
  farm: { title: 'Farm et récolte', summary: 'Ressources, mines, champs et cycles de récolte.', icon: 'ItemIcons/SalvageIcon' },
  production: { title: 'Production', summary: 'Raffinerie, Factory et commandes MPF.', icon: 'ItemIcons/ArtilleryFactoryIcon' },
  stocks: { title: 'Gestion des stocks', summary: 'Réservabilité, dépôts et expiration.', icon: 'ItemIcons/FacilityTransferCrateIcon' },
  regles: { title: 'Stockpiles du 11e', summary: 'Accès, création et règles du régiment.', icon: 'ItemIcons/RadioBackpackItemIcon' },
  transport: { title: 'Transport et livraison', summary: 'Choix du véhicule, destinations et sécurité.', icon: 'VehicleIcons/FlatbedTruckVehicleIcon' },
  msup: { title: 'Gestion des Msupps', summary: 'Estime l’autonomie des sites et organise les tournées.', icon: 'ItemIcons/MaintenanceSuppliesIcon' },
  facilities: { title: 'Facilities', summary: 'Bâtiments, améliorations et recettes.', icon: 'ItemIcons/AmmoFactoryBaseIcon' },
  macro: { title: 'Vision macro', summary: 'Anticiper les besoins et préparer une opération.', icon: 'ItemIcons/SledgeHammerItemIcon' },
  outils: { title: 'Outils et ressources', summary: 'Du modèle au briefing Discord avec les outils du Builder.', icon: 'ItemIcons/OilRefineryBaseIcon' },
};
const ids = Object.keys(lessons) as Guide[];
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const key = 'learning.completed.v1';

export class LearningView {
  private campaign = new Campaign();
  private upkeep: string[] = [];
  private referenceFor?: MissionId;
  private reference(id: MissionId): Guide {
    if (id === 'ammo' || id === 'ikf') return 'facilities';
    if (id === 'backline') return 'production';
    if (id === 'orders') return 'macro';
    if (id === 'reroute') return 'transport';
    return id;
  }
  private drafts = new Map<MissionId, number[]>();
  private choices = new Map<MissionId, number>();
  private done = new Set<Guide>();
  private query = '';
  private fr = false;
  private tableObserver?: ResizeObserver;
  private index = new Map<Guide, string>();

  private language() {
    return `<div class="learn-lang"><button lang="en" aria-pressed="${!this.fr}">EN</button><button lang="fr" aria-pressed="${this.fr}">FR</button></div>`;
  }

  mount(parent: HTMLElement, guide?: string) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) this.done = new Set(ids.filter(id => saved.includes(id)));
      this.fr = localStorage.getItem('learning.lang') === 'fr';
    } catch { /* Storage is optional. */ }
    const root = document.createElement('section');
    root.className = 'learning';
    parent.replaceChildren(root);
    const resolve = (name?: string) => {
      if (!campaignMode && name === 'epilogue') return 'epilogue' as const;
      return stages.find(id => id === name && (campaignMode || id === 'first-run' || ids.some(g => g === id)));
    };
    let campaignMode = guide?.startsWith('mission-') ?? false;
    let current = resolve(campaignMode ? guide?.slice(8) : guide);
    const mission = new FirstRun();
    const render = () => {
      root.lang = this.fr ? 'fr' : 'en';
      root.onscroll = null;
      this.tableObserver?.disconnect();
      root.scrollTop = 0;
      if (current === 'first-run') {
        root.innerHTML = `<div class="learn-wrap run-page"><header><button data-guide="">← ${this.fr ? 'Formations' : 'All guides'}</button>${this.language()}</header><article></article></div>`;
        mission.mount(root.querySelector('article')!, this.fr, () => this.campaign.clear('first-run'));
      } else if (current === 'epilogue') {
        if (this.campaign.current()) this.home(root);
        else root.innerHTML = `<div class="learn-wrap run-page epilogue-page">
          <header><button data-guide="">← ${this.fr ? 'Formations' : 'All guides'}</button>${this.language()}</header>
          ${epilogue(this.fr)}
        </div>`;
      } else if (current) this.read(root, this.reference(current), campaignMode ? current : undefined);
      else this.home(root);
      root.querySelector('h1')?.focus({ preventScroll: true });
    };
    root.onclick = event => {
      const target = (event.target as Element).closest<HTMLElement>('[data-guide],a[href^="#/learning/"],button[lang]');
      if (!target || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (target.lang) {
        this.fr = target.lang === 'fr';
        try { localStorage.setItem('learning.lang', target.lang); } catch { /* Session only */ }
      } else {
        const name = target.dataset.guide ?? target.getAttribute('href')?.split('/').pop();
        this.referenceFor = campaignMode && current && current !== 'first-run' && current !== 'epilogue' && this.reference(current) === name ? current : undefined;
        campaignMode = name?.startsWith('mission-') ?? false;
        current = resolve(campaignMode ? name?.slice(8) : name);
        const hash = route('learning', campaignMode ? name : current);
        if (hash !== location.hash) history.pushState(null, '', hash);
      }
      render();
    };
    render();
  }

  private home(root: HTMLElement) {
    const fr = this.fr;
    root.innerHTML = `<div class="learn-wrap">
      <header><div><small>11e RC-FL / LEARNING</small><h1 tabindex="-1">${fr ? 'Formations logistiques' : 'Logistics training'}</h1></div>
      ${this.language()}</header>
      ${this.campaign.home(fr)}
      <input type="search" aria-label="${fr ? 'Rechercher' : 'Search'}" placeholder="${fr ? 'Rechercher une formation, une ressource, un véhicule…' : 'Find a guide, resource or vehicle…'}">
      <div class="learn-results" aria-live="polite"></div></div>`;
    const search = root.querySelector('input')!;
    search.value = this.query;
    const render = () => {
      this.query = search.value;
      const term = normalize(this.query.trim());
      root.querySelector<HTMLElement>('.run-cover')!.hidden = !!term;
      const matches = term ? ids.filter(id => {
        if (!this.index.has(id)) {
          const bodies = [true, false].map(fr => {
            const text = document.createElement('template');
            text.innerHTML = (fr ? chapters : english)[id].join(' ');
            const body = text.content.ownerDocument.createElement('article');
            body.append(text.content);
            illustrate(body, fr);
            return body.textContent;
          });
          this.index.set(id, normalize([lessons[id].title, lessons[id].summary, ...bodies, ...guides[id].slice(0, 2)].join(' ')));
        }
        return this.index.get(id)!.includes(term);
      }) : ids;
      const grid = (title: string, group: Guide[]) => `<h2>${title}</h2><div class="learn-grid">${group.map(id => {
        const [title, summary, scene] = guides[id];
        return `<a href="${route('learning', id)}" data-guide="${id}" style="--scene:url('/assets/backgrounds/template_${scene}.png')">
          <img alt="" src="/assets/icons/Textures/UI/${lessons[id].icon}.png"><strong>${fr ? lessons[id].title : title}</strong><span>${fr ? lessons[id].summary : summary}</span>
          <small>${this.done.has(id) ? (fr ? '✓ Terminé' : '✓ Complete') : (fr ? 'Lire →' : 'Read →')}</small></a>`;
      }).join('')}</div>`;
      root.querySelector('.learn-results')!.innerHTML = term
        ? grid(matches.length ? (fr ? 'Résultats' : 'Results') : (fr ? 'Aucune fiche trouvée' : 'No guides found'), matches)
        : grid(fr ? 'De la récolte au front' : 'From field to front', ['farm','production','stocks','transport']) +
          grid(fr ? 'Approfondir la logistique' : 'Inside logistics', ['bases','facilities','msup','macro']) +
          grid(fr ? 'Préparer une opération' : 'Operations', ['guerre','start','primo']) +
          grid(fr ? 'Ressources du régiment' : 'Regiment resources', ['regles','outils']);
    };
    search.oninput = render;
    render();
  }

  private read(root: HTMLElement, id: Guide, missionId?: MissionId) {
    const fr = this.fr;
    const [title, summary, , wiki] = guides[id];
    const currentChapter = this.campaign.current();
    if (missionId && !this.campaign.completed(missionId) && currentChapter && stages.indexOf(currentChapter) < stages.indexOf(missionId)) {
      this.home(root);
      return;
    }
    const back = `<header><button data-guide="">← ${fr ? 'Formations' : 'All guides'}</button>${this.language()}</header>`;
    if (missionId) {
      root.innerHTML = `<div class="learn-wrap run-page">${back}${briefing(missionId,fr)}
        <a class="field-help" href="${route('learning',id)}">${fr ? 'Consulter la fiche' : 'Open field guide'} · ${fr ? lessons[id].title : title} ↗</a>
        <div class="learn-reader campaign-reader"><article></article></div></div>`;
    } else {
      root.innerHTML = `<div class="learn-wrap guide-page">
        <header><button data-guide="">← ${fr ? 'Formations' : 'All guides'}</button>
        <button class="learn-done"></button>${this.language()}</header>
        <div class="learn-banner" style="--scene:url('/assets/learning/${guideScenes[id] ?? id}.webp')">
          <h1 tabindex="-1">${fr ? lessons[id].title : title}</h1><p>${fr ? lessons[id].summary : summary}</p>
          ${this.referenceFor && this.reference(this.referenceFor) === id ? `<a class="field-help" href="${route('learning','mission-'+this.referenceFor)}">← ${fr ? 'Reprendre la mission' : 'Resume mission'}</a>` : ''}
        </div>
        <div class="learn-reader">
        <nav aria-label="${fr ? 'Sommaire' : 'Contents'}"><small>${fr ? 'SOMMAIRE' : 'CONTENTS'}</small></nav>
        <article>${(fr ? chapters : english)[id].join('\n').replace(/href="#(?!\/)/g, 'href="#/learning/')}</article>
        </div>
        <footer><a href="https://foxhole.wiki.gg/wiki/${wiki}" target="_blank" rel="noopener noreferrer">Foxhole Wiki · EN ↗</a>
        </footer>
        </div>`;
    }
    const article = root.querySelector('article')!;
    if (missionId) return this.play(article, missionId);
    illustrate(article, fr);
    const plan = article.querySelector<HTMLElement>(".upkeep-plan");
    if (plan) mountUpkeepPlan(plan, fr, this.upkeep);
    const exercise = article.querySelector<HTMLElement>('[data-exercise]');
    if (exercise) mountExercise(exercise, fr);
    const toggle = root.querySelector<HTMLButtonElement>('.learn-done')!;
    const update = () => {
      toggle.textContent = this.done.has(id) ? (fr ? '✓ Fiche terminée' : '✓ Completed') : (fr ? 'Marquer comme lue' : 'Mark as read');
      toggle.setAttribute('aria-pressed', String(this.done.has(id)));
    };
    update();
    toggle.onclick = () => {
      if (this.done.has(id)) this.done.delete(id);
      else this.done.add(id);
      update();
      try { localStorage.setItem(key, JSON.stringify([...this.done])); }
      catch { toggle.textContent += fr ? ' (non enregistré)' : ' (unsaved)'; }
    };
    const sections = article.querySelectorAll('h2').length;
    const headings = [...article.querySelectorAll<HTMLElement>(sections >= 4 ? 'h2' : 'h2, h3')];
    const nav = root.querySelector('nav')!;
    const tables = article.querySelectorAll('table');
    if (tables.length && typeof ResizeObserver !== 'undefined') {
      this.tableObserver = new ResizeObserver(entries => {
        for (const {target} of entries) {
          const table = target as HTMLTableElement;
          const wide = table.scrollWidth > table.clientWidth + 1;
          table.previousElementSibling!.toggleAttribute('hidden', !wide);
          table.tabIndex = wide ? 0 : -1;
          const first = table.rows[0]?.cells[0];
          table.classList.toggle('pin-label', !!first && wide && first.offsetWidth < table.clientWidth * .46);
        }
      });
      tables.forEach(table => {
        const hint = document.createElement('small');
        hint.className = 'table-hint';
        hint.hidden = true;
        hint.textContent = fr ? '↔ Fais défiler le tableau pour voir la suite' : '↔ Scroll sideways to see all columns';
        table.before(hint);
        this.tableObserver!.observe(table);
      });
    }
    const jump = document.createElement('select');
    jump.setAttribute('aria-label',nav.getAttribute('aria-label')!);
    jump.add(new Option(fr ? 'Sommaire · Aller à une section' : 'Contents · Jump to section', ''));
    nav.append(jump);
    const buttons = headings.map((heading,i) => {
      jump.add(new Option(heading.textContent ?? '', String(i)));
      heading.tabIndex = -1;
      const button = document.createElement('button');
      button.textContent = heading.textContent;
      button.onclick = () => {
        heading.focus({preventScroll:true});
        heading.scrollIntoView({block:'start'});
      };
      button.className = heading.localName;
      nav.append(button);
      return button;
    });
    jump.onchange = () => {
      if (jump.selectedIndex === 0) root.scrollTop = 0;
      else buttons[jump.selectedIndex-1]?.click();
    };
    const term = normalize(this.query.trim());
    if (term && !normalize(fr ? lessons[id].title : title).includes(term)) {
      const match = [...article.querySelectorAll<HTMLElement>('h2,h3,h4,p,td,th,li,figcaption')]
        .find(node => normalize(node.textContent ?? '').includes(term));
      if (match) {
        match.classList.add('guide-match');
        match.scrollIntoView?.({block:'center'});
      }
    }
    let active = -1;
    root.onscroll = () => {
      const threshold = root.getBoundingClientRect().top + 74;
      let next = -1;
      while (next + 1 < headings.length && headings[next + 1].getBoundingClientRect().top <= threshold) next++;
      if (active === next) return;
      buttons[active]?.removeAttribute('aria-current');
      active = next;
      jump.selectedIndex = next+1;
      const button = buttons[next];
      if (!button) return;
      button.setAttribute('aria-current', 'location');
      if (!button.offsetWidth) return;
      const rect = button.getBoundingClientRect();
      const bounds = nav.getBoundingClientRect();
      if (rect.bottom > bounds.bottom || rect.top < bounds.top) nav.scrollTop += rect.top - bounds.top - 32;
    };
  }

  private play(article: HTMLElement, id: MissionId) {
    const fr = this.fr;

    const practice = document.createElement('section');
    practice.className = 'field-practice';
    const finish = document.createElement('div');
    finish.className = 'practice-finish';
    const step = document.createElement('small');
    step.className = 'step-tag';
    if (id === 'backline' || id === 'orders' || id === 'reroute') {
      const draft = this.drafts.get(id) ?? [];
      this.drafts.set(id,draft);
      const sync = () => {
        practice.dataset.ready = String(this.choices.get(id) === missions[id].correct);
      };
      const mission = mountMission(article,id,fr,this.choices,sync);
      step.textContent = fr ? '02 / 02 · Mise en pratique' : '02 / 02 · Field exercise';
      mission.append(step,practice);
      practice.classList.add('logi-op');
      mountOperation(practice,id,fr,draft,() => {
        this.campaign.clear(id);
        step.textContent = '✓ ' + step.textContent;
        mission.querySelectorAll<HTMLButtonElement>('.run-options button').forEach(button => button.disabled = true);
      });
      return;
    }
    const next = path.at(path.indexOf(id)+1) ?? 'backline';
    const refresh = () => {
      step.textContent = (practice.dataset.result === 'correct' ? '✓ ' : '') + (id === 'macro' ? (fr ? '01 / 02 · Affectation' : '01 / 02 · Assignments') : (fr ? '02 / 02 · Mise en pratique' : '02 / 02 · Field exercise'));
      const passed = practice.dataset.result === 'correct' && this.choices.get(id) === missions[id].correct;
      if (passed) {
        this.campaign.clear(id);
      }
      const label = chapterTitle(next,fr);
      finish.innerHTML = passed ? `✓ ${fr ? 'Mission réussie' : 'Mission complete'} · <a href="${route('learning','mission-'+next)}">${label} →</a>`
        : practice.dataset.result === 'correct' ? (fr ? 'Il reste la décision à valider.' : 'Confirm your decision to finish.') +
          ` <button class="review-choice">${fr ? 'Revoir la question ↑' : 'Review question ↑'}</button>` : '';
      const review = finish.querySelector<HTMLButtonElement>('.review-choice');
      if (review) review.onclick = () => article.querySelector<HTMLButtonElement>('.run-options button')?.focus();
    };
    const mission = mountMission(article, id, fr, this.choices, refresh);
    mission.tabIndex = -1;
    finish.setAttribute('role','status');
    if (id === 'macro') {
      mission.querySelector('.step-tag')!.textContent = fr ? '02 / 02 · Justification' : '02 / 02 · Reasoning';
      mission.prepend(step, practice);
      mission.append(finish);
    } else mission.append(step, practice, finish);
    const draft = this.drafts.get(id) ?? [];
    this.drafts.set(id,draft);
    mountPractice(practice,id,fr,draft,refresh);
    if (id === 'macro') {
      practice.querySelector('.practice-controls')!.before(mission.querySelector('.priority-reason')!);
    }
  }
}
