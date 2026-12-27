import { bindChoices } from './LearningMissions';
import { bindDrag } from './PracticeDrag';
import { image } from '../data/learningFigures';
import { route } from '../services/routes';
import type { Operation } from './LogiCampaign';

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
  const extra = (i: number) => back && value(11) === i+1 ? batch : 0;
  const total = () => lines.reduce((n,_,i) => n + value(i),0);
  const choice = (i: number, title: string, options: string[]) =>
    `<div class="op-question"><h3>${title}</h3><div class="run-options" data-question="${i}">${options.map((option,k) =>
      `<button data-row="${i}" data-pick="${k+1}">${option}</button>`).join('')}</div><p role="status"></p></div>`;

  function board() {
    const brief = back
      ? t('Plan just enough production to keep each depot minimum after the scheduled deliveries. Allocate the last batch separately below.',
          'Prévois juste ce qu’il faut pour garder le stock minimum de chaque article après les livraisons. Tu affecteras le dernier lot séparément, sous la liste.')
      : t('Fill all 15 slots for the bridge. Meet each minimum, then use any remaining slots for additional supplies from the list.',
          'Remplis les 15 places du camion pour le pont. Respecte les quantités minimales par article, puis complète avec les caisses de ton choix dans la liste.');
    return `<h3>${back ? t('Production checklist','Todolist de production') : t('Bridge · First run','Pont · Première rotation')}</h3>
      <p>${brief}</p>${back ? intel() : `<div class="op-intel">
        <p><b>${t('West Depot · 22 crates','Dépôt Ouest · 22 caisses')}</b>${t('These are the crates cleared for both runs.', 'Ce lot est à partager entre les deux chauffeurs.')}</p>
        <p><b>${t('Bridge · First truck','Pont · Premier camion')}</b>${t('6 shirts, 5 Bmats, 1 rifle crate and 1 ammo crate at minimum.', 'Au moins 6 caisses de shirts, 5 de Bmats, 1 de fusils et 1 de 7,62 mm.')}</p>
        <p><b>${t('Ridge · 18:45','Crête · 18 h 45')}</b>${t('Leave the second driver at least 2 shirt crates and 1 Bmats crate.', 'Laisse au second chauffeur au moins 2 caisses de shirts et 1 de Bmats.')}</p>
      </div><p class="run-hint">${t('Drag crates to the truck or click to load. Click a loaded crate to remove it.', 'Glisse les caisses vers le camion ou clique pour charger. Clique sur une caisse chargée pour la retirer.')}</p>`}<div class="op-lines">${lines.map(([icon,name,target,stock,incoming,min],i) =>
        `<section>${back ? image(icon)+'<strong>'+name+'</strong>' : `<button class="op-crate" data-drag data-add="${i}">${image(icon)}${name}</button>`}
        ${back ? `<dl class="stock-flow">
          <dt>${t('At depot now','Au dépôt')}</dt><dd>${stock}</dd>
          <dt>${t('Inbound','En route vers le dépôt')}</dt><dd>+${incoming}</dd>
          <dt>${t('Promised to front','Promis au front')}</dt><dd>−${shipments[i]}</dd>
          <dt>${t('Before production','Sans production')}</dt><dd>${balance(i)}</dd>
        </dl>` : `<span>${t('Both runs','Lot initial')} ${target} · ${t('Minimum','Demandé au pont')} ${min}</span>`}
        <label>${back ? t('New job','À produire') : t('Load','Charger')}
          <button data-row="${i}" data-step="-1" aria-label="− ${batch} ${name}">−${back ? 10 : ''}</button>
          <output>${value(i)}</output>
          <button data-row="${i}" data-step="1" aria-label="+ ${batch} ${name}">+${back ? 10 : ''}</button>
        </label>${back ? `<dl class="stock-flow">
          <dt>${t('Projected stock','Stock à 18 h 30')}</dt><dd class="projected"></dd>
          <dt>${t('Depot minimum','Minimum à garder')}</dt><dd>${target}</dd>
        </dl>` : ''}<small></small></section>`).join('')}</div>
      <p class="op-count" aria-live="polite"></p>${back ? `<div class="op-buffer">
        <h3>${t('Mill · Which batch goes first?', 'Moulin · Quel lot envoies-tu en premier ?')}</h3>
        <p>${t('The mill reports its remaining supplies after the planned deliveries. The first truck has room for one extra batch.', 'Après les livraisons prévues, le moulin annonce combien de temps ses stocks vont tenir. Le premier camion peut emporter un seul lot supplémentaire.')}</p>
        <div class="op-clock">
          <div>${image('shirts')}${t('Shirts left','Autonomie en shirts')}<b>45 min</b></div>
          <div>${image('ammo')}${t('7.62 mm left','Autonomie en 7,62 mm')}<b>15 min</b></div>
          <div>${image('truck')}${t('First arrival','Premier camion')}<b>+10 min</b></div>
          <div>${image('truck')}${t('Next arrival','Camion suivant')}<b>+30 min</b></div>
        </div>
        <div class="run-options">
          <button data-buffer="0">${image('shirts')}${t('10 crates of shirts','10 caisses de shirts')}</button>
          <button data-buffer="3">${image('ammo')}${t('10 crates of 7.62 mm','10 caisses de 7,62 mm')}</button>
        </div><p class="buffer-report" role="status"></p>
      </div><div class="practice-controls"><button class="check-plan op-check">${t('Check production','Vérifier ma production')}</button></div>
      <div class="op-verdict" role="status" tabindex="-1"></div>${assignments()}` : '<div class="op-truck" data-slot="0"></div>'}`;
  }

  function intel() {
    return `<div class="op-intel">
      <p><b>${t('Confirmed deliveries','À livrer au front')}</b>${t('Drivers will take 20 crates of shirts and 10 of 7.62 mm from West by 18:30. The earlier convoy is already accounted for.', 'D’ici 18 h 30, les chauffeurs prendront 20 caisses de shirts et 10 de 7,62 mm au dépôt Ouest. Le stock affiché tient déjà compte du premier convoi.')}</p>
      <p><b>${t('Production capacity','Capacité de production')}</b>${t('Sam has Bmats at the factory and can produce 70 crates in total. Mia has salvage at the refinery for 40 crates of Bmats.', 'Sam a de quoi produire 70 caisses au total en usine. À la raffinerie, Mia a assez de ferraille pour préparer 40 caisses de Bmats.')}</p>
      <p><b>${t('Planning rule','Consigne du lead op')}</b>${t('Reserve one batch of 10 factory crates for an urgent request. Count inbound crates only once.', 'Sur les 70 caisses de Sam, réserve un lot de 10 pour une urgence. Les caisses déjà en route vers le dépôt sont à compter une seule fois.')}</p>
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
    [t('The op lead confirms the bridge comes first. The southern road is clear. How do you keep the spawn active until you arrive?', 'Le lead op confirme la priorité au pont. La route du sud est dégagée. Comment éviter une interruption des réapparitions avant ton arrivée ?'),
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

  const rules: Record<number, { answer: number; messages: readonly string[] }> = {
    4: { answer: 2, messages: [
      t('Check who does what in the briefing. Sending Mia would delay refining. Sam already has Bmats at the factory.',
        'Relis le briefing pour vérifier qui fait quoi. Si tu envoies Mia, tu retardes le raffinage. Sam a déjà les Bmats à l’usine.'),
      t('Sam has Bmats at the factory and can start the shirts immediately.', 'Sam a déjà les Bmats à l’usine et peut lancer les shirts immédiatement.'),
    ] },
    5: { answer: 1, messages: [
      t('Mia can refine salvage and crate the Bmats at the refinery.', 'Mia peut raffiner la ferraille et mettre les Bmats en caisses à la raffinerie.'),
      t('Check who does what in the briefing. Moving Sam would interrupt factory orders. Mia already has salvage at the refinery.',
        'Relis le briefing pour vérifier qui fait quoi. Si Sam quitte l’usine, les commandes prennent du retard. Mia a déjà la ferraille à la raffinerie.'),
    ] },
    9: { answer: 1, messages: [
      t('You can check the demand and set aside materials while the 7.62 mm order keeps running.',
        'Tu peux confirmer le besoin et mettre des matériaux de côté pendant que la commande de 7,62 mm tourne.'),
      t('The mill still needs its 7.62 mm. Keep that order and set materials aside for 40 mm until the unlock is confirmed.',
        'Le moulin a toujours besoin de 7,62 mm. Maintiens la commande et mets des matériaux de côté pour le 40 mm en attendant le déblocage.'),
      t('If you wait for a shortage report, the tanks may be ready before you have a supply plan. Check demand and stock now.',
        'Si tu attends un relevé de pénurie, le peloton risque d’avoir ses chars avant qu’un ravitaillement soit prévu. Vérifie le besoin et le stock dès maintenant.'),
    ] },
    10: { answer: 2, messages: [
      t('Fifty crates already have an owner. Sending 60 takes 30 from the other platoon. Ask the lead before reallocating.',
        'Cinquante caisses sont déjà promises à un autre peloton. En envoyer 60 revient à lui en prendre 30. Demande l’arbitrage du lead avant de les réaffecter.'),
      t('Only 30 crates are free. Tell the lead what can leave now and check the production time for the rest.',
        'Il n’y a que 30 caisses libres. Indique au lead ce qui peut partir et vérifie le délai de production du reste.'),
      t('Thirty crates are free and can leave now. Check how long it takes to produce the remaining 30 so the platoon doesn’t wait for the full order.',
        'Trente caisses sont libres et peuvent partir maintenant. Vérifie le délai pour les 30 restantes afin que le peloton n’attende pas toute la commande.'),
    ] },
    6: { answer: 3, messages: [
      t('Sam is still driving. If you close his task, the next driver may count crates that haven’t reached West. Close Mia’s delivery only.',
        'Sam est encore en route. Si tu coches sa livraison, la relève risque de compter des caisses qui ne sont pas au dépôt Ouest. Clôture seulement la livraison de Mia.'),
      t('West received Mia’s Bmats. Mark them delivered so the next driver can count on them. Keep Sam’s run open.',
        'Le dépôt Ouest a reçu les Bmats de Mia. Coche sa livraison pour que la relève puisse compter dessus et laisse celle de Sam ouverte.'),
      t('Mia’s Bmats are at West. Keep Sam’s delivery open until the depot confirms receipt.',
        'Les Bmats de Mia sont au dépôt Ouest. Laisse la livraison de Sam ouverte jusqu’à confirmation de réception.'),
    ] },
    1: { answer: radio[0][2], messages: [
      radio[0][3],
      t('The bridge runs out of shirts at 18:41. Send the local driver there to cover the gap until your arrival at 18:46.',
        'Le pont sera à court de shirts à 18 h 41. Envoie le chauffeur local au pont pour tenir jusqu’à ton arrivée à 18 h 46.'),
      t('Waiting for an escort delays the delivery while the bridge is almost out of shirts. Confirm the local delivery and leave by the southern road.',
        'Attendre une escorte retarde la livraison alors que le pont est presque à court de shirts. Confirme la livraison locale et pars par le sud.'),
    ] },
    2: { answer: radio[1][2], messages: [
      t('The bridge has confirmed receipt. The ridge crates are still at West. Leave the ridge request open until the driver reports delivery.',
        'Le pont a confirmé la réception. Les caisses de la crête sont toujours au dépôt Ouest. Laisse cette demande ouverte jusqu’à la confirmation du chauffeur.'),
      t('The direct road is still unsafe. Warn the ridge driver and pass on the detour before they leave West.',
        'La route directe est toujours dangereuse. Préviens le chauffeur de la crête et transmets-lui le détour avant son départ du dépôt Ouest.'),
      radio[1][3],
    ] },
  };

  function feedback(row: number, pick: number) {
    return rules[row].messages[pick-1];
  }

  function render() {
    const timeline = id === 'reroute' && !value(7) ? `<div class="op-clock">
      <div>${image('truck')}${t('Local driver can deliver','Livraison locale possible')}<b>18:37</b></div>
      <div>${image('shirts')}${t('Bridge runs out','Fin des shirts au pont')}<b>18:41</b></div>
      <div>${image('truck')}${t('Your arrival via south','Ton arrivée par le sud')}<b>18:46</b></div>
      <div>${image('shirts')}${t('Local delivery lasts until','Avec le renfort local, jusqu’à')}<b>18:47</b></div>
    </div>` : '';
    host.innerHTML = timeline + (id === 'reroute' ? radio.slice(0,value(7)+1).map(([title,options],i) =>
      i < value(7) ? `<p>✓ ${options[value(i+1)-1]}</p>` : choice(i+1,title,[...options])).join('') : board()) +
      `<div role="status" class="mission-error"></div><div class="practice-controls"><button class="op-submit check-plan">${id === 'reroute' ? t('Transmit','Transmettre') : back ? t('Complete mission','Valider la mission') : t('Seal truck','Valider le chargement')}</button><button class="op-reset">${t('Reset','Réinitialiser')}</button></div>`;
    host.querySelectorAll<HTMLElement>('[data-question]').forEach(group => {
      const row = Number(group.dataset.question);
      const { answer } = rules[row];
      bindChoices(group,fr,answer-1,Array.from(group.querySelectorAll('button'), (_,i) => feedback(row,i+1)),
        index => { draft[row] = index+1; }, value(row) ? value(row)-1 : undefined);
    });
    if (id !== 'reroute') update();
  }

  function update() {
    host.querySelectorAll('section').forEach((row,i) => {
      const [,,target,stock,incoming,min] = lines[i];
      row.querySelector('output')!.textContent = String(value(i));
      const gap = min-value(i);
      if (back) {
        row.querySelector('.projected')!.textContent = String(balance(i) + value(i));
        row.querySelector('small')!.textContent = extra(i) ? t('+10 sent directly to the mill', '+10 envoyées directement au moulin') : '';
      } else {
        row.querySelector('small')!.textContent = t('Left for ridge · ','Pour la crête · ') + (target-value(i)) + (gap > 0 ? t(' · Missing ',' · Manque ') + gap : ' ✓');
      }
      row.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = !value(i);
      row.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = value(i) >= target || (!back && total() >= 15);
    });
    if (back) {
      const report = host.querySelector<HTMLElement>('.buffer-report')!;
      host.querySelectorAll<HTMLButtonElement>('[data-buffer]').forEach(button => {
        button.setAttribute('aria-pressed',String(extra(Number(button.dataset.buffer)) > 0));
      });
      report.textContent = !value(11) ? t('Click a batch to check your decision.', 'Clique sur un lot pour vérifier ton choix.')
        : extra(3) ? t('✓ Ammo arrives before the mill runs dry. Shirts can wait for the next truck.', '✓ Les munitions arriveront avant la rupture. Les shirts peuvent attendre le camion suivant.')
        : t('✗ With shirts on the first truck, the defenders run out of ammo 15 minutes before the next truck.', '✗ Si tu envoies des shirts, les défenseurs resteront 15 minutes sans munitions avant le camion suivant.');
      report.parentElement!.dataset.result = !value(11) ? '' : extra(3) ? 'correct' : 'retry';
    } else {
      host.querySelector('.op-truck')!.innerHTML = lines.map(([icon,name],i) =>
        `<button data-remove="${i}" aria-label="− ${batch} ${name}">${image(icon)}</button>`.repeat(value(i))).join('') +
        '<span></span>'.repeat(15-total());
    }
    host.querySelector('.op-count')!.textContent = back ? t('Sam · Factory','Sam · Usine') + ' · ' + (total()-value(1)+extra(0)+extra(3)) + ' / 70   ·   ' + t('Mia · Refinery','Mia · Raffinerie') + ' · ' + value(1) + ' / 40' : t('Truck · ','Camion · ') + total() + ' / 15';
  }

  function checkProduction() {
    const verdict = host.querySelector<HTMLElement>('.op-verdict')!;
    const errors: string[] = [];
    const mismatches: string[] = [];
    host.querySelectorAll<HTMLElement>('.op-lines section').forEach((card,i) => {
      const [,name,target] = lines[i];
      const projected = balance(i) + value(i);
      card.classList.toggle('needs-fix', projected !== target);
      if (projected < target) mismatches.push(t(
        `${name} · ${projected}/${target} after the scheduled pickup. Increase production.`,
        `${name} · ${projected}/${target} après les départs prévus. Augmente la production.`,
      ));
      if (projected > target) mismatches.push(t(
        `${name} · ${projected}/${target}. Reduce the depot order and assign the extra batch below.`,
        `${name} · ${projected}/${target}. Réduis la commande du dépôt et affecte le lot supplémentaire ci-dessous.`,
      ));
    });
    errors.push(...mismatches);
    if (!value(11)) errors.push(t('Choose the last batch for the mill based on what will run out before the second truck.', 'Choisis le dernier lot pour le moulin selon ce qui risque de manquer avant le deuxième camion.'));
    else if (!extra(3)) errors.push(t('The mill will run out of ammo in 15 minutes. Send 7.62 mm on the first truck to avoid waiting for the second.', 'Le moulin sera à court de munitions dans 15 minutes. Mets le 7,62 mm dans le premier camion pour éviter la rupture.'));
    verdict.dataset.result = errors.length ? 'retry' : 'correct';
    verdict.textContent = errors.length ? t('✗ Revise production. ', '✗ Production à corriger. ') + errors.join(' ')
      : t('✓ Production confirmed. Assign the work below, then complete the mission.', '✓ Production validée. Réponds aux questions ci-dessous, puis clique sur « Valider la mission ».');
    return errors.join(' ');
  }

  function validate() {
    if (id === 'reroute') {
      const i = value(7);
      if (!value(i+1)) return t('Select a message.', 'Choisis un message.');
      if (value(i+1) !== radio[i][2]) return feedback(i+1,value(i+1));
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
        if (value(row) === rules[row].answer) continue;
        const group = host.querySelector<HTMLElement>(`[data-question="${row}"]`)!;
        const message = value(row) ? feedback(row,value(row)) : t('Choose an answer here.', 'Choisis une réponse à cette question.');
        if (!value(row)) {
          group.parentElement!.dataset.result = 'retry';
          group.nextElementSibling!.textContent = message;
        }
        group.querySelector<HTMLButtonElement>('button[aria-pressed=true], button:first-child')?.focus();
        group.parentElement!.scrollIntoView?.({block:'center'});
        return message;
      }
    } else {
      const shortages = lines.flatMap(([,name,,,,min], i) => value(i) < min ? [`${name} (${value(i)}/${min})`] : []);
      if (shortages.length) return t(
        `Below the bridge minimum. Add the missing crates for ${shortages.join(', ')}.`,
        `Le pont attend plus de caisses. Complète les articles sous le minimum demandé · ${shortages.join(', ')}.`,
      );
      const ridgeShortages = lines.slice(0,2).flatMap(([,name,stock], i) => {
        const reserved = i === 0 ? 2 : 1;
        return stock-value(i) < reserved ? [`${name} (${stock-value(i)}/${reserved})`] : [];
      });
      if (ridgeShortages.length) return t(
        `The ridge is short. Unload the crates promised to its driver · ${ridgeShortages.join(', ')} left at West.`,
        `Il manque des caisses pour la crête. Retire celles promises à son chauffeur · ${ridgeShortages.join(', ')} au dépôt Ouest.`,
      );
      if (total()!==15) return t(
        `The truck is at ${total()}/15. Fill the remaining slots with crates the ridge doesn’t need.`,
        `Le camion est à ${total()}/15. Remplis les places restantes avec les caisses libres pour le pont.`,
      );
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
        draft[11] = Number(button.dataset.buffer) + 1;
      } else if (row !== undefined) draft[+row] = value(+row) + Number(step)*batch;
      if (id !== 'reroute') update();
      if (back) {
        const verdict = host.querySelector<HTMLElement>('.op-verdict')!;
        delete verdict.dataset.result;
        verdict.textContent = '';
        host.querySelectorAll('.needs-fix').forEach(card => card.classList.remove('needs-fix'));
      }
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
      : t('Bridge supplied. Handoff confirmed.', 'Pont ravitaillé, relève assurée.');
    const next = back ? 'mission-orders' : id === 'orders' ? 'mission-reroute' : 'epilogue';
    const nextLabel = back ? t('One truck, two calls','Un camion, deux demandes')
      : id === 'orders' ? t('The road is cut','La route est coupée') : t('Read the epilogue','Lire l’épilogue');
    const debrief = back ? `<p>${t(
      'West retains 120 shirt crates and 100 ammo crates. The extra 10 ammo crates went to the mill. The lead releases 22 crates for the next runs.',
      'Le dépôt garde 120 caisses de shirts et 100 de 7,62 mm. Les 10 caisses de munitions supplémentaires sont parties au moulin. Le lead affecte 22 caisses aux prochaines rotations.')}</p>` : '';
    status.innerHTML = `✓ ${result}${debrief} <a href="${route('learning',next)}">${nextLabel} →</a>`;
    status.scrollIntoView?.({block:'nearest'});
  };
  if (id === 'reroute' && value(7) === radio.length) draft.length = 0;
  render();
}
