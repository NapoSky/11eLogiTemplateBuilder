import { path } from './FieldPractice';
import { route } from '../services/routes';

const photo = '/assets/learning/squad-lead.webp';
function downloadPhoto(fr: boolean) {
  return `<a href="${photo}" download="11e-squad-lead.webp">↓ ${fr ? 'Télécharger l’illustration' : 'Download artwork'}</a>`;
}

export function squadPhoto(fr: boolean) {
  return `<figure class="squad-photo">
    <img src="${photo}" alt="${fr ? 'Jean dirige le convoi au coucher du soleil' : 'Justin leads the convoy at sunset'}">
    <figcaption>${downloadPhoto(fr)}</figcaption>
  </figure>`;
}

export type Operation = 'backline' | 'orders' | 'reroute';
export type Chapter = 'first-run' | typeof path[number] | Operation;
export const chapters: Chapter[] = ['first-run', ...path, 'backline', 'orders', 'reroute'];
type Story = [string, string, string, string];
const story: Record<Chapter, Story> = {
  'first-run': ['Just in case','J’en pige aucune',
    'Meet Justin Case, fresh out of training. He’s packed three shovels “just in case”. His first order with the logi squad? Get a truck to the front before the bunker runs out of respawns.',
    'Voici Jean Pigeokune, tout juste recruté au 11e. « Les shirts, les Bmats, les Emats… j’en pige aucune. » À peine affecté à la squad logi, le voilà au volant d’un camion en direction du front.'],
  bases: ['The empty shelf','Le rayon vide',
    '“Nice driving, Case. Now replace those shirts.” Justin finds an empty shelf and a hammer. Help him work backwards from the bunker to the field.',
    '« Bien roulé, Pigeokune. Maintenant, remplace les shirts. » Devant le rayon vide, Jean regarde son marteau. « Je commence par quoi, chef ? »'],
  farm: ['A call from the garage','Le garage appelle',
    '“Case, we’re short 30 refined materials. Can you pick them up?” Justin grabs his hammer. “Sure. What do I hit?”',
    '« Pigeokune, il nous manque 30 matériaux raffinés pour finir le boulot. Tu nous ramènes ça ? » Jean attrape son marteau. « Ça marche, chef. Je tape sur quoi ? »'],
  production: ['A last-minute call','Un appel de dernière minute',
    'The garage radios again. A repair crew needs basic materials this time. Justin reaches for the refinery controls as a second message comes in.',
    '« Pigeokune, on a besoin de Bmats pour les réparations. » À la raffinerie, Jean s’apprête à lancer sa commande quand la radio grésille. « Attends ! On vient de retrouver du stock. »'],
  stocks: ['Whose crates?','Elles sont à qui, ces caisses ?',
    'Back at the depot, Justin mixes two stacks. The quartermaster needs the squad’s share secured before the next shift.',
    'Au dépôt, Jean mélange deux piles. Le responsable veut mettre la part de la squad à l’abri avant la relève.'],
  transport: ['Under fire','Sous les tirs',
    '“Case, we have rifles to spare but hardly any ammo. We’re running low on shirts, the medics need bandages and the builders are repairing under fire. Send a full truck!”',
    '« Pigeokune, on a des fusils à la pelle, mais presque plus de munitions. On manque de shirts, les médics réclament des bandages et les gars réparent sous les tirs. Envoie un camion plein ! »'],
  msup: ['MSUP Fac · Keep the tunnel supplied','MSUP Fac · Sauver le réseau',
    'Justin takes over the Materials Factory. The maintenance tunnel is almost empty and the next driver leaves in four minutes.',
    'Jean prend la relève à la Materials Factory. Le Maintenance Tunnel est presque vide et le prochain chauffeur part dans quatre minutes.'],
  ammo: ['Ammo Fac · The guns fall silent','Ammo Fac · Les canons se taisent',
    'The battery needs another run of 120 mm shells. Justin finds the Ammunition Factory idle. Only one supply truck is available.',
    'La batterie réclame une nouvelle série d’obus de 120 mm. Jean trouve l’Ammunition Factory à l’arrêt. Un seul camion peut apporter les matériaux.'],
  ikf: ['IKF · Clear the output','IKF · Libérer la sortie',
    'The Infantry Kit Factory owes the infantry three batches of uniforms. Justin has the materials, but the output stockpile is almost full.',
    'L’infanterie attend trois lots d’uniformes. Jean a les matériaux, mais la réserve de sortie de l’Infantry Kit Factory est presque pleine.'],
  facilities: ['Rejected at the gate','Refus au déchargement',
    'The facility crew hands Justin a shipment. At the bunker, nothing unloads. “I swear the crates looked normal in the dark.”',
    'L’équipe de la facility confie une cargaison à Jean. Au bunker, rien ne se décharge. « Je te jure, dans le noir elles avaient l’air normales. »'],
  macro: ['Everyone wants a truck','Tout le monde veut un camion',
    '“Case, take the radio. Three bunkers are calling for supplies and we only have two drivers. All three roads are clear. Who waits until the next run?”',
    '« Pigeokune, prends la radio. Trois bunkers réclament du ravitaillement et on n’a que deux chauffeurs. Les trois routes sont sûres. Qui peut attendre la prochaine rotation ? »'],
  guerre: ['Two calls, one driver','Deux appels, un chauffeur',
    'A new war begins. Builders and infantry call at once. Justin has one truck and a queue forming behind him.',
    'Nouvelle guerre. Les builders et le front appellent en même temps. Jean a un camion et déjà trois chauffeurs qui klaxonnent derrière lui.'],
  start: ['First six loads','Les six premières rotations',
    'The squad leader hands Justin the refinery schedule. “Keep the grenades coming. And leave us enough fuel to get home.”',
    'Le chef de squad confie à Jean les premières commandes de la raffinerie. « Il nous faut des grenades. Et de quoi rentrer sans pousser le camion. »'],
  primo: ['Five minutes to hold','Cinq minutes pour tenir',
    'Justin leads three trucks to a new spawn. The border queue splits the convoy. Pack the first truck to hold until the others arrive.',
    'Jean ouvre le convoi vers un nouveau point de réapparition. La file à la frontière coupe le groupe en deux. Prépare le camion de tête pour tenir seul.'],
  regles: ['Night shift','La relève de nuit',
    'The convoy made it. The next shift needs the stockpile code and its expiry time. Justin checks Discord and spots a warning.',
    'Le convoi est passé. La relève demande le code de la stockpile et le temps restant avant son expiration. En ouvrant Discord, Jean voit une alerte.'],
  backline: ['Run the backline','Prends le back en main',
    '15:00 · West Depot must hold 480 crates at 18:30 after supplying the mill. Sam has Bmats at the factory. Mia has salvage at the refinery. Justin coordinates both teams.',
    '15 h · Jean coordonne deux équipes. Sam est à l’usine avec les Bmats. Mia est à la raffinerie avec la ferraille. À 18 h 30, après avoir ravitaillé le moulin, il doit rester 480 caisses au dépôt Ouest.'],
  orders: ['One truck, two calls','Un camion, deux demandes',
    '18:30 · The mill is supplied. The op lead releases 22 crates from West Depot for two new calls, the bridge and the ridge. Only one truck can leave now.',
    '18 h 30 · Le moulin est ravitaillé. Le lead op autorise Jean à prendre 22 caisses au dépôt Ouest pour le pont et la crête. Un seul camion peut partir maintenant.'],
  reroute: ['The road is cut','La route est coupée',
    '18:32 · Your truck is loaded for the bridge. Scouts report partisans on the direct road. The op lead still expects you at 18:40.',
    '18 h 32 · Ton camion est chargé pour le pont. Les éclaireurs signalent des partisans sur la route directe. Le lead op t’attend toujours à 18 h 40.'],
  outils: ['Your turn to brief','À toi de briefer',
    'A new recruit asks Justin what to load. He nearly says “a bit of everything”. Give the rookie a real order using the depot report.',
    'Une recrue demande à Jean quoi charger. « J’en pige aucune, chef. » Jean sourit. À lui de préparer un ordre clair à partir du relevé du dépôt.'],
};
export function chapterTitle(id: Chapter, fr: boolean) {
  return story[id][fr ? 1 : 0];
}

