import { mountFacility, type FacilityId } from './FacilityPractice';
import { mountBunkers } from './BunkerDispatch';
import { mountDispatch, type Dispatch } from './DispatchPractice';
import { mountRefinery } from './RefineryPractice';
import { bindDrag } from './PracticeDrag';
import { image, type Icon } from '../data/learningFigures';
import type { Guide } from '../data/fieldGuides';

type Pair = [string, string];
type Part = [Icon, string, string, number?];
type Task = { brief: Pair; parts: Part[]; outcome: Pair; capacity?: number; sequenceFeedback?: Pair[] };
export const tasks: Record<FacilityId, { kind: 'facility' }> & Record<Exclude<Guide, FacilityId>, Task | { kind: 'refinery' | 'macro' | Dispatch }> = {
  bases: {
    brief: ['Start at the salvage field. The refinery supplies the factory, which makes the Soldier Supplies (shirts) needed for respawns.', 'Pars du champ de ferraille. La raffinerie fournit les matériaux à l’usine, qui fabrique les « shirts » nécessaires aux réapparitions.'],
    parts: [['salvage','Gather salvage','Récolter la ferraille'],['bmat','Refine salvage into Bmats at the Refinery','Raffiner la ferraille en Bmats à la raffinerie'],['shirts','Use Bmats to make shirts at the Factory','Fabriquer les shirts à l’usine avec les Bmats'],['truck','Deliver to the base','Livrer la base']],
    sequenceFeedback: [
      ['Start at the Salvage field. You need raw material before you can use the Refinery.', 'Commence au champ de ferraille pour avoir de quoi alimenter la raffinerie.'],
      ['Take the Salvage to the Refinery. The Factory needs Bmats to make shirts.', 'Amène la ferraille à la raffinerie. L’usine a besoin de Bmats pour fabriquer les shirts.'],
      ['The Bmats are ready. Turn them into shirts at the Factory before heading to the bunker.', 'Les Bmats sont prêts. Transforme-les en shirts à l’usine avant de partir au bunker.'],
      ['The shirts are ready. Take them to the bunker so the infantry can respawn.', 'Les shirts sont prêts. Livre-les au bunker pour que l’infanterie puisse réapparaître.'],
    ],
    outcome: ['The base can now use your supplies for respawns.', 'La base peut maintenant utiliser ta livraison pour les réapparitions.'],
  },
  farm: { kind: 'refinery' },
  production: { kind: 'production' },
  stocks: { kind: 'stocks' },
  transport: {
    brief: ['The bunker has enough rifles. Load 5 crates of shirts for respawns, 4 of Bmats for repairs, 2 of 7.62 mm and 1 of bandages. Split the last 3 slots between extra shirts and Bmats as you see fit. Only leave with a full truck.',
      'Le bunker a assez de fusils. Charge 5 caisses de shirts pour les réapparitions, 4 de Bmats pour les réparations, 2 de 7,62 mm et 1 de bandages. Complète les 3 dernières places avec des shirts ou des Bmats, à toi de choisir. Départ à 15/15 uniquement.'],
    capacity: 15, parts: [
      ['shirts','Shirts','Shirts',5], ['bmat','Bmats','Bmats',4],
      ['ammo','7.62 mm','7,62 mm',2], ['bandage','Bandages','Bandages',1],
    ],
    outcome: ['Full truck. You covered respawns, repairs, ammunition and first aid. Check the route before leaving.',
      'Camion plein. Tu couvres les réapparitions, les réparations, les munitions et les soins. Vérifie la route avant de partir.'],
  },
  msup: { kind: 'facility' },
  ammo: { kind: 'facility' },
  ikf: { kind: 'facility' },
  facilities: {
    brief: ['Move the shipment from the workshop to the bunker. The depot converts disassembled crates into standard ones.', 'Achemine les caisses de l’atelier au bunker. Au dépôt, les caisses démontées deviennent des caisses standard.'],
    parts: [['crate','Collect disassembled crates','Retirer les caisses démontées'],['depot','Submit at a depot or seaport','Soumettre au dépôt ou au port'],['truck','Withdraw standard crates','Retirer les caisses standard'],['radio','Supply the base','Ravitailler la base']],
    sequenceFeedback: [
      ['Collect the workshop’s disassembled crates before making the depot stop.', 'Récupère les caisses démontées à l’atelier avant de passer au dépôt.'],
      ['The bunker refuses disassembled crates. Submit them at a Storage Depot or Seaport.', 'Le bunker refuse les caisses démontées. Dépose-les dans un Storage Depot ou un Seaport.'],
      ['The depot now has standard crates. Withdraw them before heading to the bunker.', 'Les caisses sont maintenant au format standard. Retire-les du dépôt avant de partir au bunker.'],
      ['The crates are now accepted by the bunker. Finish the run by submitting them there.', 'Le bunker accepte maintenant les caisses. Termine la rotation en les déposant sur place.'],
    ],
    outcome: ['The depot converts the shipment into crates the base accepts.', 'Le passage au dépôt rend les caisses utilisables par la base.'],
  },
  macro: { kind: 'macro' },
  guerre: {
    brief: ['You are the only driver. Collect the builders’ order before the front-line order. Deliver in the same order, then report back.', 'Tu es le seul chauffeur. Retire la commande des builders puis celle du front. Livre dans le même ordre puis confirme par radio.'],
    parts: [['bmat','Load building materials','Charger les matériaux'],['rifle','Load weapons','Charger les armes'],['shovel','Unload at the building site','Livrer le chantier'],['truck','Unload at the front','Livrer le front'],['radio','Report both deliveries','Confirmer les deux livraisons']],
    sequenceFeedback: [
      ['The builders are your first stop. Load their construction materials before the weapons.', 'Le chantier passe en premier. Charge ses matériaux avant les armes.'],
      ['The builders’ materials are aboard. Collect the weapons for the second stop before you leave.', 'Les matériaux sont chargés. Prends les armes destinées au deuxième arrêt avant de partir.'],
      ['The builders are waiting to start. Unload the construction materials at their site first.', 'Les builders attendent pour démarrer. Décharge les matériaux au chantier en premier.'],
      ['The builders are supplied. Take the weapons to the front before you report back.', 'Les builders sont ravitaillés. Livre les armes au front avant de faire ton compte rendu.'],
      ['Both stops are supplied. Confirm both deliveries on the radio so the squad can close the requests.', 'Les deux livraisons sont faites. Confirme-les à la radio pour que la squad puisse clôturer les demandes.'],
    ],
    outcome: ['Builders can start work while the truck continues to the front.', 'Les builders peuvent commencer pendant que le camion poursuit sa route.'],
  },
  start: {
    brief: ['Follow the squad order. Emats first, then two loads of Bmats. Repeat the first two loads and finish with diesel.', 'Ordre du chef de squad. Commence par les Emats, puis deux chargements de Bmats. Répète les deux premiers chargements et termine par le diesel.'],
    parts: [['emat','Emats','Emats'],['bmat','Bmats','Bmats'],['bmat','Bmats','Bmats'],['emat','Emats','Emats'],['bmat','Bmats','Bmats'],['diesel','Diesel','Diesel']],
    sequenceFeedback: [
      ['Start with Emats. They take longer to refine and the first Mammons depend on them.', 'Commence par les Emats. Ils prennent plus longtemps à raffiner et servent aux premiers Mammons.'],
      ['The first Emats are refining. Start the first of two Bmat loads for construction.', 'Les premiers Emats sont en cours de raffinage. Lance le premier des deux lots de Bmats pour la construction.'],
      ['The construction order needs a second Bmat load before the next batch of explosives.', 'Le chantier attend un deuxième chargement de Bmats avant le prochain lot d’explosifs.'],
      ['The first two Bmat loads are covered. Return to Emats for the next grenade order.', 'Les deux premiers lots de Bmats sont prévus. Reviens aux Emats pour la prochaine commande de grenades.'],
      ['Complete the construction stock with the last Bmat load before refining fuel.', 'Complète le stock de construction avec le dernier chargement de Bmats avant de raffiner le carburant.'],
      ['The materials are covered. Use the last rotation for Diesel so the trucks can keep running.', 'Les matériaux sont prévus. Garde la dernière rotation pour le Diesel des camions.'],
    ],
    outcome: ['Two loads for explosives, three for building materials and one for fuel keep the opening rotations moving.', 'Deux chargements pour les explosifs, trois pour les matériaux et un pour le carburant assurent les premières rotations.'],
  },
  primo: {
    brief: ['Rebuild the lead truck of the three-truck convoy. Ten crates for respawns, one of rifles, two of ammo and two of anti-tank grenades.', 'Recompose le camion de tête du convoi à trois. Dix caisses de shirts, une de fusils, deux de munitions et deux de grenades antichars.'],
    capacity:15, parts: [['shirts','Shirts','Shirts',10],['rifle','Rifles','Fusils',1],['ammo','Ammo','Munitions',2],['sticky','AT grenades','Grenades AT',2]],
    outcome: ['The first truck covers respawns and defence even if the second is delayed.', 'Le premier camion assure les réapparitions et la défense même si le deuxième tarde.'],
  },
  regles: {
    brief: ['Hand over a new reserve to the next shift. Start with the naming rules and finish with the first timer update.', 'Transmets une nouvelle réserve à la relève. Commence par le nom et termine par la première mise à jour du délai.'],
    parts: [['radio','Check existing names','Vérifier les noms existants'],['depot','Create the reserve','Créer la réserve'],['crate','Register the code with the bot','Enregistrer le code auprès du bot'],['truck','Refresh in game','Rafraîchir en jeu'],['radio','React to the bot message','Réagir au message du bot']],
    sequenceFeedback: [
      ['Check the existing names before creating the reserve so the next driver can find the right one.', 'Vérifie les noms déjà utilisés avant de créer la réserve pour que la relève retrouve la bonne.'],
      ['You’ve checked the names. Create the reserve in game to obtain its code.', 'Les noms sont vérifiés. Crée la réserve en jeu pour obtenir son code.'],
      ['The reserve exists. Register its code with the bot so the next shift can find it.', 'La réserve existe. Enregistre son code auprès du bot pour que la relève puisse la retrouver.'],
      ['The code is registered. Refresh the reserve in game to extend its actual timer.', 'Le code est enregistré. Rafraîchis la réserve en jeu pour prolonger son délai réel.'],
      ['The timer has been extended in game. React to the bot message to pass on the new expiry.', 'Le délai est prolongé en jeu. Réagis au message du bot pour transmettre la nouvelle échéance.'],
    ],
    outcome: ['The next driver can find the reserve and trust its timer.', 'Le prochain chauffeur peut retrouver la réserve et se fier au délai.'],
  },
  outils: {
    brief: ['Start from a blank checklist. Compare it with the depot, calculate the shortfall in production and share the briefing last.', 'Pars d’une liste vierge. Compare-la au dépôt, prépare la production manquante puis partage le briefing.'],
    parts: [['crate','Template','Template'],['depot','Stockpiles','Stockpiles'],['bmat','Production','Production'],['radio','Discord','Discord']],
    sequenceFeedback: [
      ['Start in Template to define the target. You need that list before comparing with the depot.', 'Commence dans Template pour définir le stock cible. Il te faut cette liste avant de comparer avec le dépôt.'],
      ['The target is ready. Compare it with the depot CSV in Stockpiles to identify what’s missing.', 'La liste cible est prête. Compare-la au CSV du dépôt dans Stockpiles pour identifier les manques.'],
      ['Use the shortfall from Stockpiles to build the order in Production. Existing stock is already covered.', 'Reprends les manques relevés dans Stockpiles pour préparer la commande dans Production. Le stock déjà disponible est pris en compte.'],
      ['The production plan is ready. Share it on Discord so each driver knows what remains to be done.', 'La production est chiffrée. Partage le plan sur Discord pour dire aux chauffeurs ce qu’il reste à faire.'],
    ],
    outcome: ['Drivers see the actual shortfall instead of the full target.', 'Les chauffeurs voient le manque réel au lieu de l’objectif total.'],
  },
};

