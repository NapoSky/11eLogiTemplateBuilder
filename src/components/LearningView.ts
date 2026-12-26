import chapters from '../data/learning.json';
import { store } from '../store';
import type { ViewMode } from '../types';

type Guide = keyof typeof chapters;
type Lesson = { title: string; summary: string; icon: string; tool?: [ViewMode, string] };
const lessons: Record<Guide, Lesson> = {
  bases: { title: 'Débuter en logistique', summary: 'Du premier coup de marteau à la livraison au front.', icon: 'ItemIcons/HammerIcon' },
  start: { title: 'Start de War', summary: 'Choisis ton rôle, prépare les premières rotations et anticipe les files.', icon: 'ItemIcons/RadioItemIcon' },
  primo: { title: 'Primo-logi', summary: 'Équipe un nouveau point de spawn avec un ou trois camions.', icon: 'VehicleIcons/TruckVehicleIcon', tool: ['template', 'Template'] },
  guerre: { title: 'Comprendre le départ', summary: 'Les groupes et leurs missions en début de guerre.', icon: 'ItemIcons/WorkWrench' },
  farm: { title: 'Farm et récolte', summary: 'Ressources, mines, champs et cycles de récolte.', icon: 'ItemIcons/SalvageIcon' },
  production: { title: 'Production', summary: 'Raffinerie, Factory et commandes MPF.', icon: 'ItemIcons/ArtilleryFactoryIcon', tool: ['todolist', 'Production'] },
  stocks: { title: 'Gestion des stocks', summary: 'Réservabilité, dépôts et expiration.', icon: 'ItemIcons/FacilityTransferCrateIcon', tool: ['stockpile', 'Stockpiles'] },
  regles: { title: 'Stockpiles du 11e', summary: 'Accès, création et règles du régiment.', icon: 'ItemIcons/RadioBackpackItemIcon' },
  transport: { title: 'Transport et livraison', summary: 'Choix du véhicule, destinations et sécurité.', icon: 'VehicleIcons/FlatbedTruckVehicleIcon' },
  facilities: { title: 'Facilities', summary: 'Bâtiments, améliorations et recettes.', icon: 'ItemIcons/AmmoFactoryBaseIcon', tool: ['facilities', 'Facilities'] },
  macro: { title: 'Vision macro', summary: 'Anticiper les besoins et préparer une opération.', icon: 'ItemIcons/SledgeHammerItemIcon', tool: ['tech', 'Tech'] },
  outils: { title: 'Outils et ressources', summary: 'Calculateurs, guides et ressources communautaires.', icon: 'ItemIcons/OilRefineryBaseIcon' },
};
const ids = Object.keys(lessons) as Guide[];
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const key = 'learning.completed.v1';

export class LearningView {
  private done = new Set<Guide>();
  private current?: Guide;
  private query = '';
  private index = new Map<Guide, string>();

  mount(parent: HTMLElement) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(saved)) this.done = new Set(ids.filter(id => saved.includes(id)));
    } catch { /* Storage is optional. */ }
    const root = document.createElement('section');
    root.lang = 'fr';
    root.className = 'learning';
    parent.replaceChildren(root);
    const open = (id?: Guide) => {
      this.current = id;
      root.scrollTop = 0;
      if (id) this.read(root, id);
      else this.home(root);
      root.querySelector('h1')?.focus();
    };
    root.onclick = event => {
      const target = (event.target as Element).closest<HTMLElement>('[data-guide],a[href^="#"]');
      if (!target) return;
      event.preventDefault();
      const id = (target.dataset.guide ?? target.getAttribute('href')?.slice(1)) as Guide;
      open(ids.includes(id) ? id : undefined);
    };
    open(this.current);
  }

  private home(root: HTMLElement) {
    root.innerHTML = `<div class="learn-wrap">
      <header><div><small>11e RC-FL / LEARNING</small><h1 tabindex="-1">Formations logistiques</h1></div>
      <span>${this.done.size} / ${ids.length} fiches terminées</span></header>
      <input type="search" aria-label="Rechercher dans les formations" placeholder="Rechercher une formation, une ressource, un véhicule…">
      <div class="learn-results" aria-live="polite"></div></div>`;
    const search = root.querySelector('input')!;
    search.value = this.query;
    const render = () => {
      this.query = search.value;
      const term = normalize(this.query.trim());
      const matches = term ? ids.filter(id => {
        if (!this.index.has(id)) {
          const text = document.createElement('div');
          text.innerHTML = chapters[id].join(' ');
          this.index.set(id, normalize(lessons[id].title + ' ' + lessons[id].summary + ' ' + text.textContent));
        }
        return this.index.get(id)!.includes(term);
      }) : ids;
      const grid = (title: string, group: Guide[]) => `<h2>${title}</h2><div class="learn-grid">${group.map(id => {
        const { title, summary, icon } = lessons[id];
        return `<button data-guide="${id}"><img alt="" src="/assets/icons/Textures/UI/${icon}.png"><strong>${title}</strong><span>${summary}</span>
          <small>${this.done.has(id) ? '✓ Terminé' : 'Lire →'}</small></button>`;
      }).join('')}</div>`;
      root.querySelector('.learn-results')!.innerHTML = term
        ? grid(matches.length ? 'Résultats' : 'Aucune fiche trouvée', matches)
        : grid('Accès rapide', ids.slice(0, 3)) + grid('Bibliothèque', ids.slice(3));
    };
    search.oninput = render;
    render();
  }

  private read(root: HTMLElement, id: Guide) {
    const { title, tool } = lessons[id];
    root.innerHTML = `<div class="learn-wrap">
      <header><button data-guide="">← Formations</button>
      ${tool ? `<button class="learn-tool">Ouvrir ${tool[1]} ↗</button>` : ''}
      <button class="learn-done"></button></header>
      <h1 tabindex="-1">${title}</h1>
      <div class="learn-reader"><nav aria-label="Sommaire"></nav><article>${chapters[id].join('\n')}</article></div></div>`;
    if (tool) root.querySelector<HTMLButtonElement>('.learn-tool')!.onclick = () => store.setViewMode(tool[0]);
    const toggle = root.querySelector<HTMLButtonElement>('.learn-done')!;
    const update = () => {
      toggle.textContent = this.done.has(id) ? '✓ Fiche terminée' : 'Marquer comme terminée';
      toggle.setAttribute('aria-pressed', String(this.done.has(id)));
    };
    update();
    toggle.onclick = () => {
      if (this.done.has(id)) this.done.delete(id);
      else this.done.add(id);
      update();
      try { localStorage.setItem(key, JSON.stringify([...this.done])); }
      catch { toggle.textContent += ' (non enregistré)'; }
    };
    const nav = root.querySelector('nav')!;
    root.querySelectorAll<HTMLElement>('article h2, article h3').forEach(heading => {
      const button = document.createElement('button');
      button.textContent = heading.textContent;
      button.onclick = () => heading.scrollIntoView({ block: 'start' });
      nav.append(button);
    });
  }
}