function artwork(id: Chapter) {
  const scenes: Partial<Record<Chapter,string>> = {
    msup: 'power', ammo: 'refinery', ikf: 'flatbed', 'first-run': 'transport', transport: 'delivery', backline: 'planning', orders: 'harbor',
  };
  const scene = scenes[id] ?? id;
  return `--art:url('/assets/learning/${scene}.webp')`;
}

export function briefing(id: Chapter, fr: boolean) {
  const pos = chapters.indexOf(id);

  const rank = (fr ? ['Recrue','Chauffeur','Logisticien','Chef de convoi'] : ['Recruit','Driver','Quartermaster','Convoy lead'])[Math.floor(pos * 4 / chapters.length)];
  return `<div class="campaign-story" style="${artwork(id)}">
    <small>${fr ? 'Jean Pigeokune' : 'Justin Case'} · ${rank} · ${pos+1}/${chapters.length}</small>
    <h1 tabindex="-1">${story[id][fr ? 1 : 0]}</h1><p>${story[id][fr ? 3 : 2]}</p></div>`;
}

export class Campaign {
  private cleared = new Set<Chapter>();
  constructor() {
    try {
      const ids = JSON.parse(localStorage.getItem('learning.campaign.v1') ?? '[]');
      if (Array.isArray(ids)) this.cleared = new Set(chapters.filter(id => ids.includes(id)));
    } catch { /* Session only */ }
  }
  completed(id: Chapter) { return this.cleared.has(id); }
  current() { return chapters.find(id => !this.cleared.has(id)); }
  clear(id: Chapter) {
    this.cleared.add(id);
    try { localStorage.setItem('learning.campaign.v1', JSON.stringify([...this.cleared])); } catch { /* Session only */ }
  }
  home(fr: boolean) {
    const current = this.current();
    const id = current ?? 'first-run';
    const action = !current ? (fr ? 'Rejouer' : 'Replay') : id === 'first-run' ? (fr ? 'Prendre le volant' : 'Take the wheel') : (fr ? 'Reprendre' : 'Resume');
    return `<div class="run-cover${current ? '' : ' promoted'}" style="${current ? artwork(id) : `--art:url('${photo}')`}">
      <div>
      <small>11e · ${!current ? 'Squad Lead' : fr ? 'CAMPAGNE LOGI' : 'LOGI CAMPAIGN'} · ${current ? chapters.indexOf(id)+1 : chapters.length} / ${chapters.length}</small>
      <h2>${fr ? 'Jean Pigeokune' : 'Justin Case'}</h2>
      <p>${current ? story[id][fr ? 3 : 2] : (fr ? 'Du back au front, la squad est à tes ordres !' : 'From depot to front, the squad is yours to lead!')}</p>
      <a href="${route('learning',id === 'first-run' ? id : 'mission-'+id)}">${action} →</a> ${current ? '' : downloadPhoto(fr)}
      <div class="campaign-track">${chapters.map((chapter,i) => {
        const name = chapterTitle(chapter,fr);
        const link = route('learning',chapter === 'first-run' ? chapter : 'mission-'+chapter);
        return this.cleared.has(chapter) || chapter === current ? `<a href="${link}" aria-label="${name}" title="${name}">${this.cleared.has(chapter) ? '✓' : i+1}</a>` : `<span title="${name}">${i+1}</span>`;
      }).join('')}</div></div></div>`;
  }
}
