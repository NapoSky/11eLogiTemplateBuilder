import { getBaseUrl } from '../config';
import researchStructures from '../data/techResearchStructures.json';
import { store } from '../store';
import { iconAssetUrl } from '../services/iconPaths';
import { createStockpileTooltip } from '../services/stockpileTooltip';
import { showToast } from '../services/toast';
import { rememberWindowFocus } from '../services/workWindow';
import { researchRank } from '../services/techResearchOrder';
import type { TechImportDialog } from './TechImportDialog';
import {
  isTechFaction, startingTechLabel, techKey, techStatus,
  FACILITY_TIER_TECH, TECH_RESEARCH_NAMES, TECH_STATUS_LABELS, type TechBranch, type TechFaction,
} from '../services/techTracking';

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!));

const wardenTechSpikes = {
  equipment: [
    'Cremari Mortar',
    '120mm',
    'Cutler Launcher 4',
    'Bonesaw MK.3',
    'Huber Exalt 150mm',
  ],
  vehicles: [
    "O'Brien V.190 Knave",
    "O'Brien V.101 Freeman",
    'Devitt Mk. III',
    'Gallagher Brigand Mk. I',
    'Silverhand - Mk. IV',
    'Noble Widow MK. XIV',
  ],
};

// Additional full-resolution artwork for screenshot recognition.
const additionalResearchIcons: Partial<Record<string, string>> = {
  'Cascadier 873': 'cascadier-legacy.png',
  'Cometa T2-9': 'cometa-legacy.png',
  'Cremari Mortar': 'cremari-legacy.png',
  'Cutler Foebreaker': 'foebreaker-legacy.png',
  'Cutler Launcher 4': 'cutler-legacy.png',
  'Fiddler Submachine Gun Model 868': 'fiddler-legacy.png',
  'Hodari': 'hodari-vanilla.png',
  'Infantry Battledress': 'infantry-battledress-vanilla.png',
  'Listening Kit': 'listening-kit-vanilla.png',
  'Malone Ratcatcher MK.1': 'ratcatcher-legacy.png',
  'Neville Anti-Tank Rifle': 'neville-legacy.png',
  'No.4 The Pillory Scattergun': 'pillory-legacy.png',
  'Padded Boiler Suit': 'padded-boiler-suit-vanilla.png',
  'Rinnspeir Reefward Patrol Boat': 'reefward-vanilla.png',
  'Sampo Auto-Rifle 77': 'sampo-legacy.png',
};

export class TechView {
  private container: HTMLElement | null = null;
  private unsubscribe?: () => void;
  private dialog?: TechImportDialog;
  private tooltip?: ReturnType<typeof createStockpileTooltip>;
  private dismissExperimentalNotice?: () => void;
  private branch: TechBranch = 'equipment';
  private search = '';
  private filter = 'all';

  mount(container: HTMLElement): void {
    // TODO(tech): Remove the experimental notice once the Day 1 unlock list is verified for both factions.
    this.dismissExperimentalNotice = showToast(
      'Tech tracking is experimental. The Day 1 unlock list is still incomplete, so some items available at the start of a war may appear locked.',
      { id: 'tech-experimental-notice', type: 'warning', position: 'top-center', duration: 10_000 },
    );
    this.container = container;
    this.tooltip = createStockpileTooltip(container, 'tech-spike-tooltip');
    this.render();
    let previous = store.tech;
    this.unsubscribe = store.subscribe(() => {
      const current = store.tech;
      const { faction } = current;
      if (faction !== previous.faction || current.research[faction].resetCount !== previous.research[faction].resetCount) {
        this.dialog?.close();
        this.dialog = undefined;
      }
      previous = current;
      this.render();
    });
  }

  unmount(): void {
    this.dismissExperimentalNotice?.();
    this.dismissExperimentalNotice = undefined;
    this.dialog?.close();
    this.dialog = undefined;
    this.tooltip?.destroy();
    this.tooltip = undefined;
    this.unsubscribe?.();
    this.container = null;
  }

  private candidates(faction: TechFaction) {
    const items = new Map<string, { name: string; branch: TechBranch; icon?: string }>();
    for (const item of store.itemData) {
      if (!item.kind || item.assetStatus || (item.faction && !item.faction.includes(faction))) continue;
      items.set(techKey(item.itemName), {
        name: item.itemName, branch: item.kind === 'vehicle' ? 'vehicles' : 'equipment',
        icon: iconAssetUrl(item.iconFilename, getBaseUrl()),
      });
    }
    for (const [name, filename] of Object.entries(researchStructures)) {
      const key = techKey(name);
      if (!items.has(key)) items.set(key, { name, branch: 'equipment', icon: iconAssetUrl(filename, getBaseUrl()) });
    }
    for (const name of TECH_RESEARCH_NAMES) {
      const key = techKey(name);
      if (!items.has(key)) items.set(key, { name, branch: 'equipment' });
    }
    return [...items.values()].sort((first, second) => first.name.localeCompare(second.name));
  }

