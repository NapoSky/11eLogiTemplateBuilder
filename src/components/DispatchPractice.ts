import { image } from '../data/learningFigures';

export type Dispatch = 'production' | 'stocks' | 'macro';

export function mountDispatch(host: HTMLElement, kind: Dispatch, fr: boolean, draft: number[], onChange: () => void) {
  const t = (en: string, french: string) => fr ? french : en;
  const stock = kind === 'stocks';
  const repair = kind === 'production';
  const target = repair ? 300 : 100;
  const brief = {
    production: t('Refinery · 300 Bmats for repairs', 'Raffinerie · 300 Bmats pour les réparations'),
    stocks: t('Store the two shipments', 'Range les deux livraisons'),
    macro: t('Supply the depot · 100 crates', 'Ravitaille le dépôt · 100 caisses'),
  };
  const instructions = {
    production: t('The depot found 80 Bmats. Use them first, then adjust the refinery order to avoid wasting salvage.',
      'Le dépôt a retrouvé 80 Bmats. Utilise-les en priorité, puis ajuste la production pour économiser la ferraille.'),
    stocks: t('Choose a destination for each shipment. Keep every eligible crate for the squad.',
      'Choisis une destination pour chaque lot. Mets de côté pour la squad toutes les caisses que tu peux réserver.'),
    macro: t('45 crates are on site. Count only confirmed shipments, then add enough trips to close the gap. Each trip brings 15 crates.',
      'Le dépôt contient 45 caisses. Sélectionne les livraisons confirmées, puis ajoute juste assez de trajets pour atteindre l’objectif. Un camion livre 15 caisses par trajet.'),
  };
  const options = repair ? [t('Use the 80 Bmats in storage','Prendre les 80 Bmats du dépôt')] :
    [t('10 crates · driver en route','10 caisses · chauffeur en route'), t('5 crates · no reply','5 caisses · aucune réponse')];
  const groups = [t('6 crates from public stock','6 caisses sorties du stock public'), t('12 reservable crates','12 caisses réservables')];
  const destinations = [t('Public stock','Stock public'),t('Squad reserve','Réserve de la squad')];
  const adjust = repair ? `<div class="production-dial">${image('salvage')}${t('Salvage to refine · 2 salvage per Bmat','Ferraille à raffiner · 2 unités pour 1 Bmat')}
    <div class="adjust-salvage">
    <button data-step="-1" aria-label="${t('Remove 20 salvage','Retirer 20 unités de ferraille')}">−20</button>
    <input aria-label="${t('Salvage','Ferraille')}" type="range"  min="0" max="600" step="20" value="${draft[2] ?? 600}">
    <button data-step="1" aria-label="${t('Add 20 salvage','Ajouter 20 unités de ferraille')}">+20</button>
    </div></div>` :
    `<div class="trip-count"><button data-delta="-1">${t('− Remove trip','− Retirer un trajet')}</button><strong></strong><button data-delta="1">${t('+ Add trip','+ Ajouter un trajet')}</button></div>`;
  host.innerHTML = `<strong>${brief[kind]}</strong><p class="run-hint">${instructions[kind]}</p>
    <div class="dispatch-board">
    ${stock ? groups.map((group,i) => `<fieldset><legend>${image('crate')}${group}</legend>
      ${destinations.map((label,j) => `<button data-index="${i}" data-place="${j}">${label}</button>`).join('')}</fieldset>`).join('') :
      options.map((label,i) => `<button data-index="${i}">${image(repair ? 'depot' : 'truck')}${label}</button>`).join('') + adjust}
    <div class="dispatch-report" aria-live="polite"></div></div>
    <div class="practice-controls"><button class="check-plan">${repair ? t('Start refining','Lancer le raffinage') : stock ? t('Store crates','Déposer les caisses') : t('Dispatch trucks','Envoyer les camions')}</button></div>
    <p role="status"></p>`;
  const report = host.querySelector<HTMLElement>('.dispatch-report')!;
  const status = host.querySelector<HTMLElement>('[role=status]')!;
  const confirm = host.querySelector<HTMLButtonElement>('.check-plan')!;
  const choices = host.querySelectorAll<HTMLButtonElement>('[data-index]');
  const trips = host.querySelectorAll<HTMLButtonElement>('[data-delta]');
  const steps = host.querySelectorAll<HTMLButtonElement>('[data-step]');
  const slider = host.querySelector<HTMLInputElement>('input');
  draft[2] ??= repair ? 600 : 0;
  function update() {
    delete host.dataset.result;
    status.textContent = '';
    let invalid = false;
    choices.forEach(button => {
      const selected = draft[Number(button.dataset.index)] === Number(button.dataset.place ?? 1);
      button.setAttribute('aria-pressed',String(selected));
      const wrong = selected && (stock ? button.dataset.index !== button.dataset.place : button.dataset.index === '1');
      button.setAttribute('aria-invalid', String(wrong));
      invalid ||= wrong;
    });
    let hint = '';
    if (stock) {
      const count = (place: number) => (draft[0] === place ? 6 : 0) + (draft[1] === place ? 12 : 0);
      report.innerHTML = `<strong>${destinations[0]} · ${count(0)} &nbsp; / &nbsp; ${destinations[1]} · ${count(1)}</strong>`;
      if (draft[0] === 1) hint = t('The depot refuses the first shipment. Public crates cannot be reserved.', 'Le dépôt refuse le premier lot. Les caisses sorties du public ne sont plus réservables.');
      else if (draft[1] === 0) hint = t('Keep the second shipment for the squad.', 'Le deuxième lot peut encore être réservé. Garde-le pour la squad.');
      else if (draft[0] !== 0 || draft[1] !== 1) hint = t('Select one destination for each shipment.', 'Choisis une destination pour chacun des deux lots.');
    } else {
      const amount = draft[2];
      const available = repair ? (draft[0] ? 80 : 0) : 45 + (draft[0] ? 10 : 0);
      const added = repair ? amount / 2 : amount * 15;
      const total = available + added;
      const unit = repair ? 'Bmats' : t('crates','caisses');
      if (slider) {
        slider.setAttribute('aria-valuetext',`${amount} → ${added} Bmats`);
        steps[0].disabled = amount === 0;
        steps[1].disabled = amount === 600;
      }
      if (!repair) {
        trips[0].disabled = amount === 0;
        trips[1].disabled = amount >= 4;
        host.querySelector('.trip-count strong')!.textContent = String(amount);
      }
      report.innerHTML = `<div>${repair ? `${amount} ${t('salvage','unités de ferraille')} → ${added} Bmats` :
        `${amount} × 15 = ${added} ${unit}`}</div>
        <strong>${available} + ${added} = ${total} / ${target} ${unit}</strong>
        <progress aria-label="${unit}" max="${target}" value="${Math.min(target,total)}"></progress>`;
      if (!repair && draft[1]) hint = t('The 5 unconfirmed crates are excluded. Deselect that shipment.', 'Les 5 caisses sans confirmation sont exclues du total. Désélectionne ce trajet.');
      else if (!draft[0]) hint = repair ? t('Select the depot stock before refining.', 'Sélectionne les Bmats du dépôt avant de lancer la production.') :
        t('The driver carrying 10 crates has confirmed departure.', 'Le chauffeur qui transporte les 10 caisses a confirmé son départ.');
      else if (total !== target) {
        invalid = total > target || repair;
        const gap = Math.abs(target-total);
        hint = total > target ? t(`${gap} ${unit} over target.`, `${gap} ${unit} de trop.`) : t(`Missing ${gap} ${unit}.`, `Il manque ${gap} ${unit}.`);
        if (repair) hint += ' ' + (total > target ? t('Move the slider left.', 'Déplace le curseur vers la gauche.') : t('Move the slider right.', 'Déplace le curseur vers la droite.'));
      }
    }
    confirm.disabled = !!hint;
    const message = document.createElement('div');
    if (invalid) message.className = 'mission-error';
    message.textContent = hint || t('Ready to confirm.', 'Tout est prêt. Tu peux valider.');
    report.append(message);
    onChange();
  }
  choices.forEach(button => button.onclick = () => {
    const index = Number(button.dataset.index);
    draft[index] = stock ? Number(button.dataset.place) : draft[index] ? 0 : 1;
    update();
  });
  trips.forEach(button => button.onclick = () => { draft[2] += Number(button.dataset.delta); update(); });
  if (slider) {
    const adjustOrder = () => { draft[2] = slider.valueAsNumber; update(); };
    slider.oninput = adjustOrder;
    steps.forEach(button => button.onclick = () => {
      slider.stepUp(Number(button.dataset.step));
      adjustOrder();
    });
  }
  confirm.onclick = () => {
    host.dataset.result = 'correct';
    status.textContent = '✓ ' + (repair ? t('440 salvage used. Checking the depot saved 160 salvage.', '440 unités de ferraille utilisées. Le détour par le dépôt t’en a économisé 160.') :
      stock ? t('12 crates reserved, 6 available to everyone.', '12 caisses réservées, 6 à disposition de tous.') :
      t('Three trips cover the shortfall even if the missing driver never arrives.', 'Les trois trajets suffisent même si le chauffeur manquant ne vient pas.'));
    onChange();
  };
  update();
}
