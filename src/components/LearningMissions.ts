import type { FacilityId } from './FacilityPractice';
import type { Guide } from '../data/fieldGuides';

import type { Operation } from './LogiCampaign';

export type MissionId = Guide | FacilityId | Operation;
type Pair = [string, string];
type Mission = { question: Pair; options: Pair[]; correct: number; why: Pair; retry?: Pair };
export const missions: Record<MissionId, Mission> = {
  backline: {
    question: ['The import lists 90 crates of shirts. A later count finds 70 after a pickup. Another 20 are on the way. What should drive your production plan?', 'À 14 h 30, tu as importé le stock du dépôt Ouest dans le Builder. Il indiquait 90 caisses de shirts. Depuis, un convoi en a pris 20 pour le front. Il en reste 70 sur place et un autre convoi en rapporte 20 au dépôt. Comment calcules-tu le nombre de caisses à produire ?'],
    options: [['Use the import and add inbound crates','Ajouter les 20 caisses en route aux 90 affichées dans le Builder'],['Use the latest count, add confirmed arrivals and anticipate withdrawals','Partir des 70 caisses sur place, ajouter les 20 attendues et prévoir ce que les chauffeurs emporteront au front'],['Deduct the earlier pickup from the latest count','Enlever les 20 caisses déjà parties des 70 encore au dépôt']],
    correct: 1, why: ['The count already includes the pickup. You expect 90 crates before the next withdrawal.', 'Les 70 caisses comptées au dépôt tiennent déjà compte du premier convoi. Avec les 20 en route, tu disposeras de 90 caisses pour ravitailler le front et constituer le stock demandé.'],
  },
  orders: {
    question: ['The op lead prioritises the bridge. The ridge driver arrives in 15 minutes. How do you handle both calls?', 'Le lead op donne la priorité au pont. Le chauffeur de la crête arrive dans 15 minutes. Comment traites-tu les deux demandes ?'],
    options: [['Serve the bridge and set aside the ridge allocation','Charger le camion pour le pont et mettre de côté les caisses destinées à la crête'],['Split the truck equally between both fronts','Partager le camion à parts égales'],['Send everything to the bridge and refill later','Tout affecter au pont et refaire le stock ensuite']],
    correct: 0, why: ['Meet the bridge minimums first. Protect the next run before filling spare slots.', 'Charge d’abord les quantités demandées au pont. Avant de remplir les places restantes, vérifie que le second chauffeur aura assez de caisses pour la crête.'],
  },
  reroute: {
    question: ['At 18:32 you are safe at the depot. The southern detour takes 14 minutes. What do you tell the op lead?', 'À 18 h 32, tu es à l’abri au dépôt. Le détour sud prend 14 minutes. Que transmets-tu au lead op ?'],
    options: [['Bridge at 18:40. Requesting escort on the direct road.','Pont à 18 h 40. Je demande une escorte sur la route directe.'],['15 crates at West. Direct road unsafe. ETA 18:46 via south. Can the bridge hold?', '15 caisses à l’Ouest. Partisans sur la route directe. Par le sud, j’arrive à 18 h 46. Le pont peut tenir ?'],['Diverting to the ridge. Bridge delivery postponed.', 'Je pars pour la crête. Livraison du pont reportée.']],
    correct: 1, why: ['No escort is confirmed. Report the risk and a realistic ETA before changing the priority.', 'Aucune escorte confirmée. Signale la menace et donne un délai réaliste avant de changer la priorité.'],
  },
  bases: {
    question: ['The front needs shirts and the depot is empty. Where do you turn Bmats into shirts?', 'Le front demande des shirts et le dépôt est vide. Où transformer les Bmats en shirts ?'],
    options: [['Refinery','Raffinerie'],['Factory','Usine']],
    correct: 1, why: ['At the Refinery, salvage becomes Bmats. At the Factory, use those Bmats to make Soldier Supplies.', 'À la raffinerie, la ferraille devient des Bmats. À l’usine, utilise ces Bmats pour produire des Soldier Supplies.'],
  },
  msup: {
    question: ['The public order is set to Construction Materials. You have 3 MW and Salvage. What should the operator select?', 'La commande publique est réglée sur Construction Materials. Tu as 3 MW et du Salvage. Quelle recette choisis-tu ?'],
    options: [['Keep producing CM','Continuer les CM'],['Maintenance Supplies','Maintenance Supplies'],['Soldier Supplies','Soldier Supplies']],
    correct: 1, why: ['Maintenance Supplies prevent decay. CM are for construction and shirts are for respawns.', 'Les Msupps protègent les structures de la dégradation. Les CM servent à construire, les shirts à réapparaître.'],
  },
  ammo: {
    question: ['Which workshop can make the requested 120 mm shells?', 'Quel atelier peut produire les obus de 120 mm demandés ?'],
    options: [['Rocket Battery Workshop','Rocket Battery Workshop'],['Small Arms Workshop','Small Arms Workshop'],['Large Shell Factory','Large Shell Factory']],
    correct: 2, why: ['Check the upgrade before sending materials. The Large Shell Factory makes 120 mm shells. Rocket and small arms lines cannot.', 'Vérifie l’amélioration avant d’envoyer le camion. Le 120 mm se fabrique à la Large Shell Factory. Les lignes de roquettes et d’armes légères ne le proposent pas.'],
  },
  ikf: {
    question: ['The IKF has 12 MW and no upgrade. How do you start an order for standard uniforms?', 'L’IKF dispose de 12 MW et n’a aucune amélioration. Comment préparer les uniformes standards ?'],
    options: [['Use the base uniform recipe','Utiliser la recette de base'],['Install Small Arms Workshop','Installer le Small Arms Workshop'],['Move the order to the Materials Factory','Déplacer la commande à la Materials Factory']],
    correct: 0, why: ['The base IKF already makes uniforms from CM. Small Arms Workshop adds other recipes.', 'L’IKF de base fabrique déjà les uniformes à partir de CM. Le Small Arms Workshop débloque d’autres recettes.'],
  },
  facilities: {
    question: ['The base refuses a disassembled crate. Where do you take it?', 'La base refuse une caisse démontée. Où l’apporter ?'],
    options: [['Storage depot','Dépôt'],['Refinery','Raffinerie']],
    correct: 0, why: ['Submit it at a depot or seaport before the final delivery.', 'Dépose-la dans un dépôt ou au port avant la livraison finale.'],
  },
  macro: {
    question: ['What guided your decision?', 'Sur quoi as-tu fondé ta décision ?'],
    options: [['Order of radio calls','L’ordre des appels radio'],['Risk of losing a position before the next run','Le risque de perdre une position avant la prochaine rotation'],['Number of crates requested','Le nombre de caisses demandées']],
    correct: 1, why: ['Every order fills a truck. Compare how long each bunker can hold with the supplies it has.', 'Chaque commande remplit un camion. Compare le temps que chaque bunker peut tenir avec ce qu’il lui reste.'],
  },
  guerre: {
    question: ['Two squads request the same truck at war start. What do you confirm before loading?', 'Deux escouades demandent le même camion au départ. Que confirmer avant de charger ?'],
    options: [['Priority and destinations','Priorité et destinations'],['Only the total weight','Uniquement le poids total']],
    correct: 0, why: ['Coordinate the drop order with both squads to avoid leaving one waiting at the wrong place.', 'Coordonne les étapes avec les deux groupes pour éviter une attente au mauvais endroit.'],
  },
  primo: {
    question: ['The second truck is stuck at the border. What must already be on the first?', 'Le deuxième camion est bloqué à la frontière. Que doit déjà contenir le premier ?'],
    options: [['Demolition equipment','Matériel de démolition'],['Shirts and defensive gear','Shirts et matériel de défense']],
    correct: 1, why: ['The first arrivals need to respawn and hold the position immediately.', 'Les premiers arrivés doivent pouvoir réapparaître et tenir la position immédiatement.'],
  },
  outils: {
    question: ['You have a depot CSV and a target checklist. Which tab finds the missing items?', 'Tu as le CSV du dépôt et une liste cible. Quel onglet identifie les manques ?'],
    options: [['Stockpiles','Stockpiles'],['Tech','Tech']],
    correct: 0, why: ['Stockpiles compares the export to the template. Tech tracks unlocks.', 'Stockpiles compare le relevé au modèle. Tech suit les déblocages.'],
  },
  farm: {
    question: ['The garage needs refined materials (Rmats). Which field do you head for?', 'Quelle ressource dois-tu récolter pour fabriquer des matériaux raffinés (Rmats) ?'],
    options: [['Salvage','Ferraille'], ['Components','Composants'], ['Sulfur','Soufre']],
    correct: 1, why: ['Take components to the refinery for Rmats. Salvage yields basic materials and sulfur yields heavy explosives.', 'À la raffinerie, tu transformes les composants en Rmats. La ferraille sert notamment à produire des Bmats et le soufre à fabriquer des explosifs lourds.'],
  },
  production: {
    question: ['The mechanics need 300 basic materials (Bmats). Which resource goes into the refinery?', 'Les mécanos demandent 300 matériaux de base (Bmats). Quelle ressource dois-tu raffiner ?'],
    options: [['Components','Composants'],['Sulfur','Soufre'],['Salvage','Ferraille']],
    correct: 2, why: ['Components make Rmats. For Bmats, the refinery takes two salvage per unit.', 'Les composants servent à produire des Rmats. Pour un Bmat, la raffinerie consomme deux unités de ferraille.'],
  },
  stocks: {
    question: ['You took a crate from public stock by mistake. Where can you put it back?', 'Tu as retiré une caisse du stock public par erreur. Où peux-tu la remettre ?'],
    options: [['Public stock','Stock public'],['Regiment reserve','Réserve du régiment']],
    correct: 0, why: ['Once pulled from public stock, a crate cannot go into a private reserve.', 'Une caisse sortie du public ne peut plus rejoindre une réserve privée.'],
  },
  transport: {
    question: ['You need to deliver 15 crates directly to a bunker. Which vehicle do you take?', 'Tu dois livrer 15 caisses directement au bunker. Quel véhicule prends-tu ?'],
    options: [['Flatbed with a container','Flatbed avec conteneur'],['Dunne Transport','Dunne Transport']],
    correct: 1,
    why: ['The Dunne carries all 15 crates and can submit them directly to the bunker.', 'Le Dunne transporte les 15 caisses et permet de les déposer directement au bunker.'],
    retry: [
      'A Flatbed with a container cannot supply a bunker directly, even with a crane. Unload the container at a Storage Depot or Seaport, then take the crates to the bunker in a truck.',
      'Un Flatbed avec conteneur ne peut pas ravitailler directement un bunker, même avec une grue. Décharge le conteneur dans un Storage Depot ou un Seaport, puis livre les caisses en camion.',
    ],
  },
  start: {
    question: ['Emats for Mammon grenades take longer to refine than Bmats. What do you start first to get grenades out early?', 'Les Emats pour les grenades Mammon prennent plus de temps à raffiner que les Bmats. Que lances-tu en premier pour les avoir au plus tôt ?'],
    options: [['Bmats','Bmats'],['Diesel','Diesel'],['Emats','Emats']],
    correct: 2, why: ['Emats take longer. Start them early for the first Mammon grenades while later loads provide Bmats.', 'Les Emats prennent plus de temps. Lance-les tôt pour les premières grenades Mammon pendant que les chargements suivants fournissent les Bmats.'],
  },
  regles: {
    question: ['A reserve is about to expire. What do you do first?', 'Une réserve va expirer. Par quoi commences-tu ?'],
    options: [['Refresh it in game','La rafraîchir en jeu'],['React on Discord','Réagir sur Discord']],
    correct: 0, why: ['Only the in-game action extends the timer. Then update the bot message for the next driver.', 'Seule l’action en jeu prolonge le délai. Mets ensuite à jour le message du bot pour le prochain chauffeur.'],
  },
};

