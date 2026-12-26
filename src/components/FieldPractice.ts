import { bindDrag } from './PracticeDrag';
import { image, type Icon } from '../data/learningFigures';
import type { Guide } from '../data/fieldGuides';

type Pair = [string, string];
type Part = [Icon, string, string, number?];
type Task = { brief: Pair; parts: Part[]; outcome: Pair; capacity?: number };
export const tasks: Record<Guide, Task> = {
  bases: {
    brief: ['Trace a shipment of shirts from raw material to respawn.', 'Retrace le trajet des shirts depuis la matière première jusqu’à la réapparition.'],
    parts: [['salvage','Gather salvage','Récolter la ferraille'],['bmat','Refine Bmats','Raffiner les Bmats'],['shirts','Make shirts at the factory','Produire les shirts en usine'],['truck','Deliver to the base','Livrer la base']],
    outcome: ['The base can now use your supplies for respawns.', 'La base peut maintenant utiliser ta livraison pour les réapparitions.'],
  },
  farm: {
    brief: ['The garage needs 30 Rmats. One batch uses 200 components for 10 Rmats. Plan the collection and refinery output.', 'Le garage demande 30 Rmats. Un lot de 200 composants donne 10 Rmats. Prépare la collecte et la sortie de raffinerie.'],
    parts: [['components','Components to gather','Composants à récolter',600],['rmat','Batches to refine','Lots à raffiner',3]],
    outcome: ['Three full batches supply the garage without a second collection.', 'Trois lots complets couvrent la demande du garage.'],
  },
  production: {
    brief: ['Update from the depot! Of the 300 Bmats needed, 80 are now available. Recalculate before starting the queue.', 'Le dépôt vient de retrouver 80 des 300 Bmats nécessaires. Recalcule avant de lancer la file.'],
    parts: [['bmat','Bmats still needed','Bmats manquants',220],['salvage','Salvage to refine','Ferraille à raffiner',440]],
    outcome: ['You saved 160 salvage by checking stock before production.', 'La vérification du stock a économisé 160 unités de ferraille.'],
  },
  stocks: {
    brief: ['Sort 18 crates. Six came from public storage. Reserve every other crate, all marked reservable.', 'Trie 18 caisses. Six viennent du public. Réserve toutes les autres, marquées réservables.'],
    parts: [['depot','Public stock','Stock public',6],['crate','Private reserve','Réserve privée',12]],
    outcome: ['The squad has 12 crates secured. Six remain available to everyone.', 'L’escouade dispose de 12 caisses réservées. Six restent accessibles à tous.'],
  },
  transport: {
    brief: ['Load the 12 requested crates. The bunker wants 4 rifle crates and twice as many ammo crates. Leave room for a pickup.', 'Charge les 12 caisses demandées. Le bunker veut 4 caisses de fusils et deux fois plus de munitions. Garde de la place pour un retrait en route.'],
    capacity:15, parts: [['rifle','Rifles','Fusils',4],['ammo','7.62 mm','7,62 mm',8]],
    outcome: ['Three slots remain for the pickup. Confirm the road before leaving.', 'Il reste trois places pour le retrait. Confirme la route avant le départ.'],
  },
  facilities: {
    brief: ['A shipment of disassembled crates is ready. Put the last mile in order, starting at the workshop.', 'Des caisses démontées sont prêtes. Organise le dernier trajet depuis l’atelier.'],
    parts: [['crate','Collect disassembled crates','Retirer les caisses démontées'],['depot','Submit at a depot or seaport','Soumettre au dépôt ou au port'],['truck','Withdraw standard crates','Retirer les caisses standard'],['radio','Supply the base','Ravitailler la base']],
    outcome: ['The depot converts the shipment into crates the base accepts.', 'Le passage au dépôt rend les caisses utilisables par la base.'],
  },
  macro: {
    brief: ['Target 100 crates. You have 45. Only 10 of the 15 incoming crates are now confirmed. Plan the missing order and its trips using 15-slot trucks.', 'Objectif de 100 caisses. Tu en as 45. Seules 10 des 15 en route sont encore confirmées. Planifie la commande manquante et ses trajets en camions de 15 places.'],
    parts: [['crate','Order in crates','Caisses à commander',45],['truck','Minimum trips for this order','Trajets minimum pour cette commande',3]],
    outcome: ['45 on site + 10 confirmed + 45 ordered covers the target even if the late truck never arrives.', '45 sur place + 10 confirmées + 45 commandées couvrent le besoin même si le retardataire ne vient pas.'],
  },
  guerre: {
    brief: ['You are the only driver. Collect the builders’ order before the front-line order. Deliver in the same order, then report back.', 'Tu es le seul chauffeur. Retire la commande des builders puis celle du front. Livre dans le même ordre puis confirme par radio.'],
    parts: [['bmat','Load building materials','Charger les matériaux'],['rifle','Load weapons','Charger les armes'],['shovel','Unload at the building site','Livrer le chantier'],['truck','Unload at the front','Livrer le front'],['radio','Report both deliveries','Confirmer les deux livraisons']],
    outcome: ['Builders can start work while the truck continues to the front.', 'Les builders peuvent commencer pendant que le camion poursuit sa route.'],
  },
  start: {
    brief: ['Rebuild the six-load opening queue from the 11e plan. Pick the same resource again for repeated loads.', 'Reconstitue les six chargements du plan de départ du 11e. Clique plusieurs fois sur une ressource pour la répéter.'],
    parts: [['emat','Emats','Emats'],['bmat','Bmats','Bmats'],['bmat','Bmats','Bmats'],['emat','Emats','Emats'],['bmat','Bmats','Bmats'],['diesel','Diesel','Diesel']],
    outcome: ['Two loads for explosives, three for building materials and one for fuel keep the opening rotations moving.', 'Deux chargements pour les explosifs, trois pour les matériaux et un pour le carburant assurent les premières rotations.'],
  },
  primo: {
    brief: ['Rebuild the lead truck of the three-truck convoy. Ten crates for respawns, one of rifles, split the rest equally between ammo and anti-tank grenades.', 'Recompose le camion de tête du convoi à trois. Dix caisses de shirts, une de fusils, le reste à parts égales entre munitions et grenades antichars.'],
    capacity:15, parts: [['shirts','Shirts','Shirts',10],['rifle','Rifles','Fusils',1],['ammo','Ammo','Munitions',2],['sticky','AT grenades','Grenades AT',2]],
    outcome: ['The first truck covers respawns and defence even if the second is delayed.', 'Le premier camion assure les réapparitions et la défense même si le deuxième tarde.'],
  },
  regles: {
    brief: ['Hand over a new reserve to the next shift. Start with the naming rules and finish with the first timer update.', 'Transmets une nouvelle réserve à la relève. Commence par le nom et termine par la première mise à jour du délai.'],
    parts: [['radio','Check existing names','Vérifier les noms existants'],['depot','Create the reserve','Créer la réserve'],['crate','Register the code with the bot','Enregistrer le code auprès du bot'],['truck','Refresh in game','Rafraîchir en jeu'],['radio','React to the bot message','Réagir au message du bot']],
    outcome: ['The next driver can find the reserve and trust its timer.', 'Le prochain chauffeur peut retrouver la réserve et se fier au délai.'],
  },
  outils: {
    brief: ['Start from a blank checklist. Compare it with the depot, calculate the shortfall in production and share the briefing last.', 'Pars d’une liste vierge. Compare-la au dépôt, prépare la production manquante puis partage le briefing.'],
    parts: [['crate','Template','Template'],['depot','Stockpiles','Stockpiles'],['bmat','Production','Production'],['radio','Discord','Discord']],
    outcome: ['Drivers see the actual shortfall instead of the full target.', 'Les chauffeurs voient le manque réel au lieu de l’objectif total.'],
  },
};

