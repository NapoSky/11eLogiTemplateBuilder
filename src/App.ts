import { readRoute, route } from './services/routes';
import { LearningView } from './components/LearningView';
import { store } from './store';
import { IconSidebar } from './components/IconSidebar';
import { Canvas } from './components/Canvas';
import { Toolbar } from './components/Toolbar';
import { SectionModal } from './components/SectionModal';
import { IconContextMenu } from './components/IconContextMenu';
import { PreviewPanel } from './components/PreviewPanel';
import { TodoListView } from './components/TodoListView';
import { TodoListLoadModal } from './components/TodoListLoadModal';
import { BackgroundModal } from './components/BackgroundModal';
import { TemplateLoadModal } from './components/TemplateLoadModal';
import { StockpileView } from './components/StockpileView';
import { FacilitiesView } from './components/FacilitiesView';
import { TechView } from './components/TechView';
import { TECH_STORAGE_KEY } from './services/techTracking';
import { loadIcons, loadSubtypes } from './services/iconLoader';
import { loadMpfData } from './services/mpfDataLoader';
import { loadItemData } from './services/itemDataLoader';
import { loadBackgroundPresets } from './services/backgroundLoader';
import { ViewMode } from './types';

export class App {
  private container: HTMLElement | null = null;
  private sidebar: IconSidebar;
  private canvas: Canvas;
  private todolistView: TodoListView;
  private stockpileView: StockpileView;
  private facilitiesView: FacilitiesView;
  private learningView = new LearningView();
  private techView = new TechView();
  private toolbar: Toolbar;
  private modal: SectionModal;
  private todolistLoadModal: TodoListLoadModal;
  private backgroundModal: BackgroundModal;
  private templateLoadModal: TemplateLoadModal;
  private contextMenu: IconContextMenu;
  private previewPanel: PreviewPanel;
  private currentMode: ViewMode = 'template';

  constructor() {
    this.sidebar = new IconSidebar();
    this.canvas = new Canvas();
    this.todolistView = new TodoListView();
    this.stockpileView = new StockpileView();
    this.facilitiesView = new FacilitiesView();
    this.toolbar = new Toolbar();
    this.modal = new SectionModal();
    this.todolistLoadModal = new TodoListLoadModal();
    this.backgroundModal = new BackgroundModal();
    this.templateLoadModal = new TemplateLoadModal();
    this.contextMenu = new IconContextMenu();
    this.previewPanel = new PreviewPanel();
  }

  async mount(container: HTMLElement): Promise<void> {
    this.container = container;

    // Load icons, subtypes and MPF data in parallel
    const [icons, subtypes, mpfData, bgPresets, itemData] = await Promise.all([
      loadIcons(),
      loadSubtypes(),
      loadMpfData(),
      loadBackgroundPresets(),
      loadItemData(),
    ]);
    store.setIcons(icons);
    store.setSubtypes(subtypes);
    store.setMpfData(mpfData);
    store.setItemData(itemData);
    store.setBackgroundPresets(bgPresets);

    // Load saved template + todolist + viewMode
    store.load();
    const initial = readRoute(location.hash);
    if (initial.mode) store.setViewMode(initial.mode);
    else history.replaceState(null, '', route(store.viewMode));
    window.addEventListener('storage', event => {
      if (event.key === TECH_STORAGE_KEY || event.key === null) store.restoreTech(event.newValue);
    });

    // Build layout
    this.container.className = 'app-shell h-screen flex flex-col bg-gray-900 text-white overflow-hidden';
    this.container.innerHTML = `
      <header id="toolbar" class="shrink-0"></header>
      <main class="flex flex-1 min-h-0 overflow-hidden">
        <aside id="sidebar" class="w-72 shrink-0 border-r border-gray-700 overflow-hidden flex flex-col"></aside>
        <div id="workspace-column" class="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
          <header id="workspace-toolbar" class="shrink-0"></header>
          <div id="main-view" class="flex-1 min-w-0 min-h-0 overflow-hidden relative"></div>
        </div>
      </main>
      <div id="modal-container"></div>
      <div id="tl-load-modal-container"></div>
      <div id="bg-modal-container"></div>
      <div id="tpl-load-modal-container"></div>
      <div id="context-menu-container"></div>
      <div id="preview-panel-container"></div>
    `;

    // Mount persistent components
    this.toolbar.mount(this.container.querySelector('#toolbar')!, this.container.querySelector('#workspace-toolbar')!);
    this.sidebar.mount(this.container.querySelector('#sidebar')!);
    this.modal.mount(this.container.querySelector('#modal-container')!);
    this.todolistLoadModal.mount(this.container.querySelector('#tl-load-modal-container')!);
    this.backgroundModal.mount(this.container.querySelector('#bg-modal-container')!);
    this.templateLoadModal.mount(this.container.querySelector('#tpl-load-modal-container')!);
    this.contextMenu.mount(this.container.querySelector('#context-menu-container')!);
    this.previewPanel.mount(this.container.querySelector('#preview-panel-container')!);

    // Mount the right view based on initial mode
    this.mountView(null); // null = no previous view to unmount

    // Re-mount when viewMode changes
    this.currentMode = store.viewMode;
    window.addEventListener('popstate', () => {
      const mode = readRoute(location.hash).mode ?? 'template';
      if (mode !== store.viewMode) store.setViewMode(mode);
      else if (mode === 'learning') this.mountView(null);
    });
    store.subscribe(() => {
      if (store.viewMode !== this.currentMode) {
        const previous = this.currentMode;
        this.currentMode = store.viewMode;
        if (readRoute(location.hash).mode !== store.viewMode) {
          history.pushState(null, '', route(store.viewMode));
        }
        this.mountView(previous);
      }
    });
  }

  private mountView(previous: ViewMode | null): void {
    const mainView = this.container?.querySelector('#main-view') as HTMLElement | null;
    const sidebar  = this.container?.querySelector('#sidebar')   as HTMLElement | null;
    if (!mainView) return;
    this.container?.classList.toggle('production-planner', store.viewMode === 'todolist');
    this.container?.classList.toggle('facilities-planner', store.viewMode === 'facilities');

    // Unmount previous view cleanly
    if (previous === 'todolist') {
      this.todolistView.unmount();
    } else if (previous === 'template') {
      this.canvas.destroy();
    } else if (previous === 'stockpile') {
      this.stockpileView.unmount();
    } else if (previous === 'facilities') {
      this.facilitiesView.unmount();
    } else if (previous === 'tech') {
      this.techView.unmount();
    }

    mainView.innerHTML = '';
    mainView.className = 'flex-1 min-w-0 min-h-0 overflow-hidden relative';

    // Sidebar is only useful in template / todolist modes
    if (sidebar) {
      sidebar.style.display = store.viewMode === 'template' || store.viewMode === 'todolist' ? '' : 'none';
    }

    if (store.viewMode === 'todolist') {
      this.todolistView.mount(mainView);
    } else if (store.viewMode === 'stockpile') {
      this.stockpileView.mount(mainView);
    } else if (store.viewMode === 'facilities') {
      this.facilitiesView.mount(mainView);
    } else if (store.viewMode === 'tech') {
      this.techView.mount(mainView);
    } else if (store.viewMode === 'learning') {
      this.learningView.mount(mainView, readRoute(location.hash).guide);
    } else {
      this.canvas.mount(mainView);
    }
  }
}
