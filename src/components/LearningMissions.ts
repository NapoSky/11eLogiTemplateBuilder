import type { Guide } from '../data/fieldGuides';

type Pair = [string, string];
type Mission = { question: Pair; options: Pair[]; correct: number; why: Pair };
export const missions: Partial<Record<Guide, Mission>> = {
  farm: {
    question: ['The garage needs refined materials (Rmats). Which field do you head for?', 'Le garage demande des matériaux raffinés (Rmats). Vers quel champ pars-tu ?'],
    options: [['Salvage','Ferraille'], ['Components','Composants'], ['Sulfur','Soufre']],
    correct: 1, why: ['Take components to the refinery for Rmats. Salvage yields basic materials and sulfur yields heavy explosives.', 'Apporte les composants à la raffinerie pour obtenir des Rmats. La ferraille donne notamment des Bmats et le soufre des explosifs lourds.'],
  },
  production: {
    question: ['You need 300 Bmats for repairs. How much salvage do you send to the refinery?', 'Il te faut 300 Bmats pour les réparations. Combien de ferraille envoies-tu à la raffinerie ?'],
    options: [['150','150'],['300','300'],['600','600']],
    correct: 2, why: ['Each Bmat costs two salvage. Three batches of 200 salvage give you 300 Bmats.', 'Un Bmat coûte deux unités de ferraille. Trois lots de 200 donnent donc 300 Bmats.'],
  },
  stocks: {
    question: ['You took a crate from public stock by mistake. Where can you put it back?', 'Tu as retiré une caisse du stock public par erreur. Où peux-tu la remettre ?'],
    options: [['Public stock','Stock public'],['Regiment reserve','Réserve du régiment']],
    correct: 0, why: ['Once pulled from public stock, a crate cannot go into a private reserve.', 'Une caisse sortie du public ne peut plus rejoindre une réserve privée.'],
  },
  transport: {
    question: ['The bunker needs 12 crates. There is no crane on site. What do you drive?', 'Le bunker attend 12 caisses. Aucune grue sur place. Quel véhicule prends-tu ?'],
    options: [['Flatbed with a container','Plateau avec conteneur'],['Dunne Transport','Dunne Transport']],
    correct: 1, why: ['All 12 crates fit in the 15-slot truck. You can deliver directly without lifting a container.', 'Les 12 caisses tiennent dans les 15 emplacements du camion. Tu peux livrer directement sans soulever de conteneur.'],
  },
  start: {
    question: ['Your squad follows the 11e opening plan. What do you refine with the first load?', 'Ton escouade suit le plan de départ du 11e. Que raffines-tu avec le premier chargement ?'],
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

export function mountMission(article: HTMLElement, id: Guide, fr: boolean, choices: Map<Guide, number>) {
  const mission = missions[id];
  if (!mission) return;
  const lang = fr ? 1 : 0;
  const section = document.createElement('section');
  section.className = 'guide-mission';
  section.innerHTML = `<h3>Mission · ${mission.question[lang]}</h3>
    <div class="run-options">${mission.options.map(option => `<button>${option[lang]}</button>`).join('')}</div>
    <p role="status"></p>`;
  article.querySelector('figure[data-visual]')!.after(section);
  bindChoices(section.querySelector('.run-options')!, fr, mission.correct, mission.options.map(() => mission.why[lang]), i => choices.set(id,i), choices.get(id));
}
