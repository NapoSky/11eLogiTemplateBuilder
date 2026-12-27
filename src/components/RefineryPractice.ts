import { image } from '../data/learningFigures';

export function mountRefinery(host: HTMLElement, fr: boolean, draft: number[], onChange: () => void) {
  const t = (en: string, french: string) => fr ? french : en;
  const target = 30;
  const perLot = 10;
  const componentsPerRmat = 20;
  let lots = draft[0] ?? 0;
  host.innerHTML = `
    <strong>${t('At the refinery · Order for 30 Rmats', 'À la raffinerie · Commande de 30 Rmats')}</strong>
    <p>${t('Each Rmat costs 20 components. For this run, Justin’s crew packs them in lots of 200.',
      'Il faut 20 composants pour fabriquer un Rmat. Pour cette livraison, Jean regroupe les composants par lots de 200.')}</p>
    <div class="refinery-recipe">
      <div>${image('components')}<b>200 ${t('components','composants')}</b></div>
      <strong>→</strong>
      <div>${image('rmat')}<b>10 Rmats</b></div>
    </div>
    <p class="run-hint">${t('Add one lot at a time until you have exactly 30 Rmats.', 'Ajoute les lots un par un pour obtenir exactement 30 Rmats.')}</p>
    <div class="refinery-controls">
      <button class="remove-lot">${t('− Remove a lot','− Retirer un lot')}</button>
      <button class="add-lot">${t('+ Add a lot','+ Ajouter un lot')}</button>
    </div>
    <div class="refinery-report" aria-live="polite"></div>
    <div class="practice-controls"><button class="check-plan">${t('Start refining','Lancer le raffinage')}</button></div>
    <p role="status"></p>`;
  const add = host.querySelector<HTMLButtonElement>('.add-lot')!;
  const remove = host.querySelector<HTMLButtonElement>('.remove-lot')!;
  const submit = host.querySelector<HTMLButtonElement>('.check-plan')!;
  const report = host.querySelector<HTMLElement>('.refinery-report')!;
  const status = host.querySelector<HTMLElement>('[role=status]')!;
  const update = () => {
    draft[0] = lots;
    delete host.dataset.result;
    status.textContent = '';
    const produced = lots * perLot;
    const remaining = target - produced;
    const hint = remaining > 0 ? t('The planned output is below the order. Check what one lot yields.', 'La production prévue ne couvre pas la commande. Vérifie ce que donne un lot.')
      : remaining < 0 ? t('The planned output exceeds the order. Reduce the number of lots.', 'La production prévue dépasse la commande. Réduis le nombre de lots.')
      : t('Order ready. Start refining!', 'La commande est prête. Lance le raffinage !');
    report.innerHTML = `<strong>${lots} lot${lots > 1 || (!fr && !lots) ? 's' : ''} · ${produced * componentsPerRmat} ${t('components','composants')} → ${produced} / ${target} Rmats</strong>
      <progress aria-label="Rmats" value="${Math.min(target,produced)}" max="${target}"></progress><div class="${remaining < 0 ? 'mission-error' : ''}">${hint}</div>`;
    remove.disabled = lots === 0;
    add.disabled = produced > target;
    submit.disabled = remaining !== 0;
    onChange();
  };
  add.onclick = () => { lots++; update(); };
  remove.onclick = () => { lots--; update(); };
  submit.onclick = () => {
    host.dataset.result = 'correct';
    status.textContent = t('✓ 600 components for 30 Rmats. “That’s the last of it, Case. Back to the garage!”',
      '✓ 600 composants pour 30 Rmats. « On a tout ce qu’il faut, Pigeokune. Retour au garage ! »');
    onChange();
  };
  update();
}
