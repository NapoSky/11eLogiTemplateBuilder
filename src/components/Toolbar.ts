import { store, IconScale, ICON_SCALES } from '../store';
import { captureTemplate } from '../services/templateCapture';
import { TemplateProperties } from './TemplateProperties';
import { confirmDialog } from '../services/confirmDialog';
import { attachModalMovement } from '../services/modalMovement';
import { openWorkDialog, workWindowIcon } from '../services/workWindow';
import { LOCAL_DATA_EVENT, localSaveFailureCount, latestLocalWrite } from '../services/localData';
import { showToast } from '../services/toast';
import { setUndoScope, undoState, undoAction, type UndoScope } from '../services/undo';
import type { ViewMode } from '../types';
import { techScreenshotGuide, techTrackingStatus } from './TechHelp';

const WORKSPACE_NAV: Record<ViewMode, { icon: string; label: string }> = {
  template: { icon: '🎨', label: 'Template' },
  todolist: { icon: '📋', label: 'Production' },
  stockpile: { icon: '📦', label: 'Stockpiles' },
  facilities: { icon: '🏭', label: 'Facilities' },
  tech: { icon: '🔧', label: 'Tech' },
  learning: { icon: '🎓', label: 'Learning' },
};

export class Toolbar {
  private properties = new TemplateProperties();
  private container: HTMLElement | null = null;
  private workspaceContainer: HTMLElement | null = null;
  private helpModalVisible = false;
  private closeHelpWindow: (() => void) | null = null;
  private helpMovement: ReturnType<typeof attachModalMovement> | null = null;
  private helpTopic: typeof store.viewMode = store.viewMode;
  private isExportingPng = false;
  private helpLang: 'en' | 'fr' = 'en';
  private facilityState = { ready: false, stockCount: 0 };
  private undoScope(): UndoScope {
    if (store.viewMode === 'todolist' && store.productionWorkspace === 'run') return `run:${store.productionRunSource}:${store.productionRunProfile}`;
    return store.viewMode;
  }
  private updateUndoActions = () => {
    const state = undoState(this.undoScope());
    for (const kind of ['undo', 'redo'] as const) {
      const button = this.query<HTMLButtonElement>(`#btn-${kind}`);
      if (button) { button.disabled = !state[kind]; button.title = state[kind] ? `${kind === 'undo' ? 'Undo' : 'Redo'}: ${state[kind]}` : `Nothing to ${kind}`; }
    }
  };
  private updateLocalStatus = () => {
    const button = this.query<HTMLButtonElement>('#btn-local-data');
    if (!button) return;
    const failures = localSaveFailureCount();
    const lastWrite = latestLocalWrite();
    button.textContent = failures ? `! Settings & data (${failures} save ${failures === 1 ? 'error' : 'errors'})` : lastWrite ? '✓ Settings & data' : 'Settings & data';
    button.title = failures ? 'Some changes could not be saved. Open Settings & data for details.' : lastWrite ? `Last saved locally: ${lastWrite.name} — ${new Date(lastWrite.at).toLocaleString('en-GB')}` : 'Manage clear confirmations and inspect work saved in this browser';
    button.classList.toggle('local-data-save-error', failures > 0);
  };
  private onFacilityState = (event: Event) => {
    this.facilityState = (event as CustomEvent<typeof this.facilityState>).detail;
    this.updateFacilityActions();
  };

  private updateFacilityActions(): void {
    const stock = this.query<HTMLButtonElement>('#fc-open-stock');
    if (stock) stock.textContent = `Available Stock${this.facilityState.stockCount ? ` (${this.facilityState.stockCount})` : ''}`;
    for (const id of ['fc-open-settings', 'fc-open-stock']) {
      const action = this.query<HTMLButtonElement>(`#${id}`);
      if (action) action.disabled = !this.facilityState.ready;
    }
  }

  mount(container: HTMLElement, workspaceContainer?: HTMLElement): void {
    this.container = container;
    this.workspaceContainer = workspaceContainer ?? null;
    window.addEventListener('facilities:state', this.onFacilityState);
    window.addEventListener('undo:changed', this.updateUndoActions);
    window.addEventListener(LOCAL_DATA_EVENT, this.updateLocalStatus);
    this.properties.mount();
    this.render();

    // Re-render on store changes (mostly viewMode), then re-update scale buttons
    let prevMode = store.viewMode;
    let prevTplSource = store.stockpileTplSource;
    let prevProductionWorkspace = store.productionWorkspace;
    store.subscribe(() => {
      const modeChanged = store.viewMode !== prevMode;
      const tplSourceChanged = store.stockpileTplSource !== prevTplSource;
      const workspaceChanged = store.productionWorkspace !== prevProductionWorkspace;
      if (modeChanged || tplSourceChanged || workspaceChanged) {
        prevMode = store.viewMode;
        prevTplSource = store.stockpileTplSource;
        prevProductionWorkspace = store.productionWorkspace;
        this.render();
      } else {
        this.updateScaleButtons();
      }
      setUndoScope(this.undoScope());
      this.updateUndoActions();
      this.query('.tech-tracking-status')?.toggleAttribute('hidden', !store.tech.enabled);
    });

    // Setup global keyboard shortcuts (once)
    this.setupKeyboardShortcuts();
  }

