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
    'Case, eight respawns left at the bunker. Bring what they need. The three shovels can stay here.',
    'Pigeokune, il reste huit réapparitions au bunker. Ramène-leur le nécessaire. Les trois pelles restent ici.'],
  bases: ['The empty shelf','Le rayon vide',
    'Good driving, Case. Now we need to replace those shirts. Grab a hammer and start at the salvage field.',
    'Bien roulé, Pigeokune. Maintenant, il faut refaire le stock de shirts. Prends un marteau et commence au champ de ferraille.'],
  farm: ['A call from the garage','Le garage appelle',
    'The garage needs 30 Rmats to finish a job. Find out what to gather before you take the truck.',
    'Il manque 30 Rmats au garage pour finir le boulot. Vérifie quoi récolter avant de sortir le camion.'],
  production: ['A last-minute call','Un appel de dernière minute',
    'The repair crew needs Bmats. Hold that refinery order. The garage found some stock while you were on your way.',
    'Les builders ont besoin de Bmats. Attends avant de lancer ta file. Le garage a retrouvé du stock pendant que tu roulais.'],
  stocks: ['Whose crates?','Elles sont à qui, ces caisses ?',
    'These two stacks look the same. Check which crates can go into our reserve before the next shift takes over.',
    'Les deux piles se ressemblent. Vérifie quelles caisses peuvent rejoindre notre réserve avant la relève.'],
  transport: ['Under fire','Sous les tirs',
    'The front has rifles to spare. They need ammo, shirts, bandages and Bmats for repairs. Send a full truck.',
    'Le front a des fusils à la pelle. Il lui faut des munitions, des shirts, des bandages et des Bmats pour les réparations. Envoie un camion plein.'],
  msup: ['MSUP Fac · Keep the tunnel supplied','MSUP Fac · Sauver le réseau',
    'You’re taking over the Materials Factory. The maintenance tunnel is almost empty. The next driver leaves in four minutes.',
    'Tu prends la relève à la Materials Factory. Le Maintenance Tunnel est presque vide. Le chauffeur repart dans quatre minutes.'],
  ammo: ['Ammo Fac · The guns fall silent','Ammo Fac · Les canons se taisent',
    'The battery wants another run of 120 mm. The Ammunition Factory is idle and we have one truck to bring in materials. Make that trip count.',
    'La batterie attend une nouvelle série de 120 mm. L’Ammunition Factory est à l’arrêt. On a un seul camion pour apporter les matériaux.'],
  ikf: ['IKF · Clear the output','IKF · Libérer la sortie',
    'The infantry is waiting for three batches of uniforms. You have the materials. Look at how much room is left in the output stockpile.',
    'L’infanterie attend trois lots d’uniformes. Tu as les matériaux. Regarde quelle place il reste dans le stock de sortie.'],
  facilities: ['Rejected at the gate','Refus au déchargement',
    'The facility handed you a shipment and the bunker won’t take it. Check what kind of crates are on your truck.',
    'La facility t’a confié des caisses et le bunker les refuse. Regarde ce que tu as chargé dans le camion.'],
  macro: ['Everyone wants a truck','Tout le monde veut un camion',
    'Take the radio, Case. Three bunkers are calling and we have two drivers. All three roads are clear. Who can wait for the next run?',
    'Prends la radio, Pigeokune. Trois bunkers réclament du ravitaillement et on a deux chauffeurs. Les routes sont sûres. Qui peut attendre la prochaine rotation ?'],
  guerre: ['Two calls, one driver','Deux appels, un chauffeur',
    'New war. The builders and the infantry are both calling. You have one truck and a queue behind you. Give both teams a plan.',
    'Nouvelle guerre. Les builders et le front appellent en même temps. Tu as un camion et déjà trois chauffeurs qui klaxonnent derrière toi. Annonce ton plan.'],
  start: ['First six loads','Les six premières rotations',
    'You’re in charge of the refinery schedule. Keep the grenades coming. And leave us enough fuel to get home.',
    'Je te laisse organiser les passages à la raffinerie. Il nous faut des grenades. Et de quoi rentrer sans pousser le camion.'],
  primo: ['Five minutes to hold','Cinq minutes pour tenir',
    'You’re leading three trucks to a new spawn. The border queue has split the convoy. Make sure your first truck can cover the landing on its own.',
    'Tu ouvres le convoi vers le nouveau spawn. La file à la frontière a coupé le groupe en deux. Prépare le camion de tête pour que les premiers puissent tenir.'],
  regles: ['Night shift','La relève de nuit',
    'The convoy made it. Give the next shift a way into the reserve and check when it expires. There’s an alert on Discord.',
    'Le convoi est passé. Assure-toi que la relève a accès à la réserve et vérifie quand elle expire. Il y a une alerte sur Discord.'],
  backline: ['Run the backline','Prends le back en main',
    'It’s 15:00. Sam has Bmats at the Factory and Mia has salvage at the Refinery. By 18:30, West Depot needs 480 crates left after we supply the mill. I’ll let you coordinate.',
    'Il est 15 h. Sam a les Bmats à l’usine, Mia la ferraille à la raffinerie. À 18 h 30, il doit rester 480 caisses au dépôt Ouest après la livraison au moulin. À toi de répartir le travail.'],
  orders: ['One truck, two calls','Un camion, deux demandes',
    'It’s 18:30. The mill is supplied. The op lead has released 22 crates at West Depot for the bridge and the ridge. Only one truck can leave now. What’s your call?',
    'Il est 18 h 30. Le moulin est ravitaillé. Le lead op libère 22 caisses au dépôt Ouest pour le pont et la crête. Un seul camion peut partir. Comment tu t’organises ?'],
  reroute: ['The road is cut','La route est coupée',
    '18:32. Your truck is loaded for the bridge. Scouts report partisans on the direct road. The op lead still expects you at 18:40. Get on the radio.',
    '18 h 32. Ton camion est chargé pour le pont. Des partisans ont été repérés sur la route directe. Le lead op t’attend toujours à 18 h 40. Prends la radio.'],
  outils: ['Your turn to brief','À toi de briefer',
    'That new recruit just asked what to load. Remember your first truck? Use the depot report and give them a clear order.',
    'La recrue vient de demander quoi charger. Tu te souviens de ton premier camion ? Reprends le relevé du dépôt et donne-lui un ordre clair.'],
};
const opening = [
  'Justin Case has just joined the logistics squad. He’s packed three shovels “just in case”. His first order is already coming over the radio.',
  'Jean Pigeokune vient de rejoindre la squad logi du 11e. « Les shirts, les Bmats, les Emats… j’en pige aucune. » La radio grésille.',
];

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

