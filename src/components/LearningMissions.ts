import type { FacilityId } from './FacilityPractice';
import type { Guide } from '../data/fieldGuides';

import type { Operation } from './LogiCampaign';

export type MissionId = Guide | FacilityId | Operation;
type Pair = [string, string];
type Mission = {
  question: Pair;
  options: { label: Pair; feedback: Pair }[];
  correct: number;
};
export const missions: Record<MissionId, Mission> = {
  backline: {
    question: ['The import lists 90 crates of shirts. A later count finds 70 after a pickup. Another 20 are on the way. What should drive your production plan?', 'À 14 h 30, tu as importé le stock du dépôt Ouest dans le Builder. Il indiquait 90 caisses de shirts. Depuis, un convoi en a pris 20 pour le front. Il en reste 70 sur place et un autre convoi en rapporte 20 au dépôt. Comment calcules-tu le nombre de caisses à produire ?'],
    correct: 1,
    options: [
      { label: ['Use the import and add inbound crates','Ajouter les 20 caisses en route aux 90 affichées dans le Builder'], feedback: ['The import is from before the pickup. Does it still describe what’s on the shelf?', 'L’import date d’avant le passage du convoi. Est-ce qu’il décrit encore ce qui est sur les étagères ?'] },
      { label: ['Use the latest count, add confirmed arrivals and anticipate withdrawals','Partir des 70 caisses sur place, ajouter les 20 attendues et prévoir ce que les chauffeurs emporteront au front'], feedback: ['The count already includes the pickup. You expect 90 crates before the next withdrawal.', 'Les 70 caisses comptées au dépôt tiennent déjà compte du premier convoi. Avec les 20 en route, tu disposeras de 90 caisses pour ravitailler le front et constituer le stock demandé.'] },
      { label: ['Deduct the earlier pickup from the latest count','Enlever les 20 caisses déjà parties des 70 encore au dépôt'], feedback: ['The later count already includes that withdrawal. What would subtracting it again do to your order?', 'Le dernier comptage tient déjà compte de ce retrait. Qu’est-ce que tu risques de commander en le déduisant une deuxième fois ?'] },
    ],
  },
  orders: {
    question: ['The op lead prioritises the bridge. The ridge driver arrives in 15 minutes. How do you handle both calls?', 'Le lead op donne la priorité au pont. Le chauffeur de la crête arrive dans 15 minutes. Comment traites-tu les deux demandes ?'],
    correct: 0,
    options: [
      { label: ['Serve the bridge and set aside the ridge allocation','Charger le camion pour le pont et mettre de côté les caisses destinées à la crête'], feedback: ['Meet the bridge minimums first. Protect the next run before filling spare slots.', 'Charge d’abord les quantités demandées au pont. Avant de remplir les places restantes, vérifie que le second chauffeur aura assez de caisses pour la crête.'] },
      { label: ['Split the truck equally between both fronts','Partager le camion à parts égales'], feedback: ['The lead set a priority and the two requests have different minimums. What can an even split leave short?', 'Le lead a fixé une priorité et les demandes ont des minimums différents. Quelle demande risques-tu de ne pas couvrir en partageant à parts égales ?'] },
      { label: ['Send everything to the bridge and refill later','Tout affecter au pont et refaire le stock ensuite'], feedback: ['The ridge driver leaves in 15 minutes. Can you promise a replacement order before that truck leaves?', 'Le chauffeur de la crête part dans 15 minutes. Peux-tu garantir qu’une nouvelle commande sera prête avant son départ ?'] },
    ],
  },
  reroute: {
    question: ['At 18:32 you are safe at the depot. The southern detour takes 14 minutes. What do you tell the op lead?', 'À 18 h 32, tu es à l’abri au dépôt. Le détour sud prend 14 minutes. Que transmets-tu au lead op ?'],
    correct: 1,
    options: [
      { label: ['Bridge at 18:40. Requesting escort on the direct road.','Pont à 18 h 40. Je demande une escorte sur la route directe.'], feedback: ['The escort hasn’t confirmed. Which travel time can you actually commit to from the depot?', 'L’escorte n’est pas confirmée. Sur quel temps de trajet peux-tu vraiment t’engager depuis le dépôt ?'] },
      { label: ['15 crates at West. Direct road unsafe. ETA 18:46 via south. Can the bridge hold?', '15 caisses à l’Ouest. Partisans sur la route directe. Par le sud, j’arrive à 18 h 46. Le pont peut tenir ?'], feedback: ['No escort is confirmed. Report the risk and a realistic ETA before changing the priority.', 'Aucune escorte confirmée. Signale la menace et donne un délai réaliste avant de changer la priorité.'] },
      { label: ['Diverting to the ridge. Bridge delivery postponed.', 'Je pars pour la crête. Livraison du pont reportée.'], feedback: ['The op lead still expects the shipment at the bridge. Has anyone changed that priority?', 'Le lead op attend toujours les caisses au pont. Quelqu’un a-t-il changé cette priorité ?'] },
    ],
  },
  bases: {
    question: ['The front needs shirts and the depot is empty. Where do you turn Bmats into shirts?', 'Le front demande des shirts et le dépôt est vide. Où transformer les Bmats en shirts ?'],
    correct: 1,
    options: [
      { label: ['Refinery','Raffinerie'], feedback: ['The Refinery processes raw resources. Your Bmats are already refined. Which building turns materials into equipment?', 'La raffinerie traite les ressources brutes. Tes Bmats sont déjà raffinés. Quel bâtiment transforme les matériaux en équipement ?'] },
      { label: ['Factory','Usine'], feedback: ['At the Refinery, salvage becomes Bmats. At the Factory, use those Bmats to make Soldier Supplies.', 'À la raffinerie, la ferraille devient des Bmats. À l’usine, utilise ces Bmats pour produire des Soldier Supplies.'] },
    ],
  },
  msup: {
    question: ['The public order is set to Construction Materials. You have 3 MW and Salvage. What should the operator select?', 'La commande publique est réglée sur Construction Materials. Tu as 3 MW et du Salvage. Quelle recette choisis-tu ?'],
    correct: 1,
    options: [
      { label: ['Keep producing CM','Continuer les CM'], feedback: ['CM are construction materials. Look for a recipe that helps existing structures stay in service.', 'Les CM servent à construire. Cherche une recette qui permet d’entretenir les structures existantes.'] },
      { label: ['Maintenance Supplies','Maintenance Supplies'], feedback: ['Maintenance Supplies prevent decay. CM are for construction and shirts are for respawns.', 'Les Msupps protègent les structures de la dégradation. Les CM servent à construire, les shirts à réapparaître.'] },
      { label: ['Soldier Supplies','Soldier Supplies'], feedback: ['Soldier Supplies are used for respawns. What needs looking after here, the spawn or the structures?', 'Les Soldier Supplies servent aux réapparitions. Ici, qu’est-ce qui a besoin d’entretien, le spawn ou les structures ?'] },
    ],
  },
  ammo: {
    question: ['Which workshop can make the requested 120 mm shells?', 'Quel atelier peut produire les obus de 120 mm demandés ?'],
    correct: 2,
    options: [
      { label: ['Rocket Battery Workshop','Rocket Battery Workshop'], feedback: ['The Rocket Battery Workshop produces rockets. Check what kind of ammunition the battery actually requested.', 'Le Rocket Battery Workshop produit des roquettes. Vérifie le type de munitions demandé par la batterie.'] },
      { label: ['Small Arms Workshop','Small Arms Workshop'], feedback: ['The Small Arms Workshop is an IKF upgrade. Compare the scale of its products with the battery’s order.', 'Le Small Arms Workshop est une amélioration de l’IKF. Regarde si le type de munitions qu’il produit correspond à la commande de la batterie.'] },
      { label: ['Large Shell Factory','Large Shell Factory'], feedback: ['Check the upgrade before sending materials. The Large Shell Factory makes 120 mm shells. Rocket and small arms lines cannot.', 'Vérifie l’amélioration avant d’envoyer le camion. Le 120 mm se fabrique à la Large Shell Factory. Les lignes de roquettes et d’armes légères ne le proposent pas.'] },
    ],
  },
  ikf: {
    question: ['The IKF has 12 MW and no upgrade. How do you start an order for standard uniforms?', 'L’IKF dispose de 12 MW et n’a aucune amélioration. Comment préparer les uniformes standards ?'],
    correct: 0,
    options: [
      { label: ['Use the base uniform recipe','Utiliser la recette de base'], feedback: ['The base IKF already makes uniforms from CM. Small Arms Workshop adds other recipes.', 'L’IKF de base fabrique déjà les uniformes à partir de CM. Le Small Arms Workshop débloque d’autres recettes.'] },
      { label: ['Install Small Arms Workshop','Installer le Small Arms Workshop'], feedback: ['An upgrade makes sense only when the current building lacks the recipe. Check what this one already offers.', 'Une amélioration est utile si le bâtiment ne propose pas encore la recette demandée. Que permet déjà celui-ci ?'] },
      { label: ['Move the order to the Materials Factory','Déplacer la commande à la Materials Factory'], feedback: ['The Materials Factory produces construction supplies. Does it make finished infantry equipment?', 'La Materials Factory produit des matériaux de construction. Est-ce qu’elle fabrique aussi de l’équipement pour l’infanterie ?'] },
    ],
  },
  facilities: {
    question: ['The base refuses a disassembled crate. Where do you take it?', 'La base refuse une caisse démontée. Où l’apporter ?'],
    correct: 0,
    options: [
      { label: ['Storage depot','Dépôt'], feedback: ['Submit it at a depot or seaport before the final delivery.', 'Dépose-la dans un dépôt ou au port avant la livraison finale.'] },
      { label: ['Refinery','Raffinerie'], feedback: ['The refinery transforms raw resources. Here the contents already exist. Only the packaging needs to change.', 'La raffinerie traite les ressources brutes. Ici, le contenu est déjà produit. C’est le conditionnement qu’il faut changer.'] },
    ],
  },
  macro: {
    question: ['What guided your decision?', 'Sur quoi as-tu fondé ta décision ?'],
    correct: 1,
    options: [
      { label: ['Order of radio calls','L’ordre des appels radio'], feedback: ['A radio call tells you who asked first. Does it say which position could fall before the next run?', 'La radio t’indique qui a appelé en premier. Est-ce qu’elle te dit quel bunker risque de tomber avant la prochaine rotation ?'] },
      { label: ['Risk of losing a position before the next run','Le risque de perdre une position avant la prochaine rotation'], feedback: ['Every order fills a truck. Compare how long each bunker can hold with the supplies it has.', 'Chaque commande remplit un camion. Compare le temps que chaque bunker peut tenir avec ce qu’il lui reste.'] },
      { label: ['Number of crates requested','Le nombre de caisses demandées'], feedback: ['All three requests fill the same number of slots. Use the reports to find a difference that matters.', 'Les trois demandes remplissent le même nombre de places. Cherche dans les rapports ce qui permet de les départager.'] },
    ],
  },
  guerre: {
    question: ['Two squads request the same truck at war start. What do you confirm before loading?', 'Deux escouades demandent le même camion au départ. Que confirmer avant de charger ?'],
    correct: 0,
    options: [
      { label: ['Priority and destinations','Priorité et destinations'], feedback: ['Coordinate the drop order with both squads to avoid leaving one waiting at the wrong place.', 'Coordonne les étapes avec les deux groupes pour éviter une attente au mauvais endroit.'] },
      { label: ['Only the total weight','Uniquement le poids total'], feedback: ['The total load tells you if it fits. What information do you still need to plan the first stop?', 'Le poids total t’indique si le chargement tient. Qu’est-ce qu’il te manque pour organiser le premier arrêt ?'] },
    ],
  },
  primo: {
    question: ['The second truck is stuck at the border. What must already be on the first?', 'Le deuxième camion est bloqué à la frontière. Que doit déjà contenir le premier ?'],
    correct: 1,
    options: [
      { label: ['Demolition equipment','Matériel de démolition'], feedback: ['Demolition gear is useful once the squad can deploy and hold the position. What happens if the second truck stays stuck?', 'Le matériel de démolition sert une fois que la squad peut se déployer et tenir la position. Que se passe-t-il si le deuxième camion reste bloqué ?'] },
      { label: ['Shirts and defensive gear','Shirts et matériel de défense'], feedback: ['The first arrivals need to respawn and hold the position immediately.', 'Les premiers arrivés doivent pouvoir réapparaître et tenir la position immédiatement.'] },
    ],
  },
  outils: {
    question: ['You have a depot CSV and a target checklist. Which tab finds the missing items?', 'Tu as le CSV du dépôt et une liste cible. Quel onglet identifie les manques ?'],
    correct: 0,
    options: [
      { label: ['Stockpiles','Stockpiles'], feedback: ['Stockpiles compares the export to the template. Tech tracks unlocks.', 'Stockpiles compare le relevé au modèle. Tech suit les déblocages.'] },
      { label: ['Tech','Tech'], feedback: ['Tech tracks unlocks. Which part of the Builder works with the depot CSV?', 'Tech suit les déblocages. Quelle partie du Builder permet d’exploiter le CSV du dépôt ?'] },
    ],
  },
  farm: {
    question: ['The garage needs refined materials (Rmats). Which field do you head for?', 'Quelle ressource dois-tu récolter pour fabriquer des matériaux raffinés (Rmats) ?'],
    correct: 1,
    options: [
      { label: ['Salvage','Ferraille'], feedback: ['Salvage is used for basic materials. Recheck the abbreviation in the garage order.', 'La ferraille sert à produire des matériaux de base. Relis le sigle dans la commande du garage.'] },
      { label: ['Components','Composants'], feedback: ['Take components to the refinery for Rmats. Salvage yields basic materials and sulfur yields heavy explosives.', 'À la raffinerie, tu transformes les composants en Rmats. La ferraille sert notamment à produire des Bmats et le soufre à fabriquer des explosifs lourds.'] },
      { label: ['Sulfur','Soufre'], feedback: ['Sulfur is used for heavy explosives. Does the garage need explosives or refined materials?', 'Le soufre sert à produire des explosifs lourds. Le garage attend-il des explosifs ou des matériaux raffinés ?'] },
    ],
  },
  production: {
    question: ['The mechanics need 300 basic materials (Bmats). Which resource goes into the refinery?', 'Les mécanos demandent 300 matériaux de base (Bmats). Quelle ressource dois-tu raffiner ?'],
    correct: 2,
    options: [
      { label: ['Components','Composants'], feedback: ['Components yield Rmats. Check which material the mechanics asked for.', 'Les composants donnent des Rmats. Vérifie quel matériau les mécanos ont demandé.'] },
      { label: ['Sulfur','Soufre'], feedback: ['Sulfur is used for heavy explosives. Look for the basic materials recipe at the Refinery.', 'Le soufre sert aux explosifs lourds. Recherche la recette des matériaux de base à la raffinerie.'] },
      { label: ['Salvage','Ferraille'], feedback: ['Components make Rmats. For Bmats, the refinery takes two salvage per unit.', 'Les composants servent à produire des Rmats. Pour un Bmat, la raffinerie consomme deux unités de ferraille.'] },
    ],
  },
  stocks: {
    question: ['You took a crate from public stock by mistake. Where can you put it back?', 'Tu as retiré une caisse du stock public par erreur. Où peux-tu la remettre ?'],
    correct: 0,
    options: [
      { label: ['Public stock','Stock public'], feedback: ['Once pulled from public stock, a crate cannot go into a private reserve.', 'Une caisse sortie du public ne peut plus rejoindre une réserve privée.'] },
      { label: ['Regiment reserve','Réserve du régiment'], feedback: ['A crate withdrawn from public stock loses its reservability. Which destination still accepts it?', 'Une caisse sortie du public perd sa réservabilité. Quelle destination l’accepte encore ?'] },
    ],
  },
  transport: {
    question: ['You need to deliver 15 crates directly to a bunker. Which vehicle do you take?', 'Tu dois livrer 15 caisses directement au bunker. Quel véhicule prends-tu ?'],
    correct: 1,
    options: [
      { label: ['Flatbed with a container','Flatbed avec conteneur'], feedback: ['A Flatbed with a container cannot supply a bunker directly, even with a crane. Look for a vehicle that can submit loose crates at the base.', 'Un Flatbed avec conteneur ne peut pas ravitailler directement un bunker, même avec une grue. Quel véhicule permet de soumettre les caisses directement à la base ?'] },
      { label: ['Dunne Transport','Dunne Transport'], feedback: ['The Dunne carries all 15 crates and can submit them directly to the bunker.', 'Le Dunne transporte les 15 caisses et permet de les déposer directement au bunker.'] },
    ],
  },
  start: {
    question: ['Emats for Mammon grenades take longer to refine than Bmats. What do you start first to get grenades out early?', 'Les Emats pour les grenades Mammon prennent plus de temps à raffiner que les Bmats. Que lances-tu en premier pour les avoir au plus tôt ?'],
    correct: 2,
    options: [
      { label: ['Bmats','Bmats'], feedback: ['Starting with Bmats ties up the first slot. Which material would then leave the Mammon order waiting?', 'En lançant les Bmats, tu occupes la première place. Quel matériau risque alors de retarder la commande de Mammons ?'] },
      { label: ['Diesel','Diesel'], feedback: ['Diesel fuels the trucks. Which refinery input is on the critical path for the first grenades?', 'Le Diesel alimente les camions. Quel matériau manque pour lancer la fabrication des premières grenades ?'] },
      { label: ['Emats','Emats'], feedback: ['Emats take longer. Start them early for the first Mammon grenades while later loads provide Bmats.', 'Les Emats prennent plus de temps. Lance-les tôt pour les premières grenades Mammon pendant que les chargements suivants fournissent les Bmats.'] },
    ],
  },
  regles: {
    question: ['A reserve is about to expire. What do you do first?', 'Une réserve va expirer. Par quoi commences-tu ?'],
    correct: 0,
    options: [
      { label: ['Refresh it in game','La rafraîchir en jeu'], feedback: ['Only the in-game action extends the timer. Then update the bot message for the next driver.', 'Seule l’action en jeu prolonge le délai. Mets ensuite à jour le message du bot pour le prochain chauffeur.'] },
      { label: ['React on Discord','Réagir sur Discord'], feedback: ['The reaction changes the Discord message. What does it do to the stockpile timer you see in the game?', 'La réaction met le message Discord à jour. Quel effet a-t-elle sur le compteur affiché en jeu ?'] },
    ],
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
    <div class="run-options">${mission.options.map(option => `<button>${option.label[lang]}</button>`).join('')}</div>
    <p role="status"></p>`;
  if (id === 'macro') {
    const reasoning = document.createElement('section');
    reasoning.className = 'priority-reason';
    reasoning.append(...Array.from(section.children));
    section.append(reasoning);
  }
  article.append(section);
  const feedback = mission.options.map(option => option.feedback[lang]);
  bindChoices(section.querySelector('.run-options')!, fr, mission.correct, feedback, i => { choices.set(id,i); onChange(); }, choices.get(id));
  return section;
}
