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
      { label: ['Use the import and add inbound crates','Ajouter les 20 caisses en route aux 90 affichées dans le Builder'], feedback: ['The import is from before the pickup. Using 90 as the on-site count would count 20 shirts that have already left. Start from the later count.', 'L’import date d’avant le passage du convoi. Si tu pars de 90, tu comptes 20 caisses de shirts qui ont déjà quitté le dépôt. Repars du dernier comptage.'] },
      { label: ['Use the latest count, add confirmed arrivals and anticipate withdrawals','Partir des 70 caisses sur place, ajouter les 20 attendues et prévoir ce que les chauffeurs emporteront au front'], feedback: ['The count already includes the pickup. You expect 90 crates before the next withdrawal.', 'Les 70 caisses comptées au dépôt tiennent déjà compte du premier convoi. Avec les 20 en route, tu disposeras de 90 caisses pour ravitailler le front et constituer le stock demandé.'] },
      { label: ['Deduct the earlier pickup from the latest count','Enlever les 20 caisses déjà parties des 70 encore au dépôt'], feedback: ['The 70 crates were counted after the pickup. Subtracting it again would schedule production for shirts you already have.', 'Les 70 caisses ont été comptées après le passage du convoi. Si tu retires encore les 20 caisses, tu risques de produire des shirts que tu as déjà.'] },
    ],
  },
  orders: {
    question: ['The op lead prioritises the bridge. The ridge driver arrives in 15 minutes. How do you handle both calls?', 'Le lead op donne la priorité au pont. Le chauffeur de la crête arrive dans 15 minutes. Comment traites-tu les deux demandes ?'],
    correct: 0,
    options: [
      { label: ['Serve the bridge and set aside the ridge allocation','Charger le camion pour le pont et mettre de côté les caisses destinées à la crête'], feedback: ['Meet the bridge minimums first. Protect the next run before filling spare slots.', 'Charge d’abord les quantités demandées au pont. Avant de remplir les places restantes, vérifie que le second chauffeur aura assez de caisses pour la crête.'] },
      { label: ['Split the truck equally between both fronts','Partager le camion à parts égales'], feedback: ['An equal split puts crates aside before the priority bunker has what it needs. Load the bridge minimums first, then protect what the ridge driver needs.', 'En partageant à parts égales, tu peux laisser le pont sous les quantités demandées. Couvre ses minimums et garde les caisses prévues pour la crête.'] },
      { label: ['Send everything to the bridge and refill later','Tout affecter au pont et refaire le stock ensuite'], feedback: ['The ridge driver leaves in 15 minutes. A new order may arrive too late. Set their crates aside before topping up the bridge truck.', 'Le chauffeur de la crête part dans 15 minutes. Une nouvelle commande risque d’arriver trop tard. Mets ses caisses de côté avant de compléter le camion du pont.'] },
    ],
  },
  reroute: {
    question: ['At 18:32 you are safe at the depot. The southern detour takes 14 minutes. What do you tell the op lead?', 'À 18 h 32, tu es à l’abri au dépôt. Le détour sud prend 14 minutes. Que transmets-tu au lead op ?'],
    correct: 1,
    options: [
      { label: ['Bridge at 18:40. Requesting escort on the direct road.','Pont à 18 h 40. Je demande une escorte sur la route directe.'], feedback: ['An escort hasn’t confirmed. Promising 18:40 assumes the direct road is usable. Report the risk and calculate your ETA using the southern route.', 'Aucune escorte confirmée. En annonçant 18 h 40, tu pars du principe que la route directe est praticable. Signale le danger et donne l’heure d’arrivée par le sud.'] },
      { label: ['15 crates at West. Direct road unsafe. ETA 18:46 via south. Can the bridge hold?', '15 caisses à l’Ouest. Partisans sur la route directe. Par le sud, j’arrive à 18 h 46. Le pont peut tenir ?'], feedback: ['No escort is confirmed. Report the risk and a realistic ETA before changing the priority.', 'Aucune escorte confirmée. Signale la menace et donne un délai réaliste avant de changer la priorité.'] },
      { label: ['Diverting to the ridge. Bridge delivery postponed.', 'Je pars pour la crête. Livraison du pont reportée.'], feedback: ['The bridge is still the priority. Diverting leaves its defenders without supplies. Tell the lead when you can arrive and ask whether they can hold.', 'Le pont reste prioritaire. En partant pour la crête, tu laisses ses défenseurs sans ravitaillement. Indique au lead quand tu peux arriver et demande-lui si le pont peut tenir.'] },
    ],
  },
  bases: {
    question: ['The front needs shirts and the depot is empty. Where do you turn Bmats into shirts?', 'Le front demande des shirts et le dépôt est vide. Où transformer les Bmats en shirts ?'],
    correct: 1,
    options: [
      { label: ['Refinery','Raffinerie'], feedback: ['The refinery turns Salvage into Bmats. You already have Bmats. Take them to the Factory to make shirts.', 'La raffinerie transforme la ferraille en Bmats. Tu as déjà les Bmats. Apporte-les à l’usine pour fabriquer les shirts.'] },
      { label: ['Factory','Usine'], feedback: ['At the Refinery, salvage becomes Bmats. At the Factory, use those Bmats to make Soldier Supplies.', 'À la raffinerie, la ferraille devient des Bmats. À l’usine, utilise ces Bmats pour produire des Soldier Supplies.'] },
    ],
  },
  msup: {
    question: ['The public order is set to Construction Materials. You have 3 MW and Salvage. What should the operator select?', 'La commande publique est réglée sur Construction Materials. Tu as 3 MW et du Salvage. Quelle recette choisis-tu ?'],
    correct: 1,
    options: [
      { label: ['Keep producing CM','Continuer les CM'], feedback: ['CM build structures. The tunnel needs Maintenance Supplies to prevent decay. Switch the order before the driver leaves.', 'Les CM servent à construire. Le tunnel a besoin de Maintenance Supplies pour éviter la dégradation. Change la recette avant le départ du chauffeur.'] },
      { label: ['Maintenance Supplies','Maintenance Supplies'], feedback: ['Maintenance Supplies prevent decay. CM are for construction and shirts are for respawns.', 'Les Msupps protègent les structures de la dégradation. Les CM servent à construire, les shirts à réapparaître.'] },
      { label: ['Soldier Supplies','Soldier Supplies'], feedback: ['Soldier Supplies are for respawns. The tunnel consumes Maintenance Supplies. Look for that recipe in the Materials Factory.', 'Les Soldier Supplies servent aux réapparitions. Le tunnel consomme des Maintenance Supplies. Cherche cette recette dans la Materials Factory.'] },
    ],
  },
  ammo: {
    question: ['Which workshop can make the requested 120 mm shells?', 'Quel atelier peut produire les obus de 120 mm demandés ?'],
    correct: 2,
    options: [
      { label: ['Rocket Battery Workshop','Rocket Battery Workshop'], feedback: ['The Rocket Battery Workshop makes rockets. The battery asked for 120 mm shells, which need a Large Shell Factory.', 'Le Rocket Battery Workshop fabrique des roquettes. La batterie demande des obus de 120 mm. Il faut une Large Shell Factory.'] },
      { label: ['Small Arms Workshop','Small Arms Workshop'], feedback: ['The Small Arms Workshop is an IKF upgrade. Load materials for the Ammunition Factory with the Large Shell Factory upgrade.', 'Le Small Arms Workshop est une amélioration de l’IKF. Envoie les matériaux à l’Ammunition Factory équipée du module Large Shell Factory.'] },
      { label: ['Large Shell Factory','Large Shell Factory'], feedback: ['Check the upgrade before sending materials. The Large Shell Factory makes 120 mm shells. Rocket and small arms lines cannot.', 'Vérifie l’amélioration avant d’envoyer le camion. Le 120 mm se fabrique à la Large Shell Factory. Les lignes de roquettes et d’armes légères ne le proposent pas.'] },
    ],
  },
  ikf: {
    question: ['The IKF has 12 MW and no upgrade. How do you start an order for standard uniforms?', 'L’IKF dispose de 12 MW et n’a aucune amélioration. Comment préparer les uniformes standards ?'],
    correct: 0,
    options: [
      { label: ['Use the base uniform recipe','Utiliser la recette de base'], feedback: ['The base IKF already makes uniforms from CM. Small Arms Workshop adds other recipes.', 'L’IKF de base fabrique déjà les uniformes à partir de CM. Le Small Arms Workshop débloque d’autres recettes.'] },
      { label: ['Install Small Arms Workshop','Installer le Small Arms Workshop'], feedback: ['The base IKF already makes these uniforms at 12 MW. Keep your materials for production and use the standard recipe.', 'L’IKF de base fabrique déjà ces uniformes à 12 MW. Garde tes matériaux pour la production et lance la recette standard.'] },
      { label: ['Move the order to the Materials Factory','Déplacer la commande à la Materials Factory'], feedback: ['The Materials Factory produces CM, the input for the uniforms. Keep the order at the IKF and bring the CM there.', 'La Materials Factory produit les CM qui servent à fabriquer les uniformes. Garde la commande à l’IKF et apporte les CM à cet atelier.'] },
    ],
  },
  facilities: {
    question: ['The base refuses a disassembled crate. Where do you take it?', 'La base refuse une caisse démontée. Où l’apporter ?'],
    correct: 0,
    options: [
      { label: ['Storage depot','Dépôt'], feedback: ['Submit it at a depot or seaport before the final delivery.', 'Dépose-la dans un dépôt ou au port avant la livraison finale.'] },
      { label: ['Refinery','Raffinerie'], feedback: ['The Refinery processes raw resources. Submit these disassembled crates at a Storage Depot or Seaport to get crates the bunker can accept.', 'La raffinerie traite les ressources brutes. Dépose les caisses démontées au dépôt ou au Seaport pour récupérer des caisses que le bunker accepte.'] },
    ],
  },
  macro: {
    question: ['What guided your decision?', 'Sur quoi as-tu fondé ta décision ?'],
    correct: 1,
    options: [
      { label: ['Order of radio calls','L’ordre des appels radio'], feedback: ['Bravo called first and can still wait two rotations. Compare how long Alpha and Charlie can hold before committing the trucks.', 'Bravo a appelé en premier et peut encore tenir deux rotations. Compare combien de temps Alpha et Charlie peuvent tenir avant d’affecter tes camions.'] },
      { label: ['Risk of losing a position before the next run','Le risque de perdre une position avant la prochaine rotation'], feedback: ['Every order fills a truck. Compare how long each bunker can hold with the supplies it has.', 'Chaque commande remplit un camion. Compare le temps que chaque bunker peut tenir avec ce qu’il lui reste.'] },
      { label: ['Number of crates requested','Le nombre de caisses demandées'], feedback: ['All three requests fill 15 slots. Compare the risk at each bunker. Alpha is low on shirts and Charlie has no anti-tank weapons.', 'Les trois demandes remplissent 15 places. Compare l’urgence de chaque bunker. Alpha manque de shirts et Charlie n’a plus d’antichars.'] },
    ],
  },
  guerre: {
    question: ['Two squads request the same truck at war start. What do you confirm before loading?', 'Deux escouades demandent le même camion au départ. Que confirmer avant de charger ?'],
    correct: 0,
    options: [
      { label: ['Priority and destinations','Priorité et destinations'], feedback: ['Coordinate the drop order with both squads to avoid leaving one waiting at the wrong place.', 'Coordonne les étapes avec les deux groupes pour éviter une attente au mauvais endroit.'] },
      { label: ['Only the total weight','Uniquement le poids total'], feedback: ['The total load tells you nothing about who needs it first. Ask both squads where to unload and agree on the order of the stops.', 'Le poids total ne dit rien sur la priorité. Demande à chaque escouade où livrer et confirme l’ordre des arrêts avant de charger.'] },
    ],
  },
  primo: {
    question: ['The second truck is stuck at the border. What must already be on the first?', 'Le deuxième camion est bloqué à la frontière. Que doit déjà contenir le premier ?'],
    correct: 1,
    options: [
      { label: ['Demolition equipment','Matériel de démolition'], feedback: ['Demolition gear won’t keep the spawn running while truck two waits. Load shirts and defensive gear in truck one.', 'Le matériel de démolition ne permettra pas aux premiers arrivés de réapparaître pendant que le second camion attend. Mets les shirts et le matériel de défense dans le camion de tête.'] },
      { label: ['Shirts and defensive gear','Shirts et matériel de défense'], feedback: ['The first arrivals need to respawn and hold the position immediately.', 'Les premiers arrivés doivent pouvoir réapparaître et tenir la position immédiatement.'] },
    ],
  },
  outils: {
    question: ['You have a depot CSV and a target checklist. Which tab finds the missing items?', 'Tu as le CSV du dépôt et une liste cible. Quel onglet identifie les manques ?'],
    correct: 0,
    options: [
      { label: ['Stockpiles','Stockpiles'], feedback: ['Stockpiles compares the export to the template. Tech tracks unlocks.', 'Stockpiles compare le relevé au modèle. Tech suit les déblocages.'] },
      { label: ['Tech','Tech'], feedback: ['Tech tracks unlocks. Open Stockpiles, import the depot CSV and compare it with your target list to see what’s missing.', 'Tech suit les déblocages. Ouvre Stockpiles, importe le CSV du dépôt et compare-le à ta liste cible pour voir ce qui manque.'] },
    ],
  },
  farm: {
    question: ['The garage needs refined materials (Rmats). Which field do you head for?', 'Quelle ressource dois-tu récolter pour fabriquer des matériaux raffinés (Rmats) ?'],
    correct: 1,
    options: [
      { label: ['Salvage','Ferraille'], feedback: ['Salvage gives Bmats. The garage asked for Rmats, so gather Components to refine.', 'La ferraille donne des Bmats. Le garage demande des Rmats. Récolte des composants à raffiner.'] },
      { label: ['Components','Composants'], feedback: ['Take components to the refinery for Rmats. Salvage yields basic materials and sulfur yields heavy explosives.', 'À la raffinerie, tu transformes les composants en Rmats. La ferraille sert notamment à produire des Bmats et le soufre à fabriquer des explosifs lourds.'] },
      { label: ['Sulfur','Soufre'], feedback: ['Sulfur gives heavy explosives. For the garage’s Rmats, head to a Components field.', 'Le soufre donne des explosifs lourds. Pour les Rmats du garage, va au champ de composants.'] },
    ],
  },
  production: {
    question: ['The mechanics need 300 basic materials (Bmats). Which resource goes into the refinery?', 'Les mécanos demandent 300 matériaux de base (Bmats). Quelle ressource dois-tu raffiner ?'],
    correct: 2,
    options: [
      { label: ['Components','Composants'], feedback: ['Components yield Rmats. For the mechanics’ Bmats, bring Salvage at a rate of two units per Bmat.', 'Les composants donnent des Rmats. Pour les Bmats des mécanos, apporte de la ferraille à raison de deux unités par Bmat.'] },
      { label: ['Sulfur','Soufre'], feedback: ['Sulfur yields heavy explosives. The mechanics need basic materials. Select the Salvage-to-Bmats recipe.', 'Le soufre donne des explosifs lourds. Les mécanos demandent des matériaux de base. Choisis la recette qui transforme la ferraille en Bmats.'] },
      { label: ['Salvage','Ferraille'], feedback: ['Components make Rmats. For Bmats, the refinery takes two salvage per unit.', 'Les composants servent à produire des Rmats. Pour un Bmat, la raffinerie consomme deux unités de ferraille.'] },
    ],
  },
  stocks: {
    question: ['You took a crate from public stock by mistake. Where can you put it back?', 'Tu as retiré une caisse du stock public par erreur. Où peux-tu la remettre ?'],
    correct: 0,
    options: [
      { label: ['Public stock','Stock public'], feedback: ['Once pulled from public stock, a crate cannot go into a private reserve.', 'Une caisse sortie du public ne peut plus rejoindre une réserve privée.'] },
      { label: ['Regiment reserve','Réserve du régiment'], feedback: ['That crate has already come out of public stock and lost its reservability. Put it back in the public stockpile.', 'La caisse est sortie du public et a perdu sa réservabilité. Tu peux la remettre dans le stock public.'] },
    ],
  },
  transport: {
    question: ['You need to deliver 15 crates directly to a bunker. Which vehicle do you take?', 'Tu dois livrer 15 caisses directement au bunker. Quel véhicule prends-tu ?'],
    correct: 1,
    options: [
      { label: ['Flatbed with a container','Flatbed avec conteneur'], feedback: ['A Flatbed with a container cannot supply a bunker directly, even with a crane. Unload the container at a Storage Depot or Seaport, then take the crates to the bunker in a truck.', 'Un Flatbed avec conteneur ne peut pas ravitailler directement un bunker, même avec une grue. Décharge le conteneur dans un Storage Depot ou un Seaport, puis livre les caisses en camion.'] },
      { label: ['Dunne Transport','Dunne Transport'], feedback: ['The Dunne carries all 15 crates and can submit them directly to the bunker.', 'Le Dunne transporte les 15 caisses et permet de les déposer directement au bunker.'] },
    ],
  },
  start: {
    question: ['Emats for Mammon grenades take longer to refine than Bmats. What do you start first to get grenades out early?', 'Les Emats pour les grenades Mammon prennent plus de temps à raffiner que les Bmats. Que lances-tu en premier pour les avoir au plus tôt ?'],
    correct: 2,
    options: [
      { label: ['Bmats','Bmats'], feedback: ['Bmats are needed too, but the Emats batch takes longer to refine. Start Emats first so the first Mammons aren’t delayed.', 'Il faut aussi des Bmats, mais les Emats prennent plus de temps à raffiner. Lance les Emats en premier pour éviter de retarder les premiers Mammons.'] },
      { label: ['Diesel','Diesel'], feedback: ['Diesel fuels the trucks. You need Emats first for the Mammon order. Put Diesel later in the refinery schedule.', 'Le Diesel alimente les camions. Pour la commande de Mammons, lance les Emats d’abord et prévois le Diesel plus tard dans tes rotations.'] },
      { label: ['Emats','Emats'], feedback: ['Emats take longer. Start them early for the first Mammon grenades while later loads provide Bmats.', 'Les Emats prennent plus de temps. Lance-les tôt pour les premières grenades Mammon pendant que les chargements suivants fournissent les Bmats.'] },
    ],
  },
  regles: {
    question: ['A reserve is about to expire. What do you do first?', 'Une réserve va expirer. Par quoi commences-tu ?'],
    correct: 0,
    options: [
      { label: ['Refresh it in game','La rafraîchir en jeu'], feedback: ['Only the in-game action extends the timer. Then update the bot message for the next driver.', 'Seule l’action en jeu prolonge le délai. Mets ensuite à jour le message du bot pour le prochain chauffeur.'] },
      { label: ['React on Discord','Réagir sur Discord'], feedback: ['A Discord reaction updates the message, but the in-game timer keeps running. Refresh the reserve in game first, then update Discord.', 'Réagir sur Discord met le message à jour, mais le délai continue de courir en jeu. Rafraîchis la réserve en jeu avant de réagir au message du bot.'] },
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
