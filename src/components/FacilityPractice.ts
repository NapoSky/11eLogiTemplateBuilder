import { image, type Icon } from '../data/learningFigures';

export type FacilityId = 'msup' | 'ammo' | 'ikf';

type Control = [string, number, number];
type Exercise = {
  icon: Icon;
  title: string;
  brief: string;
  recipe: string;
  controls: Control[];
  report: (a:number, b:number) => string[];
  check: (a:number, b:number) => string;
  success: string;
};

function exercise(id: FacilityId, fr: boolean): Exercise {
  const t = (en:string, french:string) => fr ? french : en;
  switch (id) {
    case 'msup': return {
      icon: 'msup', title: t('Supply the maintenance tunnel', 'Approvisionner le Maintenance Tunnel'),
      brief: t('The driver needs exactly 200 Msupps. There are 100 ready to collect and 900 Salvage in the factory. Choose how many cycles to run and where to unload.',
        'Le chauffeur doit livrer exactement 200 Msupps. Il y en a déjà 100 à retirer et la facility contient 900 Salvage. Règle le nombre de cycles et choisis où décharger.'),
      recipe: '150 Salvage → 20 Msupps · 40 s · 3 MW',
      controls: [[t('Cycles to run','Cycles à lancer'),1,6]],
      report: n => [t('Available','Disponibles')+' · '+(100+20*n)+' / 200 Msupps', 'Salvage · '+150*n+' / 900', t('Time','Durée')+' · '+40*n+' / 240 s'],
      check: n => n<5 ? t('Include the 100 ready to collect. Each cycle adds 20 Msupps.','Compte les 100 Msupps déjà disponibles. Chaque cycle en ajoute 20.')
        : n>5 ? t('The extra cycle uses Salvage needed by the next shift. Stop at 200.','Le cycle en trop consomme le Salvage de la relève. Arrête-toi à 200.') : '',
      success: t('The tunnel gets 200 Msupps with 40 seconds to spare.','Le tunnel reçoit 200 Msupps avec 40 secondes de marge.'),
    };
    case 'ammo': return {
      icon: 'shell', title: t('Restart the 120 mm line','Relancer la ligne de 120 mm'),
      brief: t('Plan 60 cycles at 4 MW. The factory holds 80 CM and 60 HEmats. Your truck brings exactly 100 units from the reserve. Split that load between the two inputs.',
        'Prépare 60 cycles à 4 MW. La facility contient 80 CM et 60 HEmats. Le camion apporte exactement 100 unités de la réserve. Répartis-les entre les deux matériaux.'),
      recipe: t('One cycle · 2 CM + 2 HEmats · 25 s','Un cycle · 2 CM + 2 HEmats · 25 s'),
      controls: [[t('CM to bring','CM à apporter'),10,100],[t('HEmats to bring','HEmats à apporter'),10,100]],
      report: (c,h) => [t('Load','Chargement')+' · '+(c+h)+' / 100', 'CM · '+(80+c)+' / 120', 'HEmats · '+(60+h)+' / 120', 'Cycles · '+Math.min((80+c)/2,(60+h)/2)+' / 60'],
      check: (c,h) => c+h!==100 ? t('The transfer order covers exactly 100 units. Check the combined load.','Le transfert porte sur 100 unités au total. Vérifie la somme des deux quantités.')
        : h<60 ? t('HEmats will run out first. Swap some CM for HEmats.','Les HEmats manqueront en premier. Remplace une partie des CM par des HEmats.')
        : c<40 ? t('CM will run out first. Swap some HEmats for CM.','Les CM manqueront en premier. Remplace une partie des HEmats par des CM.') : '',
      success: t('Both inputs cover 60 cycles, or 25 minutes of fire support production.','Les deux stocks couvrent 60 cycles, soit 25 minutes de production.'),
    };
    case 'ikf': return {
      icon: 'crate', title: t('Make room for uniforms','Faire de la place pour les uniformes'),
      brief: t('The IKF holds 990 of 1,000 uniform crates. It has 330 CM and 12 MW. Remove as few crates as possible before starting all three batches. No pickups during production.',
        'L’IKF contient 990 caisses d’uniformes sur 1 000. Tu disposes de 330 CM et de 12 MW. Retire le minimum de caisses avant de lancer les trois lots. Aucun retrait pendant la production.'),
      recipe: t('110 CM → 10 crates of 15 uniforms · 2 min 15 s','110 CM → 10 caisses de 15 uniformes · 2 min 15 s'),
      controls: [[t('Crates to remove','Caisses à retirer'),5,50],[t('Batches','Lots à lancer'),1,4]],
      report: (r,n) => ['CM · '+110*n+' / 330', t('After production','Après production')+' · '+(990-r+10*n)+' / 1 000', t('New uniforms','Uniformes produits')+' · '+150*n],
      check: (r,n) => n!==3 ? t('The order is for three batches. One more would exceed available CM.','L’infanterie attend trois lots. Un quatrième dépasserait le stock de CM.')
        : r<20 ? t('The output will overflow. Each batch needs ten free crate slots.','La sortie va saturer. Il faut dix places libres par lot.')
        : r>20 ? t('You freed more space than necessary. Ten slots were already free.','Tu as retiré trop de caisses. Dix places étaient déjà libres.') : '',
      success: t('450 new uniforms. Arrange the next pickup before restarting the line.','450 uniformes produits. Prévois un nouveau retrait avant de relancer la ligne.'),
    };
  }
}