  private render(resetListScroll = false): void {
    if (!this.container) return;
    this.tooltip?.hide();
    const wasFocused = this.container.contains(document.activeElement);
    const restoreFocus = rememberWindowFocus(this.container);
    const scroll = this.container.querySelector('.tech-workspace')?.scrollTop ?? 0;
    const listScroll = resetListScroll ? 0 : this.container.querySelector('.tech-list')?.scrollTop ?? 0;
    const { faction } = store.tech;
    const research = store.tech.research[faction];
    const status = research.simulated ? 'Simulation: all tech unlocked'
      : research.updatedAt ? `Updated ${new Date(research.updatedAt).toLocaleString('en-GB')}` : '';
    const catalogue = this.candidates(faction);
    const state = { ...store.tech, enabled: true };
    const searchKey = techKey(this.search);
    const rows = catalogue.filter(row => row.branch === this.branch &&
        techKey(row.name).includes(searchKey) && !startingTechLabel(row.name, faction))
      .map(row => ({ ...row, status: techStatus(state, row.name), rank: researchRank(row.name, faction, row.branch) }))
      .filter(row => this.filter === 'all' || this.filter === row.status)
      .sort((first, second) => (first.rank ?? Number.MAX_SAFE_INTEGER) - (second.rank ?? Number.MAX_SAFE_INTEGER));
    const firstUnplaced = rows.findIndex(row => row.rank === undefined);
    const unlocked = (name: string) => techStatus(state, name) === 'unlocked';
    const nextSpike = (branch: TechBranch): string | undefined => {
      if (faction === 'warden') return wardenTechSpikes[branch].find(name => !unlocked(name));
      if (branch === 'vehicles') return undefined;
      const fieldGun = '120-68 "Koronides" Field Gun';
      if (!unlocked('120mm') || !['Huber Lariat 120mm', fieldGun].some(unlocked)) return fieldGun;
      return unlocked(FACILITY_TIER_TECH[3]) ? undefined : FACILITY_TIER_TECH[3];
    };
    const renderSpike = (branch: TechBranch): string => {
      const name = nextSpike(branch);
      if (!name) {
        const status = faction === 'colonial' && branch === 'vehicles' ? 'No Tech spike listed' : 'All tracked spikes unlocked';
        return `<span class="tech-note">${status}</span>`;
      }
      // The Research tree uses the same Metalworks Factory icon for both facility tiers.
      const iconName = name === FACILITY_TIER_TECH[3] ? FACILITY_TIER_TECH[2] : name;
      const icon = catalogue.find(item => item.name === iconName)?.icon;
      return `<div class="tech-item">
        ${icon ? `<img src="${escapeHtml(icon)}" alt="">` : ''}
        <span class="tech-item-name">${escapeHtml(name)}</span>
      </div>`;
    };
    this.container.innerHTML = `
      <div class="tech-workspace">
        <section class="work-group tech-context" aria-labelledby="tech-settings-title">
          <h2 id="tech-settings-title" class="work-section-heading">Tech tracking</h2>
          <div class="tech-context-actions">
            <div class="tech-controls">
              <label>Faction <select id="tech-faction" class="tech-input">
                <option value="warden" ${faction === 'warden' ? 'selected' : ''}>Warden</option>
                <option value="colonial" ${faction === 'colonial' ? 'selected' : ''}>Colonial</option>
              </select></label>
              <label><input id="tech-enable" type="checkbox" aria-describedby="tech-enable-help" ${store.tech.enabled ? 'checked' : ''}> Use tech tracking</label>
              <button id="tech-load" type="button" class="work-primary">Load screenshots</button>
            </div>
            <div class="tech-controls">
              <button id="tech-simulate" type="button" class="tech-secondary">${research.simulated ? 'Return to tracked tech' : 'Unlock all'}</button>
            </div>
          </div>
          <p id="tech-enable-help" class="tech-note">Filters Production, Stockpiles and Facilities using your tracked unlocks.</p>
          ${status ? `<p class="tech-note" role="status">${status}</p>` : ''}
        </section>
        <section class="work-group tech-spikes" aria-labelledby="tech-spikes-title">
          <h2 id="tech-spikes-title" class="work-section-heading">Tech spike <em id="tech-spike-experimental" class="text-xs font-normal text-yellow-300" tabindex="0" data-help-tooltip="This experimental feature uses a fixed list of tech spikes. The goal is to generate the list dynamically from each war’s tech tree.">(Experimental)</em></h2>
          <ul>
            <li><strong>Weapons &amp; structures</strong>${renderSpike('equipment')}</li>
            <li><strong>Vehicles</strong>${renderSpike('vehicles')}</li>
          </ul>
        </section>
        <section class="work-group tech-catalogue" aria-labelledby="tech-list-title">
          <h2 id="tech-list-title" class="work-section-heading">Research <span class="tech-note">· Estimated unlock order</span></h2>
          <div class="tech-controls tech-list-controls">
            <div class="tech-controls" role="group" aria-label="Tech branch">
              <button id="tech-branch-equipment" type="button" class="tech-secondary" aria-pressed="${this.branch === 'equipment'}">Weapons &amp; structures</button>
              <button id="tech-branch-vehicles" type="button" class="tech-secondary" aria-pressed="${this.branch === 'vehicles'}">Vehicles</button>
            </div>
            <input id="tech-search" type="search" class="tech-input" aria-label="Search research" placeholder="Search research…" value="${escapeHtml(this.search)}">
            <label>Show <select id="tech-filter" class="tech-input">${[['all', 'All'], ['unlocked', 'Unlocked'], ['locked', 'Locked']].map(([value, label]) =>
              `<option value="${value}" ${this.filter === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
          </div>
          <ul id="tech-research-list" class="tech-list" aria-labelledby="tech-list-title" tabindex="0">${rows.map((row, index) => {
            const name = escapeHtml(row.name);
            const action = row.status === 'unlocked' ? 'Lock' : 'Unlock';
            return `${index === firstUnplaced ? '<li class="tech-list-order-note">Order unavailable</li>' : ''}<li class="tech-research-card">
              <div class="tech-item">${row.icon ? `<img src="${escapeHtml(row.icon)}" alt="" loading="lazy">` : ''}
                <div><p class="tech-item-name">${name}</p><p class="tech-note">${TECH_STATUS_LABELS[row.status]}</p></div>
              </div>
              ${research.simulated ? '' : `<button id="tech-toggle-${encodeURIComponent(techKey(row.name))}" class="tech-secondary" type="button" data-tech-record="${index}" aria-label="${action} ${name}">${action}</button>`}
            </li>`;
          }).join('') || '<li class="tech-list-empty">No research matches these filters.</li>'}</ul>
        </section>
      </div>`;
    this.container.querySelector('.tech-workspace')!.scrollTop = scroll;
    const list = this.container.querySelector('.tech-list');
    if (list) list.scrollTop = listScroll;
    if (wasFocused) restoreFocus();

    this.container.querySelector<HTMLSelectElement>('#tech-faction')!.addEventListener('change', event => {
      const next = (event.currentTarget as HTMLSelectElement).value;
      if (!isTechFaction(next)) return;
      store.setTechFaction(next);
    });
    this.container.querySelector<HTMLInputElement>('#tech-enable')!.addEventListener('change', event => {
      const input = event.currentTarget as HTMLInputElement;
      if (store.setTechTracking(input.checked)) return;
      input.checked = store.tech.enabled;
      showToast('Could not save Tech tracking. Please try again.', { type: 'error' });
    });
    this.container.querySelector('#tech-load')!.addEventListener('click', async event => {
      const button = event.currentTarget as HTMLButtonElement;
      button.disabled = true;
      const importer = await import('./TechImportDialog').catch(() => undefined);
      if (!button.isConnected) return;
      button.disabled = false;
      if (!importer) {
        showToast('Could not open the screenshot importer. Try again.', { type: 'error' });
        return;
      }
      const { resetCount } = research;
      this.dialog = new importer.TechImportDialog({
        faction, names: catalogue.map(row => row.name),
        references: catalogue.flatMap(({ name, icon, branch }) => {
          const alternate = additionalResearchIcons[name];
          const urls = icon ? [icon] : [];
          if (alternate) urls.push(`${getBaseUrl()}assets/tech/${alternate}`);
          return urls.map(url => ({ name, url, branch }));
        }),
        vanillaUrl: `${getBaseUrl()}tech-icon-references.json`,
        alreadyRecorded: change => store.tech.research[faction].observed[techKey(change.name)] === 'unlocked' ||
          startingTechLabel(change.name, faction) !== undefined,
        apply: changes => store.tech.research[faction].resetCount === resetCount && store.recordTechObservations(faction, changes),
      });
    });
    this.container.querySelector('#tech-simulate')!.addEventListener('click', () => store.simulateTech(faction, !research.simulated));
    this.container.querySelector('#tech-branch-equipment')!.addEventListener('click', () => { this.branch = 'equipment'; this.render(true); });
    this.container.querySelector('#tech-branch-vehicles')!.addEventListener('click', () => { this.branch = 'vehicles'; this.render(true); });
    this.container.querySelector<HTMLInputElement>('#tech-search')!.addEventListener('input', event => {
      this.search = (event.currentTarget as HTMLInputElement).value;
      this.render(true);
    });
    this.container.querySelector<HTMLSelectElement>('#tech-filter')!.addEventListener('change', event => {
      this.filter = (event.currentTarget as HTMLSelectElement).value;
      this.render(true);
    });
    this.container.querySelectorAll<HTMLButtonElement>('[data-tech-record]').forEach(button => button.addEventListener('click', () => {
      const row = rows[Number(button.dataset.techRecord)];
      if (!row) return;
      store.setTechItemStatus(faction, row.name, row.status === 'unlocked' ? 'locked' : 'unlocked');
      if (!document.getElementById(button.id)) this.container?.querySelector<HTMLElement>('#tech-filter')?.focus({ preventScroll: true });
    }));
  }
}
