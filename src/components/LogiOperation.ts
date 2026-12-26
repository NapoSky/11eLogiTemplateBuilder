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
    ['shirts','Shirts',120,70,20,0],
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
  const shipments = [20,0,0,10];
  const balance = (i: number) => lines[i][3] + lines[i][4] - shipments[i];
  const need = (i: number) => lines[i][2] - balance(i);
  const total = () => lines.reduce((n,_,i) => n + value(i),0);
  const choice = (i: number, title: string, options: string[]) =>
    `<div class="op-question"><h3>${title}</h3><div class="run-options" data-question="${i}">${options.map((option,k) =>
      `<button data-row="${i}" data-pick="${k+1}">${option}</button>`).join('')}</div><p role="status"></p></div>`;

  function board() {
    const brief = back
      ? t('How many more crates could you send without dipping below the depot minimum? Set production in batches of 10. Only crates above the minimum are available for an extra run.',
          'Combien de caisses peux-tu encore envoyer au front sans toucher au stock minimum du dépôt ? Ajuste la production par lots de 10. Seules les caisses au-dessus du minimum sont disponibles pour un départ imprévu.')
      : t('Op lead · Hold the bridge first. Meet all four minimums, then fill the truck with any of these requested supplies. Leave at least 2 shirts and 1 Bmats crate for the ridge. Its driver arrives at 18:45.',
          'Lead op · Priorité au pont. Charge au moins la quantité demandée pour chaque article, puis complète les 15 places avec les caisses disponibles. Garde au moins 2 caisses de shirts et 1 de Bmats pour la crête. Son chauffeur arrive à 18 h 45.');
    return `<h3>${back ? t('Production checklist','Todolist de production') : t('Bridge · First run','Pont · Première rotation')}</h3>
      <p>${brief}</p>${back ? intel() : `<p class="run-hint">${t('Drag crates to the truck or click to load. Click a loaded crate to remove it.', 'Glisse les caisses vers le camion ou clique pour charger. Clique sur une caisse chargée pour la retirer.')}</p>`}<div class="op-lines">${lines.map(([icon,name,target,stock,incoming,min],i) =>
        `<section>${back ? image(icon)+'<strong>'+name+'</strong>' : `<button class="op-crate" data-drag data-add="${i}">${image(icon)}${name}</button>`}
        ${back ? `<dl class="stock-flow">
          <dt>${t('At depot now','Au dépôt')}</dt><dd>${stock}</dd>
          <dt>${t('Inbound','En route vers le dépôt')}</dt><dd>+${incoming}</dd>
          <dt>${t('Promised to front','Promis au front')}</dt><dd>−${shipments[i]}</dd>
          <dt>${t('Before production','Sans production')}</dt><dd>${balance(i)}</dd>
        </dl>` : `<span>${t('Released','Disponible')} ${target} · ${t('Minimum','Demandé au pont')} ${min}</span>`}
        <label>${back ? t('New job','À produire') : t('Load','Charger')}
          <button data-row="${i}" data-step="-1" aria-label="− ${batch} ${name}">−${back ? 10 : ''}</button>
          <output>${value(i)}</output>
          <button data-row="${i}" data-step="1" aria-label="+ ${batch} ${name}">+${back ? 10 : ''}</button>
        </label>${back ? `<dl class="stock-flow">
          <dt>${t('Projected stock','Stock à 18 h 30')}</dt><dd class="projected"></dd>
          <dt>${t('Depot minimum','Minimum à garder')}</dt><dd>${target}</dd>
        </dl>` : ''}<small></small></section>`).join('')}</div>
      <p class="op-count" aria-live="polite"></p>${back ? `<div class="op-buffer">
        <h3>${t('What if the front calls again?', 'Et si le front rappelle ?')}</h3>
        <p>${t('There is no second order yet. Once the minimums are met, Sam can make 10 more crates. Choose which risk to cover. Both plans are valid.', 'Aucune autre livraison n’est prévue. Une fois les minimums atteints, Sam peut produire 10 caisses de plus. Choisis quel risque couvrir. Les deux choix sont valables.')}</p>
        <div class="run-options">
          <button data-buffer="0">${image('shirts')}${t('Heavy losses · 10 extra shirts for respawns','Pertes élevées · 10 caisses de shirts en plus pour les réapparitions')}</button>
          <button data-buffer="3">${image('ammo')}${t('Sustained fire · 10 extra ammo crates','Tirs soutenus · 10 caisses de 7,62 mm en plus pour l’infanterie')}</button>
        </div><p class="buffer-report" role="status"></p>
      </div><div class="practice-controls"><button class="check-plan op-check">${t('Check production','Vérifier ma production')}</button></div>
      <div class="op-verdict" role="status" tabindex="-1"></div>${assignments()}` : '<div class="op-truck" data-slot="0"></div>'}`;
  }

  function intel() {
    return `<div class="op-intel">
      <p><b>${t('Confirmed deliveries','À livrer au front')}</b>${t('Drivers will take 20 crates of shirts and 10 of 7.62 mm from West by 18:30. The earlier convoy is already accounted for.', 'D’ici 18 h 30, les chauffeurs prendront 20 caisses de shirts et 10 de 7,62 mm au dépôt Ouest. Le stock affiché tient déjà compte du premier convoi.')}</p>
      <p><b>${t('Production capacity','Capacité de production')}</b>${t('Sam has Bmats at the factory and can produce 70 crates in total. Mia has salvage at the refinery for 40 crates of Bmats.', 'Sam a de quoi produire 70 caisses au total en usine. À la raffinerie, Mia a assez de ferraille pour préparer 40 caisses de Bmats.')}</p>
      <p><b>${t('Example · 7.62 mm','Exemple · 7,62 mm')}</b>${t('You have 100 crates and must keep 100. Sending 10 leaves 90. Producing 10 restores the minimum, leaving none to spare.', 'Sur les 100 caisses au dépôt, 10 vont partir au front. Il en restera 90. En produire 10 te ramène au minimum de 100, avec zéro caisse de marge.')}</p>
    </div>`;
  }

  function assignments() {
    return `<h3>${t('15:00 · Assign the work','15 h · Répartis les tâches')}</h3>` +
      choice(4,t('Who starts the shirts at the factory?', 'Qui lance les shirts à l’usine ?'),['Mia','Sam']) +
      choice(5,t('Who refines salvage and crates the Bmats?', 'Qui raffine la ferraille et met les Bmats en caisses ?'),['Mia','Sam']) +
      choice(9,t('The tank platoon expects a tech unlock at 18:20. The timing is uncertain. How do you prepare the 40 mm supply?', 'Les chars équipés de canons de 40 mm pourraient être débloqués à 18 h 20. Comment prépares-tu les munitions du peloton ?'),
      [t('Check demand and stock now. Set aside materials until tech is confirmed.', 'Vérifier le besoin et le stock de 40 mm. Garder des matériaux de côté en attendant le déblocage.'),
       t('Replace the next 7.62 mm order with 40 mm to get ahead of the unlock.', 'Remplacer la prochaine commande de 7,62 mm par du 40 mm pour prendre de l’avance.'),
       t('Wait until the next stock report shows a shortage before contacting the platoon.', 'Attendre que le prochain relevé indique un manque de 40 mm avant de contacter le peloton.')]) +
      choice(10,t('18:20 · Tech confirmed. The platoon needs 60 crates of 40 mm. The depot lists 80, including 50 promised to another platoon. What do you tell the op lead?', '18 h 20 · Les chars sont débloqués. Le peloton demande 60 caisses de 40 mm. Sur les 80 en dépôt, 50 sont promises à un autre peloton. Que dis-tu au lead op ?'),
        [t('Send 60 now and replace the 30 borrowed crates later.', 'J’envoie les 60 et je remplace les 30 empruntées ensuite.'),
         t('Only 30 free. Confirm priority before reallocating. Check production time for the missing 30.', 'Je peux en livrer 30. Quel peloton est prioritaire ? Je vérifie quand on peut produire les 30 qui manquent.'),
         t('Launch 60 new crates and leave all 80 untouched.', 'Je relance 60 caisses et je laisse les 80 en dépôt.')]) +
      choice(6,t('18:20 · Mia has submitted her crates. Sam is on the road. Both earlier shipments arrived. Update the checklist.',
        '18 h 20 · Mia a livré les Bmats au dépôt Ouest. Sam est encore en route avec les caisses produites en usine. Quelles tâches peux-tu marquer comme terminées dans la todolist ?'),
        [t('Close all jobs','Tout clôturer'),t('Keep both jobs open','Garder les deux tâches ouvertes'),t('Close Bmats only','Uniquement la livraison des Bmats')]);
  }

  const radio = [
    [t('18:32 · Op lead confirms the bridge stays first. Shirts run out at 18:41. A local driver can cover 10 min from 18:37. South is clear.','18 h 32 · Le lead op maintient la priorité au pont. Au pont, il n’y aura plus de shirts à 18 h 41. Un chauffeur à proximité peut livrer de quoi tenir de 18 h 37 à 18 h 47. La route du sud est dégagée.'),
     [t('Confirm the local relay and take the southern route now.', 'Demander au chauffeur de livrer ses shirts au pont et partir tout de suite par le sud.'),
      t('Send the relay to the ridge and take the southern route.', 'Envoyer le chauffeur à la crête et prendre la route du sud.'),
      t('Wait ten minutes for an escort before deciding.', 'Attendre dix minutes une escorte avant de décider.')],1,
     t('The detour alone leaves a five-minute gap. The local relay can cover the bridge until 18:47.', 'Tu arriveras à 18 h 46, cinq minutes après la dernière shirt. L’autre chauffeur peut ravitailler le pont en attendant ton arrivée.')],
    [t('18:46 · The bridge confirms all 15 crates. The ridge driver is waiting at West. The direct road is still unsafe. Close the loop.', '18 h 46 · Le pont confirme les 15 caisses. Le chauffeur de la crête attend à l’Ouest. La route directe reste menacée. Termine le compte rendu.'),
     [t('Mark both requests delivered. The ridge supplies were reserved.', 'Clôturer les deux demandes. Les caisses de la crête étaient réservées.'),
      t('Send the second driver over the direct road to save time.', 'Faire passer le second chauffeur par la route directe pour gagner du temps.'),
      t('Confirm bridge delivery to the lead, log the withdrawal, hand off the ridge reserve and warn the driver. Keep the ridge open until receipt.', 'Confirmer au lead op que les 15 caisses sont au pont. Mettre le stock à jour et prévenir le second chauffeur du danger. Attendre la confirmation de livraison à la crête avant de clôturer sa demande.')],3,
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
      `<div role="status" class="mission-error"></div><div class="practice-controls"><button class="op-submit check-plan">${id === 'reroute' ? t('Transmit','Transmettre') : back ? t('Complete mission','Valider la mission') : t('Seal truck','Valider le chargement')}</button><button class="op-reset">${t('Reset','Réinitialiser')}</button></div>`;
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
      const forecast = balance(i) + value(i);
      const spare = forecast - target;
      if (back) {
        row.querySelector('.projected')!.textContent = String(forecast);
        row.dataset.balance = spare < 0 ? 'low' : spare === 0 ? 'met' : 'extra';
      }
      row.querySelector('small')!.textContent = back
        ? spare < 0 ? t(`Missing ${-spare} crates`, `Il manque ${-spare} caisses`)
          : spare === 0 ? t('Minimum met · 0 spare', 'Minimum atteint · 0 de marge')
          : t(`Spare · +${spare} crates`, `Marge · +${spare} caisses`)
        : t('Left at depot ','Reste au dépôt ') + (target-value(i)) + (gap > 0 ? t(' · Missing ',' · Manque ') + gap : ' ✓');
      row.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = !value(i);
      row.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = value(i) >= target || (!back && total() >= 15);
    });
    if (back) {
      const ready = lines.every((_,i) => value(i) >= need(i)) && value(1) === need(1) && value(2) === need(2);
      const allocated = total()-value(1);
      const report = host.querySelector<HTMLElement>('.buffer-report')!;
      host.querySelectorAll<HTMLButtonElement>('[data-buffer]').forEach(button => {
        const i = Number(button.dataset.buffer);
        button.disabled = !ready;
        button.setAttribute('aria-pressed',String(ready && allocated === 70 && value(i) === need(i)+batch));
      });
      report.textContent = !ready ? t('First meet the four depot minimums above.', 'Commence par atteindre les quatre minimums du dépôt ci-dessus.')
        : allocated > 70 ? t('Over capacity. Pick one option to reassign the last batch.', 'Capacité dépassée. Choisis une option pour réaffecter le dernier lot.')
        : allocated < 70 ? t('Click one option to add 10 crates.', 'Clique sur une option pour ajouter 10 caisses à la production.')
        : value(0)>need(0) ? t('10 spare shirt crates. No spare ammo.', 'Tu peux encore envoyer 10 caisses de shirts, mais aucune de 7,62 mm.')
        : t('10 spare ammo crates. No spare shirts.', 'Tu peux encore envoyer 10 caisses de 7,62 mm, mais aucune de shirts.');
      report.parentElement!.dataset.result = ready && allocated === 70 ? 'correct' : allocated > 70 ? 'retry' : '';
    } else {
      host.querySelector('.op-truck')!.innerHTML = lines.map(([icon,name],i) =>
        `<button data-remove="${i}" aria-label="− ${batch} ${name}">${image(icon)}</button>`.repeat(value(i))).join('') +
        '<span></span>'.repeat(15-total());
    }
    host.querySelector('.op-count')!.textContent = back ? t('Factory','Usine') + ' · ' + (total()-value(1)) + ' / 70   ·   Bmats · ' + value(1) + ' / 40' : t('Truck · ','Camion · ') + total() + ' / 15';
  }

  function checkProduction() {
    const verdict = host.querySelector<HTMLElement>('.op-verdict')!;
    const errors: string[] = [];
    host.querySelectorAll<HTMLElement>('.op-lines section').forEach((card,i) => {
      const name = lines[i][1];
      const required = need(i);
      const missing = required - value(i);
      const excess = -missing - (i === 0 || i === 3 ? batch : 0);
      card.classList.toggle('needs-fix',missing > 0 || excess > 0);
      if (missing > 0) errors.push(t(`${name} · ${missing} crates short after pickup.`, `${name} · Il manquera ${missing} caisses au dépôt.`));
      if (excess > 0) errors.push(t(`${name} · Remove ${excess} excess crates.`, `${name} · Retire ${excess} caisses de la commande.`));
    });
    const factory = total()-value(1);
    if (factory > 70) errors.push(t(`Sam is over capacity by ${factory-70} crates.`, `Sam ne peut produire que 70 caisses. Retire ${factory-70} caisses de la commande en usine.`));
    if (!errors.length && factory < 70) errors.push(t('Use the last batch for shirts or ammo.', 'Il reste un lot de 10 caisses à produire. Choisis les shirts ou le 7,62 mm.'));
    verdict.dataset.result = errors.length ? 'retry' : 'correct';
    verdict.textContent = errors.length ? t('✗ Revise production. ', '✗ Production à corriger. ') + errors.join(' ')
      : t('✓ Production confirmed. Assign the work below, then complete the mission.', '✓ Production validée. Réponds aux questions ci-dessous, puis clique sur « Valider la mission ».');
    return errors.join(' ');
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
      const error = checkProduction();
      if (error) {
        host.querySelector<HTMLElement>('.op-verdict')!.focus();
        return error;
      }
      for (const row of [4,5,9,10,6]) {
        if (value(row) === rules[row][0]) continue;
        const group = host.querySelector<HTMLElement>(`[data-question="${row}"]`)!;
        const message = value(row) ? rules[row][1] : t('Choose an answer here.', 'Choisis une réponse à cette question.');
        if (!value(row)) {
          group.parentElement!.dataset.result = 'retry';
          group.nextElementSibling!.textContent = message;
        }
        group.querySelector<HTMLButtonElement>('button[aria-pressed=true], button:first-child')?.focus();
        group.parentElement!.scrollIntoView?.({block:'center'});
        return message;
      }
    } else {
      if (lines.some((line,i) => value(i)<line[5])) return t('Cover every bridge minimum.', 'Il manque des caisses pour le pont. Vérifie la quantité demandée pour chaque article.');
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
    if (button.classList.contains('op-check')) {
      checkProduction();
      host.querySelector('.op-verdict')!.scrollIntoView?.({block:'nearest'});
      return;
    }
    if (button.dataset.buffer !== undefined || row !== undefined) {
      if (button.dataset.buffer !== undefined) {
        for (const i of [0,3]) draft[i] = need(i) + (i === Number(button.dataset.buffer) ? batch : 0);
      } else if (row !== undefined) draft[+row] = value(+row) + Number(step)*batch;
      if (id !== 'reroute') update();
      if (back && host.querySelector('.op-verdict[data-result]')) checkProduction();
      return;
    }
    if (button.classList.contains('op-reset')) {
      draft.length = 0;
      render();
      return;
    }
    if (host.dataset.ready !== 'true') {
      status.textContent = t('Confirm your decision first.', 'Valide d’abord ta décision.');
      const decision = host.closest('.guide-mission')?.querySelector<HTMLElement>('.run-options');
      if (decision && !decision.querySelector('[aria-pressed=true]')) {
        decision.parentElement!.dataset.result = 'retry';
        decision.nextElementSibling!.textContent = t('Choose your answer first.', 'Choisis une réponse pour valider ta décision.');
      }
      decision?.querySelector('button')?.focus();
      decision?.scrollIntoView?.({block:'center'});
      return;
    }
    const error = validate();
    if (error) { status.textContent = error; return; }
    if (id === 'reroute' && value(7)<radio.length) {
      render();
      host.querySelector('button')?.focus();
      return;
    }
    host.querySelector('.op-verdict')?.remove();
    host.querySelector('.op-check')?.parentElement?.remove();
    host.dataset.result = 'correct';
    clear();
    host.onclick = null;
    host.querySelectorAll('button').forEach(b => b.disabled = true);
    button.parentElement!.remove();
    status.className = 'practice-finish';
    const result = back ? t('18:30 · Sam arrived. The front took 20 crates of shirts and 10 of ammo. Reserve secured. Check consumption again before the next batch.', '18 h 30 · Sam a livré. Le front a pris 20 caisses de shirts et 10 de munitions. Réserve assurée. Revérifie la consommation avant la prochaine série.')
      : id === 'orders' ? t('Truck full. Ridge reserve protected.', 'Camion plein. Les caisses pour la crête sont toujours au dépôt.')
      : t('Bridge supplied. Handoff confirmed. You’re now Squad Lead!', 'Pont ravitaillé, relève assurée. Tu es désormais Squad Lead !');
    const next = back ? 'mission-orders' : id === 'orders' ? 'mission-reroute' : undefined;
    const shirts = value(0)-50;
    const ammo = value(3)-10;
    const debrief = back ? `<p>${t(
      `West now holds ${120+shirts} shirts and ${100+ammo} ammo crates. ${shirts ? 'You have 10 spare shirt crates but no spare ammo.' : 'You have 10 spare ammo crates but no spare shirts.'} The lead releases 22 crates for the bridge and ridge.`,
      `Il reste au dépôt Ouest ${120+shirts} caisses de shirts et ${100+ammo} de munitions. ${shirts ? 'Tu as 10 caisses de shirts en plus, mais aucune marge sur le 7,62 mm.' : 'Tu as 10 caisses de 7,62 mm en plus, mais aucune marge sur les shirts.'} Le lead affecte 22 caisses au pont et à la crête.`)}</p>` : '';
    status.innerHTML = `✓ ${result}${debrief} <a href="${route('learning',next)}">${back ? t('One truck, two calls','Un camion, deux demandes') : next ? t('The road is cut','La route est coupée') : t('Campaign','Campagne')} →</a>${next ? '' : squadPhoto(fr)}`;
    status.scrollIntoView?.({block:'nearest'});
  };
  if (id === 'reroute' && value(7) === radio.length) draft.length = 0;
  render();
}
