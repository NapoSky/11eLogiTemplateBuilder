import { bindChoices } from './LearningMissions';
import { bindDrag } from './PracticeDrag';
import { image } from '../data/learningFigures';
import { route } from '../services/routes';
import { squadPhoto, type Operation } from './LogiCampaign';

export function mountOperation(host: HTMLElement, id: Operation, fr: boolean, draft: number[], clear: () => void) {
  const t = (en: string, french: string) => fr ? french : en;
  const back = id === 'backline';
  // Backline planning uses ten-crate batches. The next mission allocates individual crates.
  const batch = back ? 10 : 1;
  const lines = back ? [
    ['shirts','Shirts',120,90,20,0],
    ['bmat','Bmats',200,160,0,0],
    ['rifle','Loughcaster',60,30,30,0],
    ['ammo',t('7.62 mm','7,62 mm'),100,100,0,0],
  ] as const : [
    ['shirts','Shirts',8,5,2,6],
    ['bmat','Bmats',6,2,0,5],
    ['rifle','Loughcaster',4,2,2,1],
    ['ammo',t('7.62 mm','7,62 mm'),4,4,0,1],
  ] as const;
  const value = (i: number) => draft[i] ?? 0;
  const total = () => lines.reduce((n,_,i) => n + value(i),0);
  const choice = (i: number, title: string, options: string[]) =>
    `<div class="op-question"><h3>${title}</h3><div class="run-options" data-question="${i}">${options.map((option,k) =>
      `<button data-row="${i}" data-pick="${k+1}">${option}</button>`).join('')}</div><p role="status"></p></div>`;

  function board() {
    const brief = back
      ? t('The 14:30 import is a snapshot. Targets are the reserve to keep after the next withdrawals. Inbound crates are confirmed. Plan in crates.',
          'Le relevé de 14 h 30 est une photo du dépôt. Les objectifs indiquent la réserve à conserver après les prochains retraits. Les arrivages sont confirmés. Compte en caisses.')
      : t('Op lead · Hold the bridge first. Meet all four minimums, then fill the truck with any of these requested supplies. Leave at least 2 shirts and 1 Bmats crate for the ridge. Its driver arrives at 18:45.',
          'Lead op · Priorité au pont. Couvre les quatre minimums, puis complète le camion avec les fournitures de ton choix dans cette liste. Garde au moins 2 caisses de shirts et 1 de Bmats pour la crête. Son chauffeur arrive à 18 h 45.');
    return `<h3>${back ? t('Production checklist','Todolist de production') : t('Bridge · First run','Pont · Première rotation')}</h3>
      <p>${brief}</p>${back ? intel() : `<p class="run-hint">${t('Drag crates to the truck or click to load. Click a loaded crate to remove it.', 'Glisse les caisses vers le camion ou clique pour charger. Clique sur une caisse chargée pour la retirer.')}</p>`}<div class="op-lines">${lines.map(([icon,name,target,stock,incoming,min],i) =>
        `<section>${back ? image(icon)+'<strong>'+name+'</strong>' : `<button class="op-crate" data-drag data-add="${i}">${image(icon)}${name}</button>`}
        <span>${back ? t('Target','Objectif')+' '+target+' · '+'Import'+' '+stock+' · '+t('Inbound','En route')+' '+incoming
          : t('Released','Alloué')+' '+target+' · '+t('Minimum','Minimum')+' '+min}</span>
        <label>${back ? t('New job','À lancer') : t('Load','Charger')}
          <button data-row="${i}" data-step="-1" aria-label="− ${batch} ${name}">−${back ? 10 : ''}</button>
          <output>${value(i)}</output>
          <button data-row="${i}" data-step="1" aria-label="+ ${batch} ${name}">+${back ? 10 : ''}</button>
        </label><small></small></section>`).join('')}</div>
      <p class="op-count" aria-live="polite"></p>${back ? assignments() : '<div class="op-truck" data-slot="0"></div>'}`;
  }

  function intel() {
    return `<div class="op-intel">
      <p><b>14:55 · ${t('West','Ouest')}</b> ${t('Physical count after a pickup: 70 shirt crates left. Other lines match the import.', 'Comptage après un retrait au dépôt Ouest. Il reste 70 caisses de shirts. Les autres lignes sont à jour.')}</p>
      <p><b>14:58 · Front</b> ${t('Each of the last two shifts sent out 20–30 crates of shirts and 10–20 of ammo across several runs. Expect the same by 18:30. No other withdrawals planned.', 'Sur les deux derniers créneaux, plusieurs rotations ont emporté au total 20 à 30 caisses de shirts et 10 à 20 de munitions par créneau. Même rythme prévu avant 18 h 30. Aucun autre retrait annoncé.')}</p>
      <p><b>15:00 · Tech</b> ${t('40 mm tanks may unlock at 18:20. A tank platoon is waiting, but the timing is unconfirmed. Keep the 7.62 mm line supplied.', 'Les chars de 40 mm pourraient être débloqués à 18 h 20. Un peloton attend, horaire non confirmé. Le besoin en 7,62 mm reste entier.')}</p>
    </div>` +
      choice(9,t('What do you do about the tanks?', 'Que prévois-tu pour les chars ?'),
      [t('Check 40 mm stocks and platoon plans, earmark spare inputs and recheck tech at 18:20 before committing.', 'Vérifier le stock de 40 mm et le besoin du peloton, réserver les matériaux disponibles et refaire le point tech à 18 h 20 avant de lancer.'),
       t('Replace the next 7.62 mm order with 40 mm now.', 'Remplacer la prochaine commande de 7,62 mm par du 40 mm dès maintenant.'),
       t('Wait for a 40 mm deficit in the next import.', 'Attendre un déficit de 40 mm dans le prochain relevé.')]) +
      `<p>${t('Cover at least the low estimate. You can buffer up to the high estimate. Plan in batches of 10 crates. Sam’s factory team can finish 70 crates by 18:30. Mia’s refinery team can prepare 40 crates of Bmats in parallel.',
        'Couvre au moins l’estimation basse. Tu peux sécuriser jusqu’à l’estimation haute. Planifie par lots de 10 caisses. D’ici 18 h 30, l’équipe de Sam peut sortir 70 caisses des usines et celle de Mia préparer 40 caisses de Bmats.')}</p>`;
  }

  function assignments() {
    return `<p>${t('Mia has salvage at the refinery. Sam has Bmats at the factory. Both teams have drivers rotating between their sites and West.',
      'Mia a de la ferraille à la raffinerie. Sam a des Bmats à l’usine. Les chauffeurs des deux équipes assurent les rotations vers le dépôt Ouest.')}</p>` +
      choice(4,t('Shirts · factory slot at 15:05','Shirts · créneau usine à 15 h 05'),['Mia','Sam']) +
      choice(5,t('Bmats · refine and crate','Bmats · raffiner et mettre en caisses'),['Mia','Sam']) +
      choice(10,t('18:20 · Tech confirmed. The platoon needs 60 crates of 40 mm. The depot lists 80, including 50 promised to another platoon. What do you tell the op lead?', '18 h 20 · Tech débloquée. Le peloton demande 60 caisses de 40 mm. Sur les 80 en dépôt, 50 sont promises à un autre peloton. Que dis-tu au lead op ?'),
        [t('Send 60 now and replace the 30 borrowed crates later.', 'J’envoie les 60 et je remplace les 30 empruntées ensuite.'),
         t('Only 30 free. Confirm priority before reallocating. Check production time for the missing 30.', '30 disponibles. Valide la priorité avant réaffectation. Je vérifie le délai pour les 30 manquantes.'),
         t('Launch 60 new crates and leave all 80 untouched.', 'Je relance 60 caisses et je laisse les 80 en dépôt.')]) +
      choice(6,t('18:20 · Mia has submitted her crates. Sam is on the road. Both earlier shipments arrived. Update the checklist.',
        '18 h 20 · Mia a déposé ses caisses. Sam roule encore. Les deux arrivages prévus sont rentrés. Mets la liste à jour.'),
        [t('Close all jobs','Tout clôturer'),t('Keep both jobs open','Garder les deux tâches ouvertes'),t('Close Bmats only','Clôturer seulement les Bmats')]);
  }

  const radio = [
    [t('18:32 · Op lead confirms the bridge stays first. Shirts run out at 18:41. A local driver can cover 10 min from 18:37. South is clear.','18 h 32 · Le lead op maintient la priorité au pont. Rupture de shirts à 18 h 41. Un chauffeur local peut couvrir 10 min dès 18 h 37. Le sud est sûr.'),
     [t('Confirm the local relay and take the southern route now.', 'Confirmer le relais local et partir par le sud immédiatement.'),
      t('Send the relay to the ridge and take the southern route.', 'Envoyer le relais à la crête et prendre le sud.'),
      t('Wait ten minutes for an escort before deciding.', 'Attendre dix minutes une escorte avant de décider.')],1,
     t('The detour alone leaves a five-minute gap. The local relay can cover the bridge until 18:47.', 'Le détour seul laisse cinq minutes de rupture au pont. Le relais local couvre le pont jusqu’à 18 h 47.')],
    [t('18:46 · The bridge confirms all 15 crates. The ridge driver is waiting at West. The direct road is still unsafe. Close the loop.', '18 h 46 · Le pont confirme les 15 caisses. Le chauffeur de la crête attend à l’Ouest. La route directe reste menacée. Termine le compte rendu.'),
     [t('Mark both requests delivered. The ridge supplies were reserved.', 'Clôturer les deux demandes. Les caisses de la crête étaient réservées.'),
      t('Send the second driver over the direct road to save time.', 'Faire passer le second chauffeur par la route directe pour gagner du temps.'),
      t('Confirm bridge delivery to the lead, log the withdrawal, hand off the ridge reserve and warn the driver. Keep the ridge open until receipt.', 'Confirmer le pont au lead, déduire le chargement du stock, transmettre la réserve et l’alerte au chauffeur. Garder la crête ouverte jusqu’à réception.')],3,
     t('A reservation is not a delivery. Pass on the road alert and get confirmation from the ridge.', 'Une réservation ne vaut pas livraison. Transmets l’alerte et attends la confirmation de la crête.')],
  ] as const;

  const rules: Record<number, [number,string]> = {
    4: [2, t('Sam has Bmats at the factory and can start the shirts immediately.', 'Sam a déjà les Bmats à l’usine et peut lancer les shirts immédiatement.')],
    5: [1, t('Mia can refine salvage and crate the Bmats at the refinery.', 'Mia peut raffiner la ferraille et mettre les Bmats en caisses à la raffinerie.')],
    9: [1, t('Prepare for the unlock without betting the current supply on an estimated time.', 'Prépare le déblocage sans sacrifier le ravitaillement actuel pour une date incertaine.')],
    10: [2, t('Fifty crates already have an owner. Distinguish free stock from physical stock before promising a delivery.', 'Cinquante caisses sont déjà engagées. Distingue stock libre et stock physique avant de promettre une livraison.')],
    6: [3, t('Close only jobs received at West. Sam is still driving.', 'Ne clôture que les dépôts confirmés à l’Ouest. Sam roule encore.')],
  };
  radio.forEach(([, ,answer,why],i) => { rules[i+1] = [answer,why]; });

  function render() {
    host.innerHTML = (id === 'reroute' ? radio.slice(0,value(7)+1).map(([title,options],i) =>
      i < value(7) ? `<p>✓ ${options[value(i+1)-1]}</p>` : choice(i+1,title,[...options])).join('') : board()) +
      `<div role="status" class="mission-error"></div><div class="practice-controls"><button class="op-submit check-plan">${id === 'reroute' ? t('Transmit','Transmettre') : back ? t('Validate checklist','Valider la todolist') : t('Seal truck','Valider le chargement')}</button><button class="op-reset">${t('Reset','Réinitialiser')}</button></div>`;
    host.querySelectorAll<HTMLElement>('[data-question]').forEach(group => {
      const row = Number(group.dataset.question);
      const [answer,why] = rules[row];
      bindChoices(group,fr,answer-1,Array.from(group.querySelectorAll('button'), () => why),
        index => { draft[row] = index+1; }, value(row) ? value(row)-1 : undefined);
    });
    if (id !== 'reroute') update();
  }

  function update() {
    host.querySelectorAll('section').forEach((row,i) => {
      const [,,target,stock,incoming,min] = lines[i];
      row.querySelector('output')!.textContent = String(value(i));
      const gap = min-value(i);
      const available = (i === 0 ? 70 : stock) + incoming + value(i);
      const forecast = i === 0 ? `${available-30}–${available-20}`
        : i === 3 ? `${available-20}–${available-10}` : String(available);
      row.querySelector('small')!.textContent = back
        ? t('After withdrawals · ','Après retraits · ') + forecast
        : t('Left at depot ','Reste au dépôt ') + (target-value(i)) + (gap > 0 ? t(' · Missing ',' · Manque ') + gap : ' ✓');
      row.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = !value(i);
      row.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = value(i) >= target || (!back && total() >= 15);
    });
    if (!back) {
      host.querySelector('.op-truck')!.innerHTML = lines.map(([icon,name],i) =>
        `<button data-remove="${i}" aria-label="− ${batch} ${name}">${image(icon)}</button>`.repeat(value(i))).join('') +
        '<span></span>'.repeat(15-total());
    }
    host.querySelector('.op-count')!.textContent = back ? t('Factory','Usine') + ' · ' + (total()-value(1)) + ' / 70   ·   Bmats · ' + value(1) + ' / 40' : t('Truck · ','Camion · ') + total() + ' / 15';
  }

  function validate() {
    if (id === 'reroute') {
      const i = value(7);
      if (!value(i+1)) return t('Select a message.', 'Choisis un message.');
      if (value(i+1) !== radio[i][2]) return radio[i][3];
      draft[7] = i+1;
      return '';
    }
    if (back) {
      if (value(9)!==rules[9][0]) return rules[9][1];
      if (value(0)<50 || value(3)<10) return t('Simulate one more pickup of 20 crates of shirts and 10 of ammo. Does the reserve still hold?', 'Simule encore un retrait de 20 caisses de shirts et 10 de munitions. La réserve tient-elle encore ?');
      if (value(1)!==40 || value(2)!==0) return t('Check confirmed rifles in transit and the separate Bmats target.', 'Revérifie les fusils déjà en route et l’objectif de Bmats.');
      if (total()-value(1)>70) return t('Sam cannot finish all that. Choose where to put the extra buffer.', 'Sam ne finira pas à temps. Choisis où placer la marge supplémentaire.');
      for (const row of [4,5]) if (value(row)!==rules[row][0]) return rules[row][1];
      if (value(10)!==rules[10][0]) return rules[10][1];
      if (value(6)!==rules[6][0]) return rules[6][1];
    } else {
      if (lines.some((line,i) => value(i)<line[5])) return t('Cover every bridge minimum.', 'Couvre chaque minimum du pont.');
      if (value(0)>6 || value(1)>5) return t('Keep 2 shirts and 1 Bmats crate for the ridge.', 'Garde 2 caisses de shirts et 1 de Bmats pour la crête.');
      if (total()!==15) return t('Fill all 15 slots before leaving.', 'Complète les 15 emplacements avant de partir.');
    }
    return '';
  }

  if (id === 'orders') bindDrag(host, source => source.click());
  host.onclick = e => {
    const button = (e.target as Element).closest('button');
    if (!button || button.disabled) return;
    const {row,step,pick,add,remove} = button.dataset;
    if (add !== undefined || remove !== undefined) {
      host.querySelector<HTMLButtonElement>(`[data-row="${add ?? remove}"][data-step="${add !== undefined ? 1 : -1}"]`)?.click();
      return;
    }
    const status = host.querySelector<HTMLElement>('.mission-error')!;
    status.textContent = '';
    if (pick) return;
    if (row !== undefined) {
      draft[+row] = value(+row) + Number(step)*batch;
      if (id !== 'reroute') update();
      return;
    }
    if (button.classList.contains('op-reset')) {
      draft.length = 0;
      render();
      return;
    }
    if (host.dataset.ready !== 'true') {
      status.textContent = t('Confirm your decision first.', 'Valide d’abord ta décision.');
      host.closest('.guide-mission')?.querySelector<HTMLButtonElement>('.run-options button')?.focus();
      return;
    }
    const error = validate();
    if (error) { status.textContent = error; return; }
    if (id === 'reroute' && value(7)<radio.length) {
      render();
      host.querySelector('button')?.focus();
      return;
    }
    host.dataset.result = 'correct';
    clear();
    host.onclick = null;
    host.querySelectorAll('button').forEach(b => b.disabled = true);
    button.parentElement!.remove();
    status.className = 'practice-finish';
    const result = back ? t('18:30 · Sam arrived. The front took 20 crates of shirts and 10 of ammo. Reserve secured. Check consumption again before the next batch.', '18 h 30 · Sam a livré. Le front a pris 20 caisses de shirts et 10 de munitions. Réserve assurée. Revérifie la consommation avant la prochaine série.')
      : id === 'orders' ? t('Truck full. Ridge reserve protected.', 'Camion plein. Réserve de la crête préservée.')
      : t('Bridge supplied. Handoff confirmed. You’re now Squad Lead!', 'Pont ravitaillé, relève assurée. Tu es désormais Squad Lead !');
    const next = back ? 'mission-orders' : id === 'orders' ? 'mission-reroute' : undefined;
    const shirts = value(0)-50;
    const ammo = value(3)-10;
    const debrief = back ? `<p>${t(
      `West now holds ${120+shirts} shirts and ${100+ammo} ammo crates. ${shirts+ammo ? 'Keep the 10 extra crates in reserve.' : 'You used the low estimate. A heavier pickup would have left a shortfall in both lines.'} The lead releases 22 crates for the bridge and ridge.`,
      `Le dépôt Ouest compte maintenant ${120+shirts} caisses de shirts et ${100+ammo} de munitions. ${shirts+ammo ? 'Garde les 10 caisses supplémentaires en sécurité au dépôt.' : 'Tu as visé bas. Une rotation plus gourmande aurait entamé les deux réserves.'} Le lead affecte 22 caisses au pont et à la crête.`)}</p>` : '';
    status.innerHTML = `✓ ${result}${debrief} <a href="${route('learning',next)}">${back ? t('One truck, two calls','Un camion, deux demandes') : next ? t('The road is cut','La route est coupée') : t('Campaign','Campagne')} →</a>${next ? '' : squadPhoto(fr)}`;
    status.scrollIntoView?.({block:'nearest'});
  };
  if (id === 'reroute' && value(7) === radio.length) draft.length = 0;
  render();
}