  private render(): void {
    if (!this.container) return;

    this.closeHelpWindow?.();
    this.helpTopic = store.viewMode;
    const isTemplate = store.viewMode === 'template';
    const isTodolist = store.viewMode === 'todolist';
    const isRun = isTodolist && store.productionWorkspace === 'run';
    const isStockpile = store.viewMode === 'stockpile';
    const isFacilities = store.viewMode === 'facilities';

    const tplSource = store.stockpileTplSource;
    const tplFileName = store.stockpileTplFileName;
    const activeTplBtn = (src: typeof tplSource) =>
      tplSource === src ? 'bg-blue-600 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300';

    const activeTab = (active: boolean) => active
      ? 'bg-blue-600 text-white'
      : 'bg-gray-700 hover:bg-gray-600 text-gray-300';

    const title = isTemplate ? 'Template' : isTodolist ? (isRun ? 'Logi Calculator' : 'MPF Todolist') : isStockpile ? 'Stockpile comparison' : WORKSPACE_NAV[store.viewMode].label;
    const description = isTemplate ? 'Build a shared reference · Entire template fitted to your screen' : isTodolist ? (isRun ? 'Plan production and material loading' : 'Prepare the regiment production list and Discord briefing') : isStockpile ? 'Compare exported stocks with your targets · Front excluded from production totals' : isFacilities ? 'Plan supplies and production stages for your objectives' : 'Track research for production, stockpiles and facilities';
    this.container.className = `app-toolbar shrink-0 ${this.workspaceContainer ? 'global-toolbar' : ''}`;
    const navigation = `
      <nav class="app-nav" aria-label="Main navigation">
        <a class="app-brand" href="#/template" aria-label="11e Template Builder"><img src="/logo.png" alt="" width="30" height="30"><span>11e <strong>Template Builder</strong></span></a>
        <div data-mode-tabs class="app-mode-tabs">
          ${Object.entries(WORKSPACE_NAV).map(([mode, { icon, label }]) => `<button id="btn-mode-${mode}" aria-current="${store.viewMode === mode ? 'page' : 'false'}" class="${activeTab(store.viewMode === mode)}"><span aria-hidden="true">${icon}</span> ${label}</button>`).join('')}
        </div>
        <div class="app-utilities"><button id="btn-local-data" type="button" class="app-help" aria-haspopup="dialog">Settings &amp; data</button><button id="btn-help" class="app-help" title="Help & Shortcuts (?)">? <span>Help & shortcuts</span></button></div>
      </nav>
    `;
    const workspace = store.viewMode === 'learning' ? '' : `
      <div class="workspace-header">
        <div class="workspace-heading"><h1>${title}</h1><p>${description}</p></div>
        <div class="document-actions">${isTemplate ? '' : techTrackingStatus(store.tech.enabled)}<div class="undo-actions" role="group" aria-label="Workspace history"><button id="btn-undo" type="button" disabled>↶ Undo</button><button id="btn-redo" type="button" disabled>↷ Redo</button></div>${isFacilities ? `
          <div class="fc-configuration-actions" role="group" aria-label="Plan configuration">
            <button id="fc-open-settings" type="button" class="px-3 py-1.5" aria-haspopup="dialog" aria-controls="fc-settings" disabled>Facility Settings</button>
            <button id="fc-open-stock" type="button" class="px-3 py-1.5" aria-haspopup="dialog" aria-controls="fc-stock" title="Stock allocated to this task force, deducted before production" disabled>Available Stock</button>
          </div>
        ` : ''}${isTemplate ? `
        <button id="btn-export-png" class="px-3 py-1.5 bg-green-600 hover:bg-green-700 rounded text-sm flex items-center gap-1" title="Ctrl+E">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
          PNG
        </button>
        ` : ''}
        ${isTemplate || isFacilities ? `
        <button id="btn-export-json" class="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm flex items-center gap-1" title="Ctrl+S">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"/>
          </svg>
          Export JSON
        </button>
        <button id="btn-load-template" class="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm flex items-center gap-1" title="Ctrl+O">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
          </svg>
          Load
        </button>
        ` : ''}
        ${isTodolist && !isRun ? `
        <button id="btn-tl-load" class="px-3 py-1.5 bg-gray-600 hover:bg-gray-700 rounded text-sm flex items-center gap-1" title="Import a Discord todolist">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
          </svg>
          Load
        </button>
        ` : ''}
        ${!isStockpile ? `
        <button id="btn-clear" class="px-3 py-1.5 bg-red-600/50 hover:bg-red-600 rounded text-sm">
          ${isFacilities ? 'Clear mission' : isRun ? 'Clear calculator' : 'Clear'}
        </button>
        ` : `
        <button id="btn-clear-tpl" class="px-3 py-1.5 bg-red-600/50 hover:bg-red-600 rounded text-sm">
          Clear template
        </button>
        <button id="btn-clear-csv" class="px-3 py-1.5 bg-red-600/50 hover:bg-red-600 rounded text-sm">
          Clear CSV
        </button>
        `}

        </div>
      </div>
      ${isTemplate ? `
        <div class="template-tools" aria-label="Template tools">
          <button id="btn-new-section" class="tool-primary">+ New section</button>
          <button id="btn-background">Background</button>
          <div class="template-size" role="group" aria-label="Icon size"><span>Size</span>
            ${(['small', 'medium', 'large', 'xlarge', 'xxlarge'] as IconScale[]).map((scale, index) => `<button data-scale="${scale}" class="icon-scale-btn" title="${scale} icons">${['S', 'M', 'L', 'XL', 'XXL'][index]}</button>`).join('')}
          </div>
          <div id="template-properties" class="template-properties"></div>
          <label class="property-mode" title="Compact: use the menu beside an icon. Toolbar: select an icon and edit here."><input id="template-property-mode" type="checkbox"> Edit in toolbar</label>
          <button id="btn-preview-png" aria-haspopup="dialog" aria-controls="preview-panel" aria-expanded="false">PNG preview</button>
        </div>
      ` : isStockpile ? `<div class="stockpile-template-tools">        <button id="btn-load-stockpile" class="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-sm cursor-pointer flex items-center gap-1">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/>
          </svg>
          Load Stockpile CSV
        </button>
        <div class="flex items-center gap-2 border-l border-gray-600 pl-3">
          <span class="text-xs text-gray-400">Template:</span>
          <div class="flex rounded overflow-hidden border border-gray-600">
            <button id="btn-tpl-current" class="px-2 py-1 text-xs transition-colors ${activeTplBtn('current')}">Current</button>
            <button id="btn-tpl-official" class="px-2 py-1 text-xs transition-colors border-l border-gray-600 ${activeTplBtn('official')}">Official (W)</button>
            <button id="btn-tpl-official-colonial" class="px-2 py-1 text-xs transition-colors border-l border-gray-600 ${activeTplBtn('official-colonial')}">Official (C)</button>
            <label class="px-2 py-1 text-xs cursor-pointer transition-colors border-l border-gray-600 ${activeTplBtn('file')}">
              Load file
              <input type="file" accept=".json" id="tpl-upload-toolbar" class="hidden" />
            </label>
          </div>
          ${tplSource === 'official'
            ? '<span class="text-xs text-green-400">✓ official (W)</span>'
            : tplSource === 'official-colonial'
              ? '<span class="text-xs text-green-400">✓ official (C)</span>'
              : tplSource === 'file' && tplFileName
                ? `<span class="text-xs text-green-400">✓ <span class="text-gray-400">(${tplFileName})</span></span>`
                : tplSource === 'file'
                  ? '<span class="text-xs text-green-400">✓ file loaded</span>'
                  : ''
          }
        </div>
</div>` : isTodolist ? `<div class="production-tools">
        <div role="tablist" aria-label="Production workspace" class="production-tabs">
          ${(['todolist', 'run'] as const).map(workspace => `<button type="button" id="tl-workspace-${workspace}" data-workspace="${workspace}"
            role="tab" aria-selected="${store.productionWorkspace === workspace}" aria-controls="tl-workspace-content"
            tabindex="${store.productionWorkspace === workspace ? 0 : -1}">${workspace === 'run' ? 'Logi Calculator' : 'MPF Todolist'}</button>`).join('')}
        </div>
        ${!isRun ? '<button id="btn-add-text" class="tool-primary">+ Text block</button><span class="production-tools-hint">Notes are included in the Discord briefing.</span>' : ''}
      </div>` : ''}

    `;
    const helpModal = `
      <dialog id="help-modal" class="work-dialog help-work-dialog hidden" aria-labelledby="help-title">
        <header id="help-titlebar" class="work-titlebar modal-titlebar" data-modal-move tabindex="0">
          ${workWindowIcon('help')}<div><h2 id="help-title">Help &amp; shortcuts</h2><p id="help-subtitle">Find the steps for your workspace</p></div>
          <div class="help-title-actions"><div class="work-language" role="group" aria-label="Language">
            <button type="button" id="btn-help-lang-en" aria-pressed="${this.helpLang === 'en'}">🇬🇧 EN</button>
            <button type="button" id="btn-help-lang-fr" aria-pressed="${this.helpLang === 'fr'}">🇫🇷 FR</button>
          </div><button type="button" id="btn-close-help" aria-label="Close help">×</button></div>
        </header>
        <nav class="work-scope help-topics" aria-label="Help topics">
          ${Object.entries(WORKSPACE_NAV).map(([topic, { icon, label }]) => `<button type="button" data-help-topic="${topic}" aria-pressed="${this.helpTopic === topic}"><span aria-hidden="true">${icon}</span> ${label}</button>`).join('')}
        </nav>
        <div class="help-work-body"><section id="help-body" class="help-guide" aria-label="Workspace guide">${this.renderHelpBody()}</section><aside id="help-shortcuts" class="help-reference" aria-label="Keyboard shortcuts"></aside></div>
        <footer class="work-footer help-footer"><span>11eRC-FL Template Builder v3.0</span><a href="https://github.com/NapoSky/11eLogiTemplateBuilder" target="_blank" rel="noopener noreferrer" id="help-github">Contribute on GitHub ↗</a><button type="button" id="btn-help-done" class="work-primary">Done</button></footer>
      </dialog>`;

    this.container.innerHTML = navigation + (this.workspaceContainer ? '' : workspace) + helpModal;
    if (this.workspaceContainer) {
      this.workspaceContainer.className = 'app-toolbar workspace-toolbar shrink-0';
      this.workspaceContainer.innerHTML = workspace;
    }

    if (isTemplate) this.updateScaleButtons();

    this.refreshHelpContent();
    this.attachEvents();
    setUndoScope(this.undoScope()); this.updateUndoActions(); this.updateLocalStatus();
    if (isFacilities) {
      this.updateFacilityActions();
      window.dispatchEvent(new Event('facilities:request-state'));
    }
    this.properties.refresh();
    this.query('#btn-preview-png')?.addEventListener('click', () => window.dispatchEvent(new Event('toggle-template-preview')));
  }