export function bindChoices(group: Element, fr: boolean, correct: number, feedback: string[], save: (index: number) => void, saved?: number) {
  const status = group.nextElementSibling!;
  const buttons = group.querySelectorAll('button');
  const prompt = document.createElement('p');
  prompt.className = 'run-hint';
  prompt.textContent = fr ? 'Clique sur une réponse pour vérifier ton choix.' : 'Click an answer to check your choice.';
  group.before(prompt);
  group.setAttribute('role','group');
  group.setAttribute('aria-label', prompt.previousElementSibling!.textContent!);
  const select = (index: number) => {
    save(index);
    buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(index === j)));
    const right = correct === index;
    const label = right ? (fr ? '✓ Bien joué !' : '✓ Correct!') : (fr ? '↻ Réessaie.' : '↻ Try again.');
    status.textContent = label + ' ' + feedback[index];
    group.parentElement!.dataset.result = right ? 'correct' : 'retry';
  };
  buttons.forEach((button, index) => {
    button.onclick = () => select(index);
    button.setAttribute('aria-pressed', 'false');
  });
  if (saved !== undefined) select(saved);
}

export function mountMission(article: HTMLElement, id: MissionId, fr: boolean, choices: Map<MissionId, number>, onChange: () => void) {
  const mission = missions[id];

  const lang = fr ? 1 : 0;
  const section = document.createElement('section');
  section.className = 'guide-mission';
  section.innerHTML = `<small class="step-tag">01 / 02 · ${fr ? 'Décision' : 'Decision'}</small><h3>${mission.question[lang]}</h3>
    <div class="run-options">${mission.options.map(option => `<button>${option[lang]}</button>`).join('')}</div>
    <p role="status"></p>`;
  if (id === 'macro') {
    const reasoning = document.createElement('section');
    reasoning.className = 'priority-reason';
    reasoning.append(...Array.from(section.children));
    section.append(reasoning);
  }
  article.append(section);
  const feedback = mission.options.map((_, index) =>
    (index === mission.correct ? mission.why : mission.retry ?? mission.why)[lang],
  );
  bindChoices(section.querySelector('.run-options')!, fr, mission.correct, feedback, i => { choices.set(id,i); onChange(); }, choices.get(id));
  return section;
}
