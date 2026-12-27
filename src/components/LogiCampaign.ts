import { path } from './FieldPractice';
import { route } from '../services/routes';

const photo = '/assets/learning/squad-lead.webp';
function downloadPhoto(fr: boolean) {
  return `<a href="${photo}" download="11e-squad-lead.webp">↓ ${fr ? 'Télécharger l’illustration' : 'Download artwork'}</a>`;
}

export type Operation = 'backline' | 'orders' | 'reroute';
export type Chapter = 'first-run' | typeof path[number] | Operation;
export const chapters: Chapter[] = ['first-run', ...path, 'backline', 'orders', 'reroute'];
type Localized = readonly [en: string, fr: string];
type Story = { title: Localized; scene: Localized; dialogue: Localized };

const story: Record<Chapter, Story> = {
  'first-run': {
    title: ['Just in case','J’en pige aucune'],
    scene: ['Justin Case reports for his first shift at West Depot. In his truck are three shovels and a blank notebook. The radio crackles.', 'Jean Pigeokune arrive au dépôt Ouest pour sa première rotation. Dans son camion, trois pelles et un carnet vide. La radio grésille.'],
    dialogue: ['Case, eight respawns left at the bunker. Bring what they need. The three shovels can stay here.', 'Pigeokune, il reste huit réapparitions au bunker. Ramène-leur le nécessaire. Les trois pelles restent ici.'],
  },
  bases: {
    title: ['The empty shelf','Le rayon vide'],
    scene: ['The bunker confirms receipt. Justin puts his first tick in the notebook and sees the gap his delivery left on the shelf at West.', 'Le bunker confirme la réception. Jean coche sa première ligne dans le carnet et voit le vide que sa livraison a laissé au dépôt Ouest.'],
    dialogue: ['Good driving, Case. Now we need to replace those shirts. Grab a hammer and start at the salvage field.', 'Bien roulé, Pigeokune. Maintenant, il faut refaire le stock de shirts. Prends un marteau et commence au champ de ferraille.'],
  },
  farm: {
    title: ['A call from the garage','Le garage appelle'],
    scene: ['Justin has the hang of Salvage. Sam calls from the garage with a request for something the last field couldn’t give him.', 'Jean commence à se débrouiller avec le Salvage. Sam appelle du garage pour lui demander un matériau que le dernier champ ne fournit pas.'],
    dialogue: ['Sam needs 30 Rmats to finish a job. Write down what he actually needs before you take the truck.', 'Il manque 30 Rmats à Sam pour finir le boulot. Note ce qu’il lui faut avant de sortir le camion.'],
  },
  production: {
    title: ['A last-minute call','Un appel de dernière minute'],
    scene: ['At the refinery, Mia shows Justin her production list. A new request comes in, then the depot count changes before he starts the order.', 'À la raffinerie, Mia montre sa liste de production à Jean. Une demande arrive, puis le stock du dépôt change avant même qu’il lance la commande.'],
    dialogue: ['The repair crew needs Bmats. Hold that refinery order. The garage found some stock while you were on your way.', 'Les builders ont besoin de Bmats. Attends avant de lancer ta file. Le garage a retrouvé du stock pendant que tu roulais.'],
  },
  stocks: {
    title: ['Whose crates?','Elles sont à qui, ces caisses ?'],
    scene: ['The count checks out, but two stacks of crates at West have different destinations. Nobody has put that in the notebook.', 'Le comptage est bon, mais les deux piles de caisses au dépôt Ouest n’ont pas la même destination. Personne ne l’a noté dans le carnet.'],
    dialogue: ['These two stacks look the same. Check which crates can go into our reserve before the next shift takes over.', 'Les deux piles se ressemblent. Vérifie quelles caisses peuvent rejoindre notre réserve avant la relève.'],
  },
  transport: {
    title: ['Under fire','Sous les tirs'],
    scene: ['Word gets around at the depot that Justin reads the requests before loading. This time the commander sends him a full order from the front.', 'Au dépôt, on a remarqué que Jean vérifie les demandes avant de charger. Cette fois, le commandant lui transmet une commande complète du front.'],
    dialogue: ['The front has rifles to spare. They need ammo, shirts, bandages and Bmats for repairs. Send a full truck.', 'Le front a des fusils à la pelle. Il lui faut des munitions, des shirts, des bandages et des Bmats pour les réparations. Envoie un camion plein.'],
  },
  msup: {
    title: ['MSUP Fac · Keep the tunnel supplied','MSUP Fac · Sauver le réseau'],
    scene: ['The truck comes back empty. At the workshops supplying West Depot, one line on the list matters more than the orders waiting outside.', 'Le camion revient vide. Dans les ateliers qui alimentent le dépôt Ouest, une ligne de la liste passe avant les commandes en attente.'],
    dialogue: ['You’re taking over the Materials Factory. The maintenance tunnel is almost empty. The next driver leaves in four minutes.', 'Tu prends la relève à la Materials Factory. Le Maintenance Tunnel est presque vide. Le chauffeur repart dans quatre minutes.'],
  },
  ammo: {
    title: ['Ammo Fac · The guns fall silent','Ammo Fac · Les canons se taisent'],
    scene: ['The tunnel has its supplies. Sam comes over from the ammunition workshop and points out the next thing holding up the deliveries.', 'Le tunnel est ravitaillé. Sam revient de l’atelier de munitions et montre à Jean ce qui bloque les prochaines livraisons.'],
    dialogue: ['The battery wants another run of 120 mm. The Ammunition Factory is idle and we have one truck to bring in materials. Make that trip count.', 'La batterie attend une nouvelle série de 120 mm. L’Ammunition Factory est à l’arrêt. On a un seul camion pour apporter les matériaux.'],
  },
  ikf: {
    title: ['IKF · Clear the output','IKF · Libérer la sortie'],
    scene: ['The shell order is running. Justin checks the adjoining workshop and finds a production list with no room to put the finished crates.', 'La série d’obus tourne. Jean passe à l’atelier voisin. Les commandes sont prêtes, mais il manque de la place pour les caisses qui vont sortir.'],
    dialogue: ['The infantry is waiting for three batches of uniforms. You have the materials. Look at how much room is left in the output stockpile.', 'L’infanterie attend trois lots d’uniformes. Tu as les matériaux. Regarde quelle place il reste dans le stock de sortie.'],
  },
  facilities: {
    title: ['Rejected at the gate','Refus au déchargement'],
    scene: ['The crates are off the production list. At the bunker, the driver learns why they still belong on the delivery list.', 'Les caisses sont sorties de la liste de production. Au bunker, Jean comprend pourquoi elles figurent encore sur celle des livraisons.'],
    dialogue: ['The facility handed you a shipment and the bunker won’t take it. Check what kind of crates are on your truck.', 'La facility t’a confié des caisses et le bunker les refuse. Regarde ce que tu as chargé dans le camion.'],
  },
  macro: {
    title: ['Everyone wants a truck','Tout le monde veut un camion'],
    scene: ['Justin has been tracking one truck at a time. The commander puts the depot radio down next to his notebook and asks him to track the whole front.', 'Jusqu’ici, Jean suivait un camion à la fois. Le commandant pose la radio du dépôt à côté du carnet et lui demande de prendre les appels du front.'],
    dialogue: ['Take the radio, Case. Three bunkers are calling and we have two drivers. All three roads are clear. Who can wait for the next run?', 'Prends la radio, Pigeokune. Trois bunkers réclament du ravitaillement et on a deux chauffeurs. Les routes sont sûres. Qui peut attendre la prochaine rotation ?'],
  },
  guerre: {
    title: ['Two calls, one driver','Deux appels, un chauffeur'],
    scene: ['The next war opens. Justin brings the same dog-eared notebook, but this time two teams are waiting for him to set the order of the runs.', 'La guerre suivante commence. Jean ramène le même carnet, déjà tout écorné. Cette fois, deux équipes attendent qu’il fixe l’ordre des rotations.'],
    dialogue: ['The builders and the infantry are both calling. You have one truck and a queue behind you. Give both teams a plan.', 'Les builders et le front appellent en même temps. Tu as un camion et déjà trois chauffeurs qui klaxonnent derrière toi. Annonce ton plan aux deux équipes.'],
  },
  start: {
    title: ['First six loads','Les six premières rotations'],
    scene: ['The first deliveries are confirmed. Mia asks what to refine next so the crews can keep working when those supplies run out.', 'Les premières livraisons sont confirmées. Mia demande quoi raffiner ensuite pour que les équipes puissent continuer quand ces stocks seront épuisés.'],
    dialogue: ['You’re in charge of the refinery schedule. Keep the grenades coming. And leave us enough fuel to get home.', 'Je te laisse organiser les passages à la raffinerie. Il nous faut des grenades. Et de quoi rentrer sans pousser le camion.'],
  },
  primo: {
    title: ['Five minutes to hold','Cinq minutes pour tenir'],
    scene: ['The first production runs are under way. Three drivers take the road toward a new spawn, with Justin in the lead truck.', 'Les premières séries sont lancées. Trois chauffeurs prennent la route vers un nouveau spawn, avec Jean dans le camion de tête.'],
    dialogue: ['The border queue has split the convoy. Make sure your first truck can cover the landing on its own.', 'La file à la frontière a coupé le convoi en deux. Prépare le camion de tête pour que les premiers puissent tenir.'],
  },
  regles: {
    title: ['Night shift','La relève de nuit'],
    scene: ['The new spawn holds. As the next shift arrives, Justin sees that his notes are only useful if the next driver can act on them.', 'Le nouveau spawn tient. Quand la relève arrive, Jean comprend que ses notes doivent aussi servir à celui qui reprend le volant.'],
    dialogue: ['The convoy made it. Give the next shift a way into the reserve and check when it expires. There’s an alert on Discord.', 'Le convoi est passé. Assure-toi que la relève a accès à la réserve et vérifie quand elle expire. Il y a une alerte sur Discord.'],
  },
  outils: {
    title: ['Your turn to brief','À toi de briefer'],
    scene: ['West Depot gets a new recruit. They stand by the truck waiting for a load list, exactly where Justin stood on day one.', 'Une recrue arrive au dépôt Ouest. Elle attend devant le camion avec la même tête que Jean le premier jour.'],
    dialogue: ['They just asked what to load. Remember your first truck? Use the depot report and give them a clear order.', 'La recrue vient de demander quoi charger. Tu te souviens de ton premier camion ? Reprends le relevé du dépôt et donne-lui un ordre clair.'],
  },
  backline: {
    title: ['Run the backline','Prends le back en main'],
    scene: ['The recruit leaves with a clear order. The commander keeps Justin at West to run the production and delivery list for the mill himself.', 'La recrue part avec un ordre clair. Le commandant garde Jean au dépôt Ouest pour lui confier le suivi de la production et des livraisons vers le moulin.'],
    dialogue: ['It’s 15:00. Sam has Bmats at the Factory and Mia has salvage at the Refinery. By 18:30, West Depot needs 480 crates left after we supply the mill. I’ll let you coordinate.', 'Il est 15 h. Sam a les Bmats à l’usine, Mia la ferraille à la raffinerie. À 18 h 30, il doit rester 480 caisses au dépôt Ouest après la livraison au moulin. À toi de répartir le travail.'],
  },
  orders: {
    title: ['One truck, two calls','Un camion, deux demandes'],
    scene: ['The mill confirms its delivery. Justin ticks that line and opens two more while Sam reports the stock left at West.', 'Le moulin confirme la réception. Jean coche la ligne et en ouvre deux autres pendant que Sam confirme le stock restant au dépôt Ouest.'],
    dialogue: ['It’s 18:30. The op lead has released 22 crates at West Depot for the bridge and the ridge. Only one truck can leave now. What’s your call?', 'Il est 18 h 30. Le lead op libère 22 caisses au dépôt Ouest pour le pont et la crête. Un seul camion peut partir. Comment tu t’organises ?'],
  },
  reroute: {
    title: ['The road is cut','La route est coupée'],
    scene: ['The ridge’s crates stay at West for the next driver. Justin is setting off with the bridge’s load when a new message changes the plan.', 'Les caisses de la crête attendent le prochain chauffeur au dépôt Ouest. Jean part avec le chargement du pont quand un message bouscule le plan.'],
    dialogue: ['18:32. Scouts report partisans on the direct road. The op lead still expects you at 18:40. Get on the radio.', '18 h 32. Des partisans ont été repérés sur la route directe. Le lead op t’attend toujours à 18 h 40. Prends la radio.'],
  },
};

