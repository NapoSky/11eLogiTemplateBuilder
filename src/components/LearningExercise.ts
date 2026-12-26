import { store } from '../store';
import { mpfOrderCost } from '../services/mpfCalculator';
import { emptyFacilityMission, emptyFacilityProfile, planFacilities } from '../services/facilitiesPlanner';
import { loadFacilitiesCatalog } from '../services/facilitiesStorage';
import type { FacilitiesCatalog } from '../services/facilitiesCatalog';

export function shellPlan(catalog: FacilitiesCatalog, available: number) {
  const shells = catalog.items.find(item => item.name === '120mm');
  const cm = catalog.items.find(item => item.name === 'Construction Materials');
  if (!shells || !cm) return;
  const mission = emptyFacilityMission();
  mission.objectives.push({ itemId: shells.id, quantity: 30 });
  mission.available[cm.id] = available;
  const plan = planFacilities(catalog, mission, emptyFacilityProfile());
  if (plan.errors.length || !plan.steps.some(step => step.item.id === shells.id)) return;
  return {
    make: plan.steps.find(step => step.item.id === cm.id)?.produced ?? 0,
    salvage: plan.supplies.find(s => s.item.name === 'Salvage')?.amount ?? 0,
    hemats: plan.supplies.find(s => s.item.name === 'Heavy Explosive Powder')?.amount ?? 0,
  };
}

export function mountExercise(host: HTMLElement, fr: boolean) {
  const t = (en: string, french: string) => fr ? french : en;
  const mpf = host.dataset.exercise === 'mpf';
  const unavailable = () => { host.textContent = t('Example unavailable. Reload the guide to retry.', 'Exemple indisponible. Recharge la fiche pour réessayer.'); };
  const title = mpf ? t('120 mm · Compare MPF orders', '120 mm · Comparer les commandes MPF')
    : t('30 × 120 mm · Large Shell Factory', '30 obus de 120 mm · Large Shell Factory');
  const field = mpf ? t('Crates needed', 'Caisses à produire') : t('Construction materials in stock', 'Matériaux de construction en stock');
  const choices = mpf ? [6, 9] : [0, 30, 60];
  host.innerHTML = `<header><strong>${title}</strong><label>${field}
    <select>${choices.map(n => `<option>${n}</option>`).join('')}</select></label></header>
    <output aria-live="polite"></output>
    ${mpf ? '' : `<p>${t('With the standard Materials Factory recipe, using stored CM reduces salvage demand. The shells still need the same amount of HEmats.', 'Avec la recette de base de la Materials Factory, utiliser les CM en stock réduit le salvage à récolter. Les obus demandent toujours autant de HEmats.')}</p>`}`;
  const input = host.querySelector('select')!;
  const output = host.querySelector('output')!;
  const stat = (name: string, value: string) => `<span>${name}<b>${value}</b></span>`;
  if (mpf) {
    const item = store.mpfData.find(entry => entry.itemName === '120mm');
    if (!item || item.maxCrates < 9) return unavailable();
    const update = () => {
      const crates = Number(input.value);
      const orders = crates / 3;
      const group = mpfOrderCost(item.cost, crates);
      const small = mpfOrderCost(item.cost, 3);
      const cost = (b: number, h: number) => `${b} Bmats · ${h} HEmats`;
      const unit = t('crates', 'caisses');
      output.innerHTML = stat(`${orders} × 3 ${unit}`, cost(orders * small.bmat, orders * small.hemat))
        + stat(`1 × ${crates} ${unit}`, cost(group.bmat, group.hemat))
        + stat(t('Saved by grouping', 'Économie en regroupant'), cost(orders * small.bmat - group.bmat, orders * small.hemat - group.hemat));
    };
    input.onchange = update;
    update();
    return;
  }
  input.disabled = true;
  output.textContent = t('Loading recipes…', 'Chargement des recettes…');
  loadFacilitiesCatalog().then(catalog => {
    const update = () => {
      const result = shellPlan(catalog, Number(input.value));
      if (!result) return unavailable();
      output.innerHTML = stat(t('CM to produce', 'CM à produire'), `${result.make} CM`)
        + stat(t('Salvage to gather', 'Salvage à récolter'), String(result.salvage))
        + stat(t('Explosives to bring', 'Explosifs à apporter'), `${result.hemats} HEmats`);
    };
    input.disabled = false;
    input.onchange = update;
    update();
  }).catch(unavailable);
}