  /** Global navigation and document actions have separate layout hosts. */
  private query<T extends Element = HTMLElement>(selector: string): T | null {
    return this.container?.querySelector<T>(selector) ?? this.workspaceContainer?.querySelector<T>(selector) ?? null;
  }

  private queryAll<T extends Element = HTMLElement>(selector: string): T[] {
    return [...(this.container?.querySelectorAll<T>(selector) ?? []), ...(this.workspaceContainer?.querySelectorAll<T>(selector) ?? [])];
  }

  private renderHelpBody(): string {
    const fr = this.helpLang === 'fr';
    const shortcuts = `
      <div data-help-shortcuts>
        <h3 class="text-xs font-semibold uppercase text-gray-500 mb-2">${fr ? 'Raccourcis' : 'Shortcuts'}</h3>
        <div class="flex flex-wrap gap-2 text-xs text-gray-400">
          <span><kbd>Ctrl / Cmd Z</kbd> ${fr ? 'Annuler, hors saisie de texte' : 'Undo outside text fields'}</span>
          <span><kbd>Ctrl / Cmd Shift Z</kbd> ${fr ? 'Rétablir (ou Ctrl Y)' : 'Redo (or Ctrl Y)'}</span>
          <span><kbd>Ctrl / Cmd S</kbd> ${fr ? 'Exporter le JSON' : 'Export JSON'}</span>
          <span><kbd class="px-1.5 py-0.5 bg-gray-900 rounded font-mono">Ctrl / Cmd O</kbd> ${fr ? 'Charger' : 'Load'}</span>
          <span><kbd class="px-1.5 py-0.5 bg-gray-900 rounded font-mono">Esc</kbd> ${fr ? 'Fermer' : 'Close'}</span>
        </div>
        <p class="text-xs text-gray-400 mt-2">${fr ? 'Settings & data affiche vos documents sauvegardés et permet de désactiver séparément les confirmations Clear dans ce navigateur. Vous pouvez aussi cocher « Don’t ask again for this action » en confirmant un nettoyage. L’historique Undo est propre à chaque espace et disparaît au rechargement.' : 'Settings & data shows your saved work and lets you turn off individual Clear confirmations in this browser. You can also select “Don’t ask again for this action” when confirming a clear. Each workspace has its own Undo history, cleared on reload.'}</p>
      </div>
    `;

    if (this.helpTopic === 'learning') {
      return fr ? '<p>Recherchez un sujet ou ouvrez un guide. La progression reste dans ce navigateur.</p>' : '<p>Search the logistics guides or pick a topic. Progress is saved in this browser.</p>';
    }
    if (this.helpTopic === 'tech') {
      return `<div class="space-y-3 text-sm"><h3 class="font-semibold">🔧 Tech</h3>
        <p>${fr ? 'Sélectionnez une faction dans Tech. Vous pouvez activer ou désactiver le suivi dans Tech et dans Settings &amp; data. La progression de chaque faction est sauvegardée dans ce navigateur.' : 'Select a faction in Tech. You can turn tracking on or off in Tech and in Settings &amp; data. Research progress for each faction is saved in this browser.'}</p>
        <aside class="space-y-2 rounded border border-amber-800/60 bg-amber-950/20 px-3 py-2 text-xs text-amber-300" aria-labelledby="tech-filter-help-title">
          <h4 id="tech-filter-help-title" class="font-semibold">${fr ? 'Activer le suivi Tech filtre aussi les autres menus' : 'Turning on Tech tracking filters other workspaces'}</h4>
          <p><strong>Production.</strong> ${fr ? 'Le catalogue propose les articles débloqués. Les commandes verrouillées sont exclues de l’aperçu Discord et des exports.' : 'The catalogue shows unlocked items. Locked orders are excluded from the Discord preview and exports.'}</p>
          <p><strong>Stockpiles.</strong> ${fr ? 'Production needs et Transport planning masquent les articles verrouillés. Generate Todolist et le réapprovisionnement de Prepare transport s’appuient sur les objectifs débloqués.' : 'Production needs and Transport planning hide locked items. Generate Todolist and replenishment in Prepare transport use unlocked targets.'}</p>
          <p><strong>Facilities.</strong> ${fr ? 'Add objective propose les objectifs débloqués.' : 'Add objective shows unlocked objectives.'}</p>
        </aside>
        <p>${fr ? 'Chargez des captures par fichier, Ctrl+V ou Win+V. Appliquez en une fois les déblocages détectés sur les lignes terminées et dans les notifications. Utilisez Unlock ou Lock dans Research pour corriger un état manuellement.' : 'Load screenshots from files, Ctrl+V or Win+V. Apply the detected unlocks from completed rows and notifications together. Use Unlock or Lock in Research to change an item manually.'}</p>
        ${techScreenshotGuide({ collapsible: false, language: this.helpLang })}
        <p>${fr ? 'Unlock all simule une recherche complète. Clear rétablit le socle de départ des deux factions. Undo restaure leur progression et leurs simulations.' : 'Unlock all simulates full research. Clear restores starting tech for both factions. Undo restores their progress and simulations.'}</p></div>`;
    }

    if (this.helpTopic === 'facilities') {
      return `<div class="space-y-3 text-sm"><h3 class="font-semibold text-gray-200">🏭 Facilities</h3>
        <ul class="text-gray-400 space-y-2">
          <li>• ${fr ? 'Nommez la mission dans Task force name. Add objective ouvre le catalogue illustré dans une fenêtre : filtrez, choisissez un objet, puis réglez sa quantité selon son unité.' : 'Name the mission in Task force name. Add objective opens the illustrated catalogue in a dialog: filter, choose an item, then set its quantity in the displayed unit.'}</li>
          <li>• <span class="text-gray-200">Facility settings</span> ${fr ? 'dans la barre de travail ouvre les recettes et le lieu de dépôt dans une fenêtre compacte. Le bouton i détaille les ingrédients ; All materials affiche aussi les autres matériaux.' : 'in the workspace bar opens recipes and the delivery location in a compact window. The i button reveals ingredients; All materials includes other materials.'}</li>
          <li>• <span class="text-gray-200">Available stock</span> ${fr ? 'permet de déduire les quantités déjà affectées à cette mission. Les deux fenêtres proposent des filtres de matériaux et masquent les objectifs finaux.' : 'deducts quantities already allocated to this mission. Both dialogs offer material filters and hide final objectives.'}</li>
          <li>• ${fr ? 'Reset recipes et Clear allocated stock demandent confirmation par défaut et proposent Undo dans leur fenêtre. Le nom de la task force accepte aussi Undo / Redo, y compris pendant sa saisie.' : 'Reset recipes and Clear allocated stock ask for confirmation by default and offer Undo inside their window. Task force name also supports Undo / Redo while typing.'}</li>
          <li>• <span class="text-gray-200">Required facilities</span> ${fr ? 'déplie les bâtiments, upgrades et prérequis technologiques du travail restant. Le récapitulatif suit vos recettes, stocks et pipelines ; les déblocages réels sont à vérifier en jeu.' : 'expands buildings, upgrades and technology requirements for the remaining work. It follows your recipes, stock and pipelines; check actual unlocks in game.'}</li>
          <li>• <span class="text-gray-200">Supply from outside</span> ${fr ? 'arrête le calcul de la chaîne pour cette ressource : elle sera demandée à l’approvisionnement.' : 'stops that production chain and adds the item to the supply list.'}</li>
          <li>• ${fr ? 'Le plan regroupe les besoins, calcule des lots complets et ordonne les étapes. Les surplus et coproduits sont affichés ; les coproduits ne sont pas déduits.' : 'The plan combines requirements, rounds whole batches and orders the stages. Surplus and byproducts are shown; byproducts are not deducted.'}</li>
          <li>• ${fr ? 'Copiez la mission sur Discord ou exportez-la en .txt. Le profil et la mission sont sauvegardés séparément et partageables en JSON.' : 'Copy the mission to Discord or export .txt. Profiles and missions are saved separately and can be shared as JSON.'}</li>
          <li>• ${fr ? 'Le carburant de production électrique, la maintenance et les trajets sont exclus. Une recette enregistrée qui change doit être choisie à nouveau.' : 'Power generation fuel, maintenance and transport are excluded. Changed saved recipes need to be selected again.'}</li>
        </ul>${shortcuts}</div>`;
    }

    if (this.helpTopic === 'stockpile') {
      return `
        <div class="space-y-3 text-sm">
          <div>
            <h3 class="font-semibold text-gray-200 mb-2">📦 ${fr ? 'Stocks et transports' : 'Stock and transport'}</h3>
            <ol class="space-y-2 text-gray-400">
              <li><span class="text-blue-400 font-semibold">1.</span> ${fr ? 'Ouvrez Load Stockpile CSV, collez les relevés successifs (Ctrl+V) ou ajoutez plusieurs fichiers. Vérifiez les rôles par dépôt, puis importez le lot. Les doublons et relevés anciens sont signalés.' : 'Open Load Stockpile CSV, paste successive exports (Ctrl+V) or add several files. Check each depot’s role, then import the batch. Duplicates and older snapshots are flagged.'}</li>
              <li><span class="text-blue-400 font-semibold">2.</span> ${fr ? 'Les sources affichent tous les dépôts, les noms des stockpiles et la date du relevé le plus ancien. Cliquez sur un dépôt ou sur Manage pour modifier son nom, son rôle Backline / Main / Front ou les relevés inclus.' : 'Sources show every depot, its stockpile names and its oldest recorded snapshot date. Click a depot or Manage to edit its name, Backline / Main / Front role, or included snapshots.'}</li>
              <li class="space-y-1">
                <p><span class="text-blue-400 font-semibold">3.</span> <span class="text-gray-200">Production needs</span> ${fr ? 'compare le stock compté aux objectifs du template. Ouvrez Generate Todolist pour préparer les commandes détaillées dans MPF et Factory, ou le briefing Raffinerie et Usine dans Farm / Prod.' : 'compares counted stock with the template targets. Open Generate Todolist for detailed orders in MPF and Factory, or a Refinery and Factory briefing in Farm / Prod.'}</p>
                <p>${fr ? 'Dans Farm / Prod, vérifiez les dépôts comptés et ceux affichés sur Discord. Recherchez les articles, ajustez les priorités et utilisez MPF overrides pour ajouter une consigne ciblée. Le brouillon reste disponible pendant la session.' : 'In Farm / Prod, review the depots counted and the depots shown in Discord. Search for items, adjust priorities, and use MPF overrides to add specific instructions. The draft stays available during the session.'}</p>
                <p>${fr ? 'La liste Factory standard arrondit aux commandes de quatre caisses. Le plan Farm / Prod ajuste la dernière commande au besoin restant. Modifiez le titre et utilisez Copy Discord text pour copier l’onglet actif.' : 'The standard Factory list rounds up to four-crate orders. Farm / Prod sizes the last order to the remaining need. Edit the title and use Copy Discord text to copy the active tab.'}</p>
              </li>
              <li><span class="text-blue-400 font-semibold">4.</span> <span class="text-gray-200">Transport planning</span> ${fr ? 'compare les dépôts au Main. Les filtres et la readiness utilisent ses objectifs.' : 'compares depots against the Main depot. Filters and readiness use its targets.'}</li>
              <li><span class="text-blue-400 font-semibold">5.</span> <span class="text-gray-200">Prepare transport</span> ${fr ? ': choisissez chaque route, planifiez-la automatiquement ou saisissez la quantité totale à transporter. Max prend le stock restant ; Fit couvre le manque à destination. Le nombre de véhicules est calculé automatiquement. Ajoutez le chargement. Les routes précédentes restent dans la même liste.' : ': choose each route, plan it automatically or enter the total quantity to transport. Max selects remaining stock; Fit covers the destination shortage. Vehicle count scales automatically. Add the load. Previous routes remain in the same list.'}</li>
            </ol>
          </div>
          <p class="text-xs text-gray-400">${fr ? 'Le plan de transport et ses notes restent disponibles après fermeture pendant cette session. Si les stocks ou objectifs changent, les réservations sont retirées avec un message ; les notes sont conservées. Recharger la page efface ce brouillon.' : 'The transport plan and notes remain available after closing during this session. Changed stocks or targets remove stale reservations with an explanation, retaining notes. Reloading clears this draft.'}</p>
          <p class="text-xs text-gray-400">${fr ? 'Clear, à côté de Copy list, vide toutes les routes, les quantités en cours et les notes. Undo Clear les restaure jusqu’à la prochaine modification du plan. La confirmation est réglable dans Settings & data → Prepare transport.' : 'Clear, beside Copy list, empties all routes, draft quantities and notes. Undo Clear restores them until the next edit to the plan. Manage its confirmation in Settings & data → Prepare transport.'}</p>
          <p data-transport-scope-help class="text-xs text-gray-400">${fr ? 'Le transport couvre le ravitaillement des dépôts : produits finis, y compris les munitions de facility, matières classiques et carburants. Les ressources industrielles et en vrac restent dans Facilities. Sans objectif, seuls les stocks positifs apparaissent ; les objectifs exclus sont signalés.' : 'Transport covers depot replenishment: finished goods, including facility ammunition, standard materials and fuels. Industrial and bulk resources belong in Facilities. Supplies without targets appear only with positive stock; excluded template objectives are flagged.'}</p>
          <p class="rounded border border-amber-800/60 bg-amber-950/20 px-3 py-2 text-xs text-amber-300">${fr ? 'La jauge et la liste partagent le même remplissage : jusqu’à 60 caisses de types différents par conteneur. Les quantités précèdent les noms et décrivent un seul chargement, en caisses (en unités pour les véhicules assemblés). Le facteur (xN) répète les chargements identiques ; les véhicules et conteneurs incomplets restent distincts. Les dépôts Front restent exclus des totaux calculés.' : 'The meter and list share the same packing: up to 60 crates of mixed item types per container. Quantities precede names and describe one load, in crates (units for assembled shippables). The (xN) factor repeats identical loads; incomplete containers and vehicles remain distinct. Front depots remain excluded from calculated totals.'}</p>
          ${shortcuts}
        </div>
      `;
    }

    if (this.helpTopic === 'todolist') {
      return `
        <div class="space-y-3 text-sm">
          <div>
            <h3 class="font-semibold text-gray-200 mb-2">📋 Production</h3>
            <ul class="text-gray-400 space-y-1.5">
              <li>• <span class="text-gray-200">MPF Todolist</span> ${fr ? 'conserve la liste du régiment et son export Discord. Le catalogue est limité à la MPF.' : 'keeps the regiment list and its Discord export. Its catalogue is MPF-only.'}</li>
              <li>• <span class="text-gray-200">Logi Calculator</span> ${fr ? 'possède un brouillon Factory et un brouillon MPF indépendants, conservés en changeant de bâtiment.' : 'has independent Factory and MPF drafts, retained when switching buildings.'}</li>
              <li>• <span class="text-gray-200">Factory 1 / Factory 2 / MPF</span> ${fr ? 'ouvrent directement leurs productions sauvegardées. Les deux usines gardent leurs assets et quantités indépendants. Clear efface uniquement la production affichée.' : 'open their saved production directly. Both factories keep independent assets and quantities. Clear applies only to the displayed production.'}</li>
              <li>• ${fr ? 'Une Factory vide propose de copier tout le brouillon de l’autre Factory. Les deux productions restent ensuite indépendantes ; Undo annule la copie.' : 'An empty Factory offers to copy the other Factory’s complete draft. Both productions stay independent afterward; Undo reverses the copy.'}</li>
              <li>• <span class="text-gray-200">Load both factories</span> ${fr ? 'cumule les matériaux des deux profils Factory pour une tournée : jusqu’à 8 caisses par catégorie, avec 4 maximum dans chaque usine. Le total et le warning passent en orange si le chargement dépasse les 15 slots du camion.' : 'combines both Factory profiles for one run: up to 8 crates per category, with at most 4 in each factory. The total and warning turn orange when the load exceeds the truck’s 15 slots.'}</li>
              <li>• ${fr ? 'En MPF, une seule ligne par catégorie de production : choisir un autre objet remplace la ligne de cette catégorie.' : 'In MPF, one line per production category: choosing another item replaces that category’s line.'}</li>
              <li>• ${fr ? 'Dans Logi Calculator, choisissez Factory ou MPF, puis glissez une icône ou faites un double-clic dessus.' : 'In Logi Calculator, choose Factory or MPF, then drag or double-click an icon.'}</li>
              <li>• ${fr ? 'Dans MPF Todolist, le compteur × indique le nombre de commandes complètes.' : 'In MPF Todolist, the × counter sets the number of full orders.'}</li>
              <li>• <span class="text-gray-200">Crates − / +</span> ${fr ? 'règle directement les caisses d’une seule queue dans Logi Calculator : Factory 1–4, MPF 3–9 (3–5 pour véhicules et shippables).' : 'directly sets crates for one queue in Logi Calculator: Factory 1–4, MPF 3–9 (3–5 for vehicles and shippables).'}</li>
              <li>• ${fr ? 'Factory accepte plusieurs assets dans une même catégorie, pour un total de 4 caisses maximum. Réduisez une quantité pour ajouter un autre asset. MPF conserve un seul asset par catégorie.' : 'Factory accepts multiple assets in the same category, up to 4 crates total. Reduce a quantity to add another asset. MPF retains one asset per category.'}</li>
              <li>• <span class="text-gray-200">Loading</span> ${fr ? 'autorise le camion pour Factory et MPF ; le flatbed avec conteneur est réservé à la MPF.' : 'allows a truck for Factory and MPF; a flatbed with container is MPF-only.'}</li>
              <li>• <span class="text-gray-200">+ Text</span> ${fr ? 'ajoute une note Markdown Discord dans MPF Todolist.' : 'adds a Discord Markdown note in MPF Todolist.'}</li>
              <li>• <span class="text-gray-200">Load</span> ${fr ? 'importe un export .txt ou un collage d’embed Discord, même sur une seule ligne. Les titres de catégorie et les lettres identifient les commandes ; le reste reste en text blocks. Les commandes barrées redeviennent actives, les notes gardent leur Markdown.' : 'imports a .txt export or pasted Discord embed, even on one line. Category headings and letter markers identify orders; other text stays in text blocks. Crossed-out orders become active again; notes keep their Markdown.'}</li>
              <li>• <span class="text-gray-200">Discord → Copy / .txt</span> ${fr ? 'exporte la todolist. Clear calculator efface uniquement le brouillon du bâtiment affiché.' : 'exports the todolist. Clear calculator clears only the displayed building’s draft.'}</li>
            </ul>
          </div>
          ${shortcuts}
        </div>
      `;
    }

    return `
      <div class="space-y-3 text-sm">
        <div>
          <h3 class="text-sm font-semibold text-gray-300 mb-2">🖱️ ${fr ? 'Mode Template — Actions souris' : 'Template Mode — Mouse Actions'}</h3>
          <ul class="text-gray-400 space-y-1">
            <li>• ${fr ? 'Cliquez sur une icône pour ouvrir son menu compact. « Edit in toolbar » affiche les mêmes réglages dans la barre : quantité, sous-type, non requis ou sur demande.' : 'Click an icon to open its compact menu. “Edit in toolbar” shows the same controls above the template: quantity, subtype, not required or on demand.'}</li>
            <li>• <span class="text-gray-300">${fr ? 'Double-clic' : 'Double-click'}</span> ${fr ? 'sur le canvas → Nouvelle section' : 'on canvas → New section'}</li>
            <li>• <span class="text-gray-300">${fr ? 'Glisser' : 'Drag'}</span> ${fr ? 'une icône vers une section → Ajouter' : 'an icon to a section → Add'}</li>
            <li>• <span class="text-gray-300">${fr ? 'Glisser' : 'Drag'}</span> ${fr ? 'dans la grille → Réorganiser' : 'in grid → Reorder'}</li>
            <li>• <span class="text-gray-300">${fr ? 'Clic droit' : 'Right-click'}</span> ${fr ? "sur une icône → Quantité & sous-type" : 'an icon → Quantity & subtype'}</li>
            <li>• <span class="text-gray-300">${fr ? 'Maintenir Shift' : 'Hold Shift'}</span> ${fr ? 'en déplaçant/redimensionnant une section → Accroche à la grille de 10px' : 'while dragging/resizing a section → Snaps to a 10px grid'}</li>
            <li>• <span class="text-gray-300">PNG preview</span> ${fr ? 'ouvre une fenêtre flottante qui suit vos modifications sans réduire le template. Agrandissez-la ou déplacez-la en glissant sa barre de titre. Le bouton de repli range une petite barre en bas à droite ; cliquez dessus pour retrouver la fenêtre. PNG preview dans l’éditeur réinitialise sa position et sa taille ; Échap la ferme lorsqu’elle a le focus.' : 'opens a floating window that follows your edits without resizing the template. Enlarge it or drag its title bar to move it. Collapse it to a small bar at the bottom right; click it to restore the window. PNG preview in the editor resets its position and size; Escape closes it while focused.'}</li>
            <li>• <span class="text-gray-300">S / M / L</span> ${fr ? 'ajuste la taille des icônes.' : 'adjusts icon size.'}</li>
          </ul>
        </div>
        ${shortcuts}
      </div>
    `;
  }