export function chapterTitle(id: Chapter, fr: boolean) {
  return story[id].title[fr ? 1 : 0];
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
    <p class="campaign-scene">${story[id].scene[fr ? 1 : 0]}</p>
    ${commanderDialogue(story[id].dialogue[fr ? 1 : 0],fr)}</div>`;
}

export function epilogue(fr: boolean) {
  const t = (en: string, french: string) => fr ? french : en;
  return `<article class="campaign-epilogue">
    <div class="epilogue-scene">
      <img class="epilogue-art" src="/assets/learning/epilogue.webp" width="1600" height="900"
        alt="${t('At dawn, the commander offers Justin the keys to a truck at West Depot.', 'À l’aube, le commandant tend à Jean les clés d’un camion au dépôt Ouest.')}">
      <div class="epilogue-copy">
        <small>${t('Epilogue · West Depot, dawn', 'Épilogue · Dépôt Ouest, à l’aube')}</small>
        <h1 tabindex="-1">${t('A squad of your own', 'Une squad à toi')}</h1>
        <p>${t(
          'Justin had left one line open when he came back from the bridge. The ridge driver called later to confirm receipt. Only then did Justin tick it and hand the notebook over to the night shift.',
          'En rentrant du pont, Jean avait laissé une ligne ouverte. Le chauffeur de la crête a confirmé sa livraison un peu plus tard. Jean a alors coché la case et passé le carnet à l’équipe de nuit.',
        )}</p>
        <p>${t(
          'At dawn the commander finds him back at the depot. He sets a ring of keys on the desk, beside the notebook.',
          'À l’aube, le commandant le retrouve au dépôt. Il pose un trousseau sur la table, à côté du carnet.',
        )}</p>
      </div>
    </div>
    <div class="epilogue-after">
      <div>
        ${commanderDialogue(t(
          'I remember the three shovels, Case. Now I can hand you a list at the start of a shift and know who’s doing what by the end. I’ve got two drivers looking for a lead. I’d like you to run their logi squad.',
          'Je me souviens des trois pelles, Pigeokune. Aujourd’hui, je peux te confier une liste en début de service et savoir le soir où en est chaque livraison. J’ai deux chauffeurs qui cherchent un chef. Je te propose de mener leur squad logi.',
        ),fr)}
        <p>${t(
          'Justin picks up the keys. Outside, two drivers are waiting. He asks for their names and opens the notebook to a fresh page.',
          'Jean prend les clés. Deux chauffeurs attendent dehors. Il leur demande leurs noms et ouvre le carnet à une page neuve.',
        )}</p>
      </div>
      <aside class="epilogue-notebook">
        <h2>${t('First page as Squad Lead', 'Première page de Squad Lead')}</h2>
        <ul>
          <li>${t('Read the depot count and check what the front needs.', 'Vérifier le stock du dépôt et les besoins du front.')}</li>
          <li>${t('Give each driver a destination, a load and a time to report back.', 'Noter pour chaque chauffeur le chargement, la destination et l’heure du prochain point.')}</li>
          <li>${t('Tick each run once it’s received. Brief whoever takes the next shift.', 'Cocher chaque livraison après confirmation. Préparer le briefing de la relève.')}</li>
        </ul>
      </aside>
    </div>
    <footer class="epilogue-actions">
      <a href="${route('todolist')}">${t('Prepare a production to-do list', 'Préparer une todolist de production')} →</a>
      <a href="${route('learning')}">${t('Back to Learning', 'Retour à Learning')} →</a>
      <a href="/assets/learning/epilogue.webp" download="11e-epilogue.webp">↓ ${t('Download artwork', 'Télécharger l’illustration')}</a>
    </footer>
  </article>`;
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
    const action = !current ? (fr ? 'Lire l’épilogue' : 'Read the epilogue') : id === 'first-run' ? (fr ? 'Prendre le volant' : 'Take the wheel') : (fr ? 'Reprendre' : 'Resume');
    const synopsis = !current
      ? (fr ? 'Du back au front, la squad est à tes ordres !' : 'From depot to front, the squad is yours to lead!')
      : story[id].scene[fr ? 1 : 0];
    return `<div class="run-cover${current ? '' : ' promoted'}" style="${current ? artwork(id) : `--art:url('${photo}')`}">
      <div>
      <small>11e · ${!current ? 'Squad Lead' : fr ? 'CAMPAGNE LOGI' : 'LOGI CAMPAIGN'} · ${current ? chapters.indexOf(id)+1 : chapters.length} / ${chapters.length}</small>
      <h2>${fr ? 'Jean Pigeokune' : 'Justin Case'}</h2>
      <p>${synopsis}</p>
      <a href="${route('learning',!current ? 'epilogue' : id === 'first-run' ? id : 'mission-'+id)}">${action} →</a> ${current ? '' : downloadPhoto(fr)}
      <div class="campaign-track">${chapters.map((chapter,i) => {
        const name = chapterTitle(chapter,fr);
        const link = route('learning',chapter === 'first-run' ? chapter : 'mission-'+chapter);
        return this.cleared.has(chapter) || chapter === current ? `<a href="${link}" aria-label="${name}" title="${name}">${this.cleared.has(chapter) ? '✓' : i+1}</a>` : `<span title="${name}">${i+1}</span>`;
      }).join('')}</div></div></div>`;
  }
}
