import { image } from '../data/learningFigures';
export type Dispatch = 'production' | 'stocks';
export function mountDispatch(host: HTMLElement, kind: Dispatch, fr: boolean, draft: number[], onChange: () => void) {
  const t = (en: string, french: string) => fr ? french : en;
  const stock = kind === 'stocks';
  const repair = kind === 'production';
  const target = 300;
  const brief = {
    production: t('Refinery · 300 Bmats for repairs', 'Raffinerie · 300 Bmats pour les réparations'),
    stocks: t('Store the two shipments', 'Range les deux livraisons'),
  };
  const instructions = {
    production: t('The depot found 80 Bmats. Use them first, then adjust the refinery order to avoid wasting salvage.',
      'Le dépôt a retrouvé 80 Bmats. Utilise-les en priorité, puis ajuste la production pour économiser la ferraille.'),
    stocks: t('Choose a destination for each shipment. Keep every eligible crate for the squad.',
      'Choisis une destination pour chaque lot. Mets de côté pour la squad toutes les caisses que tu peux réserver.'),
  };
  const options = [t('Use the 80 Bmats in storage','Prendre les 80 Bmats du dépôt')];
  const groups = [t('6 crates from public stock','6 caisses sorties du stock public'), t('12 reservable crates','12 caisses réservables')];
  const destinations = [t('Public stock','Stock public'),t('Squad reserve','Réserve de la squad')];
  const adjust = `<div class="production-dial">${image('salvage')}${t('Salvage to refine · 2 salvage per Bmat','Ferraille à raffiner · 2 unités pour 1 Bmat')}
    <div class="adjust-salvage">
    <button data-step="-1" aria-label="${t('Remove 20 salvage','Retirer 20 unités de ferraille')}">−20</button>
    <input aria-label="${t('Salvage','Ferraille')}" type="range"  min="0" max="600" step="20" value="${draft[2] ?? 600}">
    <button data-step="1" aria-label="${t('Add 20 salvage','Ajouter 20 unités de ferraille')}">+20</button>
    </div></div>`;
  host.innerHTML = `<strong>${brief[kind]}</strong><p class="run-hint">${instructions[kind]}</p>
    <div class="dispatch-board">
    ${stock ? groups.map((group,i) => `<fieldset><legend>${image('crate')}${group}</legend>
      ${destinations.map((label,j) => `<button data-index="${i}" data-place="${j}">${label}</button>`).join('')}</fieldset>`).join('') :
      options.map((label,i) => `<button data-index="${i}">${image('depot')}${label}</button>`).join('') + adjust}
    <div class="dispatch-report" aria-live="polite"></div></div>
    <div class="practice-controls"><button class="check-plan">${repair ? t('Start refining','Lancer le raffinage') : t('Store crates','Déposer les caisses')}</button></div>
    <p role="status"></p>`;
  const report = host.querySelector<HTMLElement>('.dispatch-report')!;
  const status = host.querySelector<HTMLElement>('[role=status]')!;
  const confirm = host.querySelector<HTMLButtonElement>('.check-plan')!;
  const choices = host.querySelectorAll<HTMLButtonElement>('[data-index]');
  const steps = host.querySelectorAll<HTMLButtonElement>('[data-step]');
  const slider = host.querySelector<HTMLInputElement>('input');
  draft[2] ??= 600;
  function update() {
    delete host.dataset.result;
    status.textContent = '';
    let invalid = false;
    choices.forEach(button => {
      const selected = draft[Number(button.dataset.index)] === Number(button.dataset.place ?? 1);
      button.setAttribute('aria-pressed',String(selected));
      const wrong = selected && stock && button.dataset.index !== button.dataset.place;
      button.setAttribute('aria-invalid', String(wrong));
      invalid ||= wrong;
    });
    let hint = '';
    if (stock) {
      const count = (place: number) => (draft[0] === place ? 6 : 0) + (draft[1] === place ? 12 : 0);
      report.innerHTML = `<strong>${destinations[0]} · ${count(0)} &nbsp; / &nbsp; ${destinations[1]} · ${count(1)}</strong>`;
      if (draft[0] === 1) hint = t('The depot refuses the first shipment. Public crates cannot be reserved.', 'Le dépôt refuse le premier lot. Les caisses sorties du public ne sont plus réservables.');
      else if (draft[1] === 0) hint = t('The second shipment can still be reserved. What happens to the squad’s share if you submit it to public stock?', 'Le deuxième lot peut encore être réservé. Que devient la part de la squad si tu la déposes dans le stock public ?');
      else if (draft[0] !== 0 || draft[1] !== 1) hint = t('Select one destination for each shipment.', 'Choisis une destination pour chacun des deux lots.');
    } else {
      const amount = draft[2];
      const available = draft[0] ? 80 : 0;
      const added = amount / 2;
      const total = available + added;
      const unit = 'Bmats';
      if (slider) {
        slider.setAttribute('aria-valuetext',`${amount} → ${added} Bmats`);
        steps[0].disabled = amount === 0;
        steps[1].disabled = amount === 600;
      }
      report.innerHTML = `<div>${amount} ${t('salvage','unités de ferraille')} → ${added} Bmats</div>
        <strong>${available} + ${added} = ${total} / ${target} ${unit}</strong>
        <progress aria-label="${unit}" max="${target}" value="${Math.min(target,total)}"></progress>`;
      if (!draft[0]) hint = t('Select the depot stock before refining.', 'Sélectionne les Bmats du dépôt avant de lancer la production.');
      else if (total !== target) {
        invalid = true;
        hint = total > target
          ? t('This would produce more Bmats than requested. Reduce the amount of Salvage.', 'Tu produirais plus de Bmats que demandé. Réduis la quantité de ferraille.')
          : t('The order is still short on Bmats. Check what’s already at the depot before adding more Salvage.', 'Il manque encore des Bmats pour la commande. Tiens compte du stock au dépôt avant d’ajouter de la ferraille.');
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
      t('12 crates reserved, 6 available to everyone.', '12 caisses réservées, 6 à disposition de tous.'));
    onChange();
  };
  update();
}