export const path = Object.keys(tasks) as Guide[];

export function mountPractice(host: HTMLElement, id: Guide, fr: boolean, draft: number[], onChange: () => void) {
  const task = tasks[id];
  const { parts, capacity } = task;
  const lang = fr ? 1 : 0;
  const label = (index: number) => String(parts[index][fr ? 2 : 1]);
  const numeric = parts[0][3] !== undefined;
  const expected = parts.map(part => part[3] ?? parts.findIndex(other => other[1] === part[1]));
  const actions = [...new Set(expected)];
  const bank = [...actions.filter((_,i) => i%2), ...actions.filter((_,i) => !(i%2))];
  const history: number[][] = [];
  const hint = capacity ? (fr ? 'Glisse les caisses dans le camion ou saisis les quantités. Clique sur une caisse chargée pour la retirer.' : 'Drag crates into the truck or enter quantities. Click a loaded crate to unload it.') :
    numeric ? (fr ? 'Saisis les quantités puis vérifie ton plan.' : 'Enter quantities, then check your plan.') :
    (fr ? 'Glisse chaque action dans une case numérotée ou clique pour la placer. Déplace les cartes pour les échanger.' : 'Drag actions into numbered slots or click to place them. Drag cards to swap them.');
  host.innerHTML = `<strong>${task.brief[lang]}</strong>
    <p class="run-hint">${hint}</p>
    <div class="practice-bank">${numeric ? parts.map(([icon],i) =>
      `<div class="practice-quantity">${capacity ? `<button data-drag="${i}">${image(icon)}${label(i)}</button>` : `${image(icon)}${label(i)}`}
      <input aria-label="${label(i)}" type="number" min="0" step="1" inputmode="numeric" value="${draft[i] ?? ''}"></div>`).join('') :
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
    status.textContent = '';
    delete host.dataset.result;
    if (capacity) {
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
      plan.innerHTML = '<div class="practice-order">' + parts.map((_,i) => {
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
    const wrong = expected.findIndex((value,i) => value !== draft[i]);
    host.dataset.result = wrong < 0 ? 'correct' : 'retry';
    if (wrong < 0) status.textContent = '✓ ' + task.outcome[lang];
    else if (capacity && total() > capacity) status.textContent = fr ? 'Camion surchargé. Retire des caisses avant le départ.' : 'Truck overloaded. Remove crates before departure.';
    else if (!numeric) status.textContent = fr ? `Reprends à l’étape ${wrong+1}. Action attendue — ${label(expected[wrong])}.` : `Review step ${wrong+1}. Expected action — ${label(expected[wrong])}.`;
    else {
      const n = draft[wrong];
      const hint = !Number.isInteger(n) || n < 0 ? (fr ? 'saisis un entier positif' : 'enter a positive integer') :
        n < expected[wrong] ? (fr ? 'quantité insuffisante' : 'too few') : (fr ? 'quantité excessive' : 'too many');
      status.textContent = label(wrong) + ' — ' + hint + '.';
    }
    onChange();
  };
  update();
}
