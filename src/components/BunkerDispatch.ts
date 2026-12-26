import { image } from '../data/learningFigures';
import { bindDrag } from './PracticeDrag';

export function mountBunkers(host: HTMLElement, fr: boolean, draft: number[], onChange: () => void) {
  const t = (en: string, french: string) => fr ? french : en;
  const calls = [
    {
      name: 'Alpha',
      situation: t('Under fire. Six shirts left and the walls need repairs.', 'Sous les tirs. Il reste six shirts et les murs sont endommagés.'),
      cargo: t('8 shirts · 5 Bmats · 2 bandages', '8 shirts · 5 Bmats · 2 bandages'),
      served: t('Reinforcements can respawn and repair the bunker.', 'Les renforts peuvent réapparaître et réparer le bunker.'),
      waiting: t('Six respawns left under fire. The defenders could lose their spawn before the next run.', 'Six réapparitions sous les tirs. Les défenseurs risquent de perdre leur point de réapparition avant la prochaine rotation.'),
    },
    {
      name: 'Bravo',
      situation: t('Quiet sector. Enough rifles and ammo for two more runs. First to call.', 'Secteur calme. Assez de fusils et de munitions pour tenir deux rotations. Premier à avoir appelé.'),
      cargo: t('4 rifles · 8 ammo · 3 Bmats', '4 fusils · 8 de 7,62 mm · 3 Bmats'),
      served: t('More weapons in reserve, but an urgent delivery has to wait.', 'Le stock d’armes augmente, mais une livraison urgente doit attendre.'),
      waiting: t('Stock covers the delay. Radio Bravo and check again before the next run.', 'Le stock couvre le délai. Préviens Bravo et refais le point avant la prochaine rotation.'),
    },
    {
      name: 'Charlie',
      situation: t('Enemy tanks approaching. No anti-tank weapons left. Infantry ready to intercept.', 'Des blindés approchent. Plus aucune arme antichar en stock. L’infanterie est prête à intervenir.'),
      cargo: t('5 stickies · 5 flasks · 5 Bmats', '5 stickies · 5 flasks · 5 Bmats'),
      served: t('Infantry can now fight the tanks at close range.', 'Les fantassins peuvent maintenant engager les blindés à courte portée.'),
      waiting: t('The infantry has nothing to stop the approaching tanks.', 'Les fantassins n’ont rien pour arrêter les blindés qui approchent.'),
    },
  ];
  const truck = t('Truck', 'Camion');
  host.innerHTML = `<h3>${t('Who gets the first two deliveries?', 'Quels bunkers servir en premier ?')}</h3>
    <p class="run-hint">${t('Drag each truck to a different bunker, or select a truck then a bunker. The depot loads the requested 15 crates automatically.', 'Glisse chaque camion vers un bunker différent, ou sélectionne un camion puis un bunker. Le dépôt charge automatiquement les 15 caisses demandées.')}</p>
    <div class="priority-trucks">${[0,1].map(i => `<button data-drag="${i}">${image('truck')}${truck} ${i+1}<strong></strong></button>`).join('')}</div>
    <div class="priority-calls">${calls.map((call,i) => `<button data-slot="${i}"><strong>${call.name}</strong>${call.situation}<span>${t('Crates','Caisses')} · ${call.cargo}</span><b></b></button>`).join('')}</div>
    <p class="priority-summary" aria-live="polite"></p>
    <div class="practice-controls"><button class="check-plan">${t('Check priorities','Vérifier mes priorités')}</button></div>
    <p role="status"></p>`;
  const trucks = host.querySelectorAll<HTMLButtonElement>('[data-drag]');
  const bunkers = host.querySelectorAll<HTMLButtonElement>('[data-slot]');
  const summary = host.querySelector<HTMLElement>('.priority-summary')!;
  const check = host.querySelector<HTMLButtonElement>('.check-plan')!;
  const report = host.querySelector<HTMLElement>('[role=status]')!;
  let selected = draft[0] === undefined ? 0 : 1;
  function paint() {
    trucks.forEach((button,i) => {
      button.setAttribute('aria-pressed',String(selected === i));
      button.querySelector('strong')!.textContent = calls[draft[i]]?.name ?? t('At depot','Au dépôt');
    });
    bunkers.forEach((button,i) => {
      const driver = draft.indexOf(i);
      button.setAttribute('aria-pressed',String(driver >= 0));
      button.querySelector('b')!.textContent = driver < 0 ? t('No truck','Aucun camion') : `${truck} ${driver+1} · 15/15`;
    });
    check.disabled = draft[0] === undefined || draft[1] === undefined;
    const waiting = calls.filter((_,i) => !draft.includes(i)).map(c => c.name);
    summary.textContent = check.disabled ? t('Choose a destination for truck ', 'Choisis la destination du camion ') + (selected+1)
      : t('Next run · ', 'Prochaine rotation · ') + waiting.join(', ');
  }
  function assign(driver: number, destination: number) {
    const other = 1-driver;
    if (draft[other] === destination) draft[other] = draft[driver];
    draft[driver] = destination;
    selected = other;
    delete host.dataset.result;
    report.textContent = '';
    paint();
    onChange();
  }
  bindDrag(host,(source,slot) => assign(Number(source.dataset.drag),slot));
  trucks.forEach((button,i) => button.onclick = () => { selected = i; paint(); });
  bunkers.forEach((button,i) => button.onclick = () => assign(selected,i));
  check.onclick = () => {
    const right = !draft.includes(1);
    host.dataset.result = right ? 'correct' : 'retry';
    report.innerHTML = calls.map((call,i) => `<strong>${call.name}</strong> · ${draft.includes(i) ? call.served : call.waiting}`).join('<br>');
    onChange();
  };
  paint();
}