  private updateScaleButtons(): void {
    if (!this.container) return;
    const currentScale = store.iconScale;
    this.queryAll('.icon-scale-btn').forEach(btn => {
      const scale = btn.getAttribute('data-scale') as IconScale;
      btn.setAttribute('aria-pressed', String(scale === currentScale));
      if (scale === currentScale) {
        btn.className = 'icon-scale-btn px-2 py-1 text-xs rounded transition-colors bg-blue-600 text-white';
      } else {
        btn.className = 'icon-scale-btn px-2 py-1 text-xs rounded transition-colors bg-gray-600 hover:bg-gray-500 text-gray-300';
      }
    });
  }

  private attachEvents(): void {
    if (!this.container) return;

    // Mode toggle
    (Object.keys(WORKSPACE_NAV) as ViewMode[]).forEach(mode => this.query(`#btn-mode-${mode}`)?.addEventListener('click', () => {
      store.setViewMode(mode);
      this.query<HTMLButtonElement>(`#btn-mode-${mode}`)?.focus();
    }));

    const selectWorkspace = (target: 'todolist' | 'run') => {
      store.setProductionWorkspace(target);
      this.query<HTMLButtonElement>(`#tl-workspace-${target}`)?.focus();
    };
    this.queryAll<HTMLButtonElement>('[data-workspace]').forEach(button => {
      button.addEventListener('click', () => selectWorkspace(button.dataset.workspace as 'todolist' | 'run'));
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        selectWorkspace(event.key === 'Home' ? 'todolist' : event.key === 'End' ? 'run' : store.productionWorkspace === 'todolist' ? 'run' : 'todolist');
      });
    });

    // New section
    this.query('#btn-new-section')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('open-section-modal', { detail: { x: 100, y: 100 } }));
    });

    // Add text block (todolist mode)
    this.query('#btn-add-text')?.addEventListener('click', () => {
      const id = store.addTextBlock({ kind: 'top' });
      window.dispatchEvent(new CustomEvent('focus-text-block', { detail: { id } }));
    });

    // Stockpile CSV upload — accumulate files and pastes in one import basket.
    this.query('#btn-load-stockpile')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    });

    // Stockpile CSV clear
    this.query('#btn-clear-csv')?.addEventListener('click', async () => {
      if (await confirmDialog('Clear the loaded stockpile CSV?', { title: 'Clear stockpiles', confirmLabel: 'Clear CSV', variant: 'danger', clearAction: 'stockpile-csv' }) && store.viewMode === 'stockpile') {
        window.dispatchEvent(new CustomEvent('stockpile:clear-csv'));
      }
    });

    // Stockpile template source
    this.query('#btn-tpl-current')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('stockpile:set-tpl-current'));
    });
    this.query('#btn-tpl-official')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('stockpile:set-tpl-official'));
    });
    this.query('#btn-tpl-official-colonial')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('stockpile:set-tpl-official-colonial'));
    });
    this.query('#tpl-upload-toolbar')?.addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      window.dispatchEvent(new CustomEvent('stockpile:load-tpl', { detail: { file } }));
      (e.target as HTMLInputElement).value = '';
    });

    // Stockpile clear template
    this.query('#btn-clear-tpl')?.addEventListener('click', async () => {
      if (await confirmDialog('Clear the loaded template file?', { title: 'Clear comparison template', confirmLabel: 'Clear template', variant: 'danger', clearAction: 'comparison-template' }) && store.viewMode === 'stockpile') {
        window.dispatchEvent(new CustomEvent('stockpile:set-tpl-current'));
      }
    });

    // Icon scale buttons
    this.queryAll('.icon-scale-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const scale = btn.getAttribute('data-scale') as IconScale;
        if (scale) {
          store.setIconScale(scale);
        }
      });
    });
    
    this.query('#btn-help')?.addEventListener('click', () => this.toggleHelpModal(true));
    for (const id of ['btn-close-help', 'btn-help-done']) this.query(`#${id}`)?.addEventListener('click', () => this.toggleHelpModal(false));
    for (const lang of ['en', 'fr'] as const) this.query(`#btn-help-lang-${lang}`)?.addEventListener('click', () => {
      this.helpLang = lang; this.refreshHelpContent();
    });
    this.queryAll<HTMLButtonElement>('[data-help-topic]').forEach(button => button.addEventListener('click', () => {
      this.helpTopic = button.dataset.helpTopic as typeof store.viewMode; this.refreshHelpContent();
    }));

    // Export PNG
    this.query('#btn-export-png')?.addEventListener('click', () => this.exportPng());

    // Export JSON
    this.query('#btn-local-data')?.addEventListener('click', async () => { const { openLocalDataPanel } = await import('./LocalDataPanel'); openLocalDataPanel(); });
    this.query('#btn-undo')?.addEventListener('click', () => undoAction(this.undoScope()));
    this.query('#btn-redo')?.addEventListener('click', () => undoAction(this.undoScope(), true));
    this.query('#fc-open-settings')?.addEventListener('click', () => window.dispatchEvent(new Event('facilities:open-settings')));
    this.query('#fc-open-stock')?.addEventListener('click', () => window.dispatchEvent(new Event('facilities:open-stock')));
    this.query('#btn-export-json')?.addEventListener('click', () => {
      if (store.viewMode === 'facilities') window.dispatchEvent(new CustomEvent('facilities:export-mission'));
      else this.exportJson();
    });

    // Load template (open modal)
    this.query('#btn-load-template')?.addEventListener('click', () => {
      if (store.viewMode === 'facilities') { window.dispatchEvent(new CustomEvent('facilities:import-mission')); return; }
      window.dispatchEvent(new CustomEvent('open-template-load-modal'));
    });

    // Clear
    this.query('#btn-clear')?.addEventListener('click', async () => {
      if (store.viewMode === 'facilities') {
        window.dispatchEvent(new CustomEvent('facilities:clear-mission'));
      } else if (store.viewMode === 'tech') {
        const confirmed = await confirmDialog('Clear recorded research and end simulations for both factions?', {
          title: 'Clear tech research', confirmLabel: 'Clear', variant: 'danger', clearAction: 'tech-research',
        });
        if (confirmed && store.viewMode === 'tech' && !store.clearTech()) {
          showToast('Could not clear Tech research. Please try again.', { type: 'error' });
        }
      } else if (store.viewMode === 'todolist') {
        const isRun = store.productionWorkspace === 'run';
        const source = store.productionRunSource;
        const profile = store.productionRunProfile;
        const building = store.productionRunSource === 'factory' ? `Factory ${store.productionRunProfile}` : 'MPF';
        const confirmed = await confirmDialog(isRun ? `Clear your ${building} calculator draft? Your other calculator profiles and MPF Todolist will stay unchanged.` : 'Clear the entire MPF todolist? Your Logi Calculator drafts will stay unchanged.', { title: isRun ? 'Clear calculator' : 'Clear MPF todolist', confirmLabel: 'Clear', variant: 'danger', clearAction: isRun ? 'calculator' : 'mpf-todolist' });
        if (confirmed && store.viewMode === 'todolist' && store.productionWorkspace === (isRun ? 'run' : 'todolist') && (!isRun || (store.productionRunSource === source && store.productionRunProfile === profile))) {
          if (isRun) store.clearProductionRun(); else store.clearTodoList();
        }
      } else if (store.viewMode === 'template') {
        if (await confirmDialog('Clear the entire template?', { title: 'Clear template', confirmLabel: 'Clear template', variant: 'danger', clearAction: 'template' }) && store.viewMode === 'template') {
          store.clearTemplate();
        }
      }
    });

    // Open todolist load modal (todolist mode only)
    this.query('#btn-tl-load')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('open-tl-load-modal'));
    });

    // Open background modal (template mode only)
    this.query('#btn-background')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('open-background-modal'));
    });
  }
  
  private refreshHelpContent(): void {
    const dialog = this.query<HTMLDialogElement>('#help-modal');
    if (!dialog) return;
    const fr = this.helpLang === 'fr';
    dialog.lang = this.helpLang;
    dialog.querySelector('.work-language')!.setAttribute('aria-label', fr ? 'Langue' : 'Language');
    dialog.querySelector('.help-topics')!.setAttribute('aria-label', fr ? 'Rubriques d’aide' : 'Help topics');
    dialog.querySelector('#help-body')!.setAttribute('aria-label', fr ? 'Guide de l’espace de travail' : 'Workspace guide');
    dialog.querySelector('#help-shortcuts')!.setAttribute('aria-label', fr ? 'Raccourcis clavier' : 'Keyboard shortcuts');
    dialog.querySelector('#help-title')!.textContent = fr ? 'Aide et raccourcis' : 'Help & shortcuts';
    dialog.querySelector('#help-subtitle')!.textContent = fr ? 'Les étapes et repères pour votre espace de travail' : 'Steps and reference for your workspace';
    dialog.querySelector('#btn-close-help')!.setAttribute('aria-label', fr ? 'Fermer l’aide' : 'Close help');
    dialog.querySelector('#btn-help-done')!.textContent = fr ? 'Fermer' : 'Done';
    dialog.querySelector('#help-github')!.textContent = fr ? 'Contribuer sur GitHub ↗' : 'Contribute on GitHub ↗';
    for (const lang of ['en', 'fr']) dialog.querySelector(`#btn-help-lang-${lang}`)!.setAttribute('aria-pressed', String(lang === this.helpLang));
    dialog.querySelectorAll<HTMLButtonElement>('[data-help-topic]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.helpTopic === this.helpTopic)));
    const body = dialog.querySelector<HTMLElement>('#help-body')!;
    body.innerHTML = this.renderHelpBody().replaceAll('<li>• ', '<li>');
    const shortcuts = body.querySelector('[data-help-shortcuts]');
    if (shortcuts) dialog.querySelector('#help-shortcuts')!.replaceChildren(shortcuts);
    body.scrollTop = 0;
    this.helpMovement?.refresh();
  }

  private toggleHelpModal(show: boolean): void {
    if (!show) { this.closeHelpWindow?.(); return; }
    if (this.helpModalVisible) return;
    const dialog = this.query<HTMLDialogElement>('#help-modal');
    if (!dialog) return;
    this.helpTopic = store.viewMode; this.refreshHelpContent();
    dialog.classList.remove('hidden'); this.helpModalVisible = true;
    this.helpMovement = attachModalMovement(dialog);
    this.closeHelpWindow = openWorkDialog(dialog, () => {
      this.helpMovement?.destroy(); this.helpMovement = null;
      this.helpModalVisible = false; this.closeHelpWindow = null; dialog.classList.add('hidden');
      this.query<HTMLButtonElement>('#btn-help')?.focus({ preventScroll: true });
    });
    this.helpMovement.refresh();
  }

  private setupKeyboardShortcuts(): void {
    document.addEventListener('keydown', (e) => {
      // Ignorer si on est dans un input/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !document.querySelector('dialog[open]') && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        undoAction(this.undoScope(), e.key.toLowerCase() === 'y' || e.shiftKey);
        return;
      }
      
      // Escape pour fermer le modal d'aide
      if (e.key === 'Escape' && this.helpModalVisible) {
        this.toggleHelpModal(false);
        return;
      }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && this.helpModalVisible) {
        e.preventDefault(); this.toggleHelpModal(false); return;
      }
      
      if (document.querySelector('dialog[open]')) {
        if ((e.ctrlKey || e.metaKey) && ['s', 'o', 'e', 'z', 'y'].includes(e.key.toLowerCase())) e.preventDefault();
        return;
      }

      // Ctrl/Cmd + S : Sauvegarder (Export JSON)
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (store.viewMode === 'facilities') { window.dispatchEvent(new CustomEvent('facilities:export-mission')); return; }
        this.exportJson();
        return;
      }
      
      // Ctrl/Cmd + O : Ouvrir (Import JSON)
      if ((e.ctrlKey || e.metaKey) && e.key === 'o') {
        e.preventDefault();
        if (store.viewMode === 'facilities') { window.dispatchEvent(new CustomEvent('facilities:import-mission')); return; }
        this.triggerImport();
        return;
      }
      
      // Ctrl/Cmd + E : Exporter PNG
      if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
        e.preventDefault();
        this.exportPng();
        return;
      }
      
      // ? pour afficher l'aide
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        this.toggleHelpModal(!this.helpModalVisible);
        return;
      }
    });
  }
  
  private triggerImport(): void {
    window.dispatchEvent(new CustomEvent('open-template-load-modal'));
  }

  private async exportPng(): Promise<void> {
    if (this.isExportingPng) return;
    const canvas = document.getElementById('template-canvas');
    if (!canvas) return;

    const btn = this.query('#btn-export-png') as HTMLButtonElement | null;
    const originalBtnHtml = btn?.innerHTML ?? '';
    this.isExportingPng = true;
    if (btn) {
      btn.disabled = true;
      btn.classList.add('opacity-70', 'cursor-wait');
      btn.innerHTML = `
        <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
        </svg>
        Exporting…
      `;
    }

    try {
      const result = await captureTemplate(canvas, 1);

      const link = document.createElement('a');
      link.download = 'template.png';
      link.href = result.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Export PNG failed:', err);
      if (err instanceof DOMException && err.name === 'SecurityError') {
        alert(
          "PNG export failed: the background image is hosted on another site that "
          + "blocks cross-origin access (CORS). Use a preset or upload the image instead."
        );
      } else {
        alert('PNG export failed');
      }
    } finally {
      this.isExportingPng = false;
      if (btn) {
        btn.disabled = false;
        btn.classList.remove('opacity-70', 'cursor-wait');
        btn.innerHTML = originalBtnHtml;
      }
    }
  }

  private exportJson(): void {
    const json = store.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const link = document.createElement('a');
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    link.download = `template_${dd}${mm}${yyyy}.json`;
    link.href = URL.createObjectURL(blob);
    link.click();
    URL.revokeObjectURL(link.href);
  }
}