export function commanderDialogue(text: string, fr: boolean) {
  return `<div class="campaign-dialogue">
    <img src="/assets/learning/commander.webp" alt="" width="80" height="80">
    <div class="campaign-dialogue-bubble">
      <strong>${fr ? 'Le commandant' : 'The commander'}</strong>
      <p>${text}</p>
    </div>
  </div>`;
}

export function briefing(id: Chapter, fr: boolean) {
  const pos = chapters.indexOf(id);

  const rank = (fr ? ['Recrue','Chauffeur','Logisticien','Chef de convoi'] : ['Recruit','Driver','Quartermaster','Convoy lead'])[Math.floor(pos * 4 / chapters.length)];
  return `<div class="campaign-story" style="${artwork(id)}">
    <small>${fr ? 'Jean Pigeokune' : 'Justin Case'} · ${rank} · ${pos+1}/${chapters.length}</small>
    <h1 tabindex="-1">${chapterTitle(id,fr)}</h1>
    ${commanderDialogue(story[id][fr ? 3 : 2],fr)}</div>`;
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
    const synopsis = !current
      ? (fr ? 'Du back au front, la squad est à tes ordres !' : 'From depot to front, the squad is yours to lead!')
      : id === 'first-run' ? opening[fr ? 1 : 0]
        : fr ? `« ${story[id][3]} »` : `“${story[id][2]}”`;
    return `<div class="run-cover${current ? '' : ' promoted'}" style="${current ? artwork(id) : `--art:url('${photo}')`}">
      <div>
      <small>11e · ${!current ? 'Squad Lead' : fr ? 'CAMPAGNE LOGI' : 'LOGI CAMPAIGN'} · ${current ? chapters.indexOf(id)+1 : chapters.length} / ${chapters.length}</small>
      <h2>${fr ? 'Jean Pigeokune' : 'Justin Case'}</h2>
      <p>${synopsis}</p>
      <a href="${route('learning',id === 'first-run' ? id : 'mission-'+id)}">${action} →</a> ${current ? '' : downloadPhoto(fr)}
      <div class="campaign-track">${chapters.map((chapter,i) => {
        const name = chapterTitle(chapter,fr);
        const link = route('learning',chapter === 'first-run' ? chapter : 'mission-'+chapter);
        return this.cleared.has(chapter) || chapter === current ? `<a href="${link}" aria-label="${name}" title="${name}">${this.cleared.has(chapter) ? '✓' : i+1}</a>` : `<span title="${name}">${i+1}</span>`;
      }).join('')}</div></div></div>`;
  }
}