export function mountFacility(host: HTMLElement, id: FacilityId, fr: boolean, draft: number[], onChange: () => void) {
  const task = exercise(id,fr);
  const destinations = ['Storage Depot','Maintenance Tunnel','Factory'];
  host.classList.add('facility-lab');
  host.innerHTML = `<h3>${image(task.icon)}${task.title}</h3><p>${task.brief}</p>
    <strong>${task.recipe}</strong>
    ${task.controls.map(([label,step,max],i)=>`<label>${label}
      <input type="range" min="0" max="${max}" step="${step}" value="${draft[i] ?? 0}">
      <b></b></label>`).join('')}
    <div class="lab-report"></div>
    ${id==='msup' ? `<fieldset><legend>${fr?'Point de livraison':'Delivery point'}</legend>
      ${destinations.map((name,i)=>`<label><input type="radio" name="unload" value="${i}" ${draft[1]===i?'checked':''}> ${name}</label>`).join('')}</fieldset>` : ''}
    <div class="practice-controls"><button class="check-plan">${fr?'Valider le plan':'Check plan'}</button>
    <button class="reset-plan">${fr?'Recommencer':'Reset'}</button></div><p role="status"></p>`;
  const sliders = [...host.querySelectorAll<HTMLInputElement>('input[type=range]')];
  const status = host.querySelector<HTMLElement>('[role=status]')!;
  const update = () => {
    sliders.forEach((slider,i) => {
      draft[i] = slider.valueAsNumber;
      slider.nextElementSibling!.textContent = slider.value;
    });
    host.querySelector('.lab-report')!.innerHTML = task.report(draft[0],draft[1]).map(s=>`<span>${s}</span>`).join('');
    status.textContent = '';
    delete host.dataset.result;
    onChange();
  };
  host.oninput = () => {
    const radio = host.querySelector<HTMLInputElement>('input:checked');
    if (radio) draft[1] = Number(radio.value);
    update();
  };
  host.querySelector<HTMLButtonElement>('.reset-plan')!.onclick = () => {
    draft.length = 0;
    mountFacility(host,id,fr,draft,onChange);
  };
  host.querySelector<HTMLButtonElement>('.check-plan')!.onclick = () => {
    let error = task.check(draft[0],draft[1]);
    if (!error && id==='msup' && draft[1]!==1) error = fr
      ? 'Livre directement au Maintenance Tunnel pour que les structures consomment les Msupps.'
      : 'Unload at the Maintenance Tunnel so structures can use the Msupps.';
    host.dataset.result = error ? 'retry' : 'correct';
    status.className = error ? 'mission-error' : 'lab-success';
    status.textContent = error || task.success;
    onChange();
  };
  update();
}