export const path = Object.keys(tasks) as (Guide | FacilityId)[];

export function mountPractice(host: HTMLElement, id: Guide | FacilityId, fr: boolean, draft: number[], onChange: () => void) {
  if (id === 'msup' || id === 'ammo' || id === 'ikf') return mountFacility(host,id,fr,draft,onChange);
  const task = tasks[id];
  if ('kind' in task) return task.kind === 'macro' ? mountBunkers(host, fr, draft, onChange)
    : task.kind === 'refinery'
    ? mountRefinery(host, fr, draft, onChange)
    : mountDispatch(host, task.kind, fr, draft, onChange);
  const { parts, capacity } = task;
  const lang = fr ? 1 : 0;
  const label = (index: number) => String(parts[index][fr ? 2 : 1]);
  const numeric = !!capacity;
  const expected = parts.map(part => part[3] ?? parts.findIndex(other => other[1] === part[1]));
  const flexible = (i: number) => id === 'transport' && ['shirts','bmat'].includes(parts[i][0]);
  const matches = (i: number) => {
    const n = draft[i];
    return Number.isInteger(n) && (flexible(i) ? n >= expected[i] : n === expected[i]);
  };
  const actions = [...new Set(expected)];
  const bank = [...actions.filter((_,i) => i%2), ...actions.filter((_,i) => !(i%2))];
  const history: number[][] = [];
  const hint = capacity ? (fr ? 'Glisse les caisses dans le camion ou saisis les quantités. Clique sur une caisse chargée pour la retirer.' : 'Drag crates into the truck or enter quantities. Click a loaded crate to unload it.') :
    (fr ? 'Glisse chaque action dans une case numérotée ou clique pour la placer. Déplace les cartes pour les échanger.' : 'Drag actions into numbered slots or click to place them. Drag cards to swap them.');
  host.innerHTML = `<strong>${task.brief[lang]}</strong>
    <p class="run-hint">${hint}</p>
    <div class="practice-bank">${numeric ? parts.map(([icon],i) =>
      `<div class="practice-quantity">${capacity ? `<button data-drag="${i}">${image(icon)}${label(i)}</button>` : `${image(icon)}${label(i)}`}
      <input aria-label="${label(i)}" type="number" min="0" step="1" inputmode="numeric" value="${draft[i] ?? 0}"><output></output></div>`).join('') :
      bank.map(i => `<button data-drag="${i}">${image(parts[i][0])}${label(i)}</button>`).join('')}</div>
    <div class="practice-plan"></div>
    <div class="practice-controls"><button class="check-plan">${fr ? 'Vérifier mon plan' : 'Check my plan'}</button>
    <button class="undo-plan">${numeric ? (fr ? 'Effacer' : 'Clear') : (fr ? 'Annuler la dernière action' : 'Undo last action')}</button></div>
    <p role="status"></p>`;
  const inputs = host.querySelectorAll('input');
  const buttons = host.querySelectorAll<HTMLButtonElement>('.practice-bank button');
  const status = host.querySelector<HTMLElement>('[role=status]')!;
  const plan = host.querySelector<HTMLElement>('.practice-plan')!;
  const crates = Array<number>(capacity ?? 0).fill(-1);
  const total = () => draft.reduce((sum,n) => sum + (n || 0),0);
  const update = () => {
    status.classList.remove('mission-error');
    status.textContent = '';
    delete host.dataset.result;
    host.querySelectorAll('.needs-fix').forEach(el => el.classList.remove('needs-fix'));
    if (capacity) {
      inputs.forEach((input,i) => {
        const amount = draft[i] || 0;
        const output = input.nextElementSibling!;
        output.textContent = (matches(i) ? '✓ ' : '') + amount + ' / ' + expected[i] + (flexible(i) ? '+' : '');
      });
      // Preserve manually placed crates while synchronizing quantity edits.
      const remaining = parts.map((_,i) => Math.max(0, Math.floor(draft[i] || 0)));
      crates.forEach((item,slot) => {
        if (item < 0) return;
        if (remaining[item]) remaining[item]--;
        else crates[slot] = -1;
      });
      crates.forEach((item,slot) => {
        if (item >= 0) return;
        const next = remaining.findIndex(n => n > 0);
        if (next >= 0) {
          crates[slot] = next;
          remaining[next]--;
        }
      });
      plan.innerHTML = `<div class="practice-slots">${Array.from({length:capacity},(_,i) => {
        const item = crates[i];
        return item < 0 ? `<span data-slot="${i}">+</span>` :
          `<button data-slot="${i}" data-item="${item}" aria-label="${fr ? 'Retirer' : 'Remove'} ${label(item)}">${image(parts[item][0])}</button>`;
      }).join('')}</div>${total()} / ${capacity} ${fr ? 'places' : 'slots'}`;
    } else if (!numeric) {
      const placed = draft.filter(n => n >= 0).length;
      host.querySelector<HTMLButtonElement>('.undo-plan')!.disabled = !history.length && !draft.length;
      plan.innerHTML = `<div class="order-count">${placed} / ${parts.length} ${fr ? 'étapes placées' : 'steps placed'}</div>` + '<div class="practice-order">' + parts.map((_,i) => {
        const item = draft[i];
        const card = item >= 0 ? image(parts[item][0]) + label(item) : (fr ? 'Déposer ici' : 'Drop here');
        return `<button data-slot="${i}" ${item >= 0 ? 'data-drag="'+item+'"' : 'disabled'}><b>${i+1}</b>${card}</button>`;
      }).join('') + '</div>';
      buttons.forEach((button,i) => {
        button.disabled = draft.filter(n => n === bank[i]).length >= expected.filter(n => n === bank[i]).length;
      });
    }
    onChange();
  };
  const changeCargo = (item: number, delta: number) => {
    if (delta > 0 && total() >= capacity!) {
      status.classList.add('mission-error');
      status.textContent = fr ? 'Camion plein. Retire une caisse.' : 'Truck full. Remove a crate.';
      return;
    }
    draft[item] = Math.max(0,(draft[item] || 0) + delta);
    inputs[item].value = String(draft[item]);
    update();
  };
  const place = (source: HTMLElement, slot: number) => {
    const item = Number(source.dataset.drag);
    if (capacity) {
      if (crates[slot] === -1 && total() < capacity) crates[slot] = item;
      return changeCargo(item,1);
    }
    const from = source.dataset.slot;
    if (slot < 0 || slot === Number(from)) return;
    history.push([...draft]);
    if (from !== undefined) draft[Number(from)] = draft[slot] ?? -1;
    draft[slot] = item;
    update();
  };
  bindDrag(host,place);
  plan.onclick = event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-slot]');
    if (!button) return;
    if (capacity) {
      crates[Number(button.dataset.slot)] = -1;
      return changeCargo(Number(button.dataset.item),-1);
    }
    history.push([...draft]);
    draft[Number(button.dataset.slot)] = -1;
    update();
  };
  inputs.forEach((input,i) => input.oninput = () => {
    input.classList.remove('needs-fix');
    draft[i] = input.valueAsNumber;
    update();
  });
  buttons.forEach(button => button.onclick = () => place(button,capacity ? -1 : parts.findIndex((_,i) => !(draft[i] >= 0))));
  host.querySelector<HTMLButtonElement>('.undo-plan')!.onclick = () => {
    if (numeric) {
      inputs.forEach(input => input.value = '');
      draft.length = 0;
    } else if (history.length) draft.splice(0,draft.length,...history.pop()!);
    else draft.pop();
    update();
  };
  host.querySelector<HTMLButtonElement>('.check-plan')!.onclick = () => {
    status.classList.remove('mission-error');
    const wrong = expected.findIndex((_,i) => !matches(i));
    const full = !capacity || total() === capacity;
    host.dataset.result = wrong < 0 && full ? 'correct' : 'retry';
    if (wrong >= 0) {
      const field = capacity ? inputs[wrong] : plan.querySelector('[data-slot="'+wrong+'"]');
      field?.classList.add('needs-fix');
    }
    if (capacity && total() > capacity) status.textContent = fr
      ? `Camion surchargé à ${total()}/${capacity}. Retire le surplus sans passer sous les quantités demandées.`
      : `Truck overloaded at ${total()}/${capacity}. Remove the excess while keeping the requested quantities.`;
    else if (wrong < 0 && !full) {
      const remaining = capacity! - total();
      status.textContent = fr ? `Départ impossible. Places libres : ${remaining}. Complète avec des shirts ou des Bmats.`
        : `Truck not ready. Empty slots: ${remaining}. Add shirts or Bmats.`;
    }
    else if (wrong < 0) status.textContent = '✓ ' + task.outcome[lang];
    else if (!numeric) {
      const prefix = fr ? `Étape ${wrong+1}.` : `Step ${wrong+1}.`;
      status.textContent = `${prefix} ${task.sequenceFeedback?.[wrong]?.[lang] ?? label(expected[wrong])}`;
    }
    else {
      const n = draft[wrong] ?? 0;
      const name = label(wrong);
      const target = expected[wrong];
      const minimum = flexible(wrong);
      if (!Number.isInteger(n) || n < 0) {
        status.textContent = fr ? `${name} · saisis un nombre entier de caisses.` : `${name} · enter a whole number of crates.`;
      } else {
        const qualifier = minimum ? (fr ? 'au moins ' : 'at least ') : '';
        const change = n < target ? (fr ? 'Ajoute des caisses.' : 'Add crates.') : (fr ? 'Retire le surplus.' : 'Remove the excess.');
        status.textContent = fr ? `${name} · ${n} dans le camion, ${qualifier}${target} demandé. ${change}`
          : `${name} · ${n} loaded, ${qualifier}${target} requested. ${change}`;
      }
    }
    onChange();
  };
  update();
}
