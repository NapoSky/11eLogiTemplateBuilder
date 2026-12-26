import { route } from '../services/routes';

export function firstRunIntro(fr: boolean) {
  return `<div class="run-cover">
    <small>01 &nbsp; / &nbsp; ${fr ? 'MISSION DÉBUTANT' : 'BEGINNER MISSION'} · 5 MIN</small>
    <h2>${fr ? 'Ta première livraison' : 'Your first logi run'}</h2>
    <p>${fr ? 'Il reste huit réapparitions au front. Un camion t’attend au dépôt. Que vas-tu charger ?' : 'Eight respawns left at the front. A truck is waiting at the depot. What will you load?'}</p>
    <a href="${route('learning','first-run')}">${fr ? 'Prendre le volant' : 'Take the wheel'} →</a>
  </div>`;
}

export class FirstRun {
  private cargo?: number;
  private road?: number;

  mount(host: HTMLElement, fr: boolean) {
    const t = (en: string, french: string) => fr ? french : en;
    const icons = '/assets/icons/Textures/UI/';
    const answers = [
      [
        t('124 rifles are already there. What lets a soldier respawn?', 'Il y a déjà 124 fusils. De quoi dépend la réapparition d’un soldat ?'),
        t('Exactly. Each respawn uses one Soldier Supply. Load crates of these “shirts” from the public stockpile into the truck.', 'Exact. Chaque réapparition consomme une Soldier Supply. Charge des caisses de ces « shirts » depuis le stock public dans le camion.'),
        t('The base still has 380 clips. Without Soldier Supplies, nobody can respawn to use them.', 'Il reste 380 chargeurs. Sans Soldier Supplies, personne ne pourra réapparaître pour les utiliser.'),
      ],
      [
        t('Take the detour. Check the map and ask for a fresh report before setting out.', 'Prends le détour. Vérifie la carte et demande une confirmation récente avant de partir.'),
        t('Enemy scouts were just spotted there. A short drive can cost you the whole load. Try again.', 'Des éclaireurs ennemis viennent d’y être signalés. Tu risques de perdre toute la cargaison. Réessaie.'),
      ],
    ];
    const stock = [
      ['RifleW', t('Rifles','Fusils'), 124],
      ['ClothItemIcon', 'Soldier Supplies', 8],
      ['RifleAmmoItemIcon', t('7.62 mm clips','Chargeurs 7,62 mm'), 380],
    ];
    host.innerHTML = `
      <small>11e / ${t('TRAINING SCENARIO','EXERCICE')} 01</small>
      <h1 tabindex="-1">${t('Your first logi run','Ta première livraison')}</h1>
      <div class="run-truck"><img alt="" src="${icons}VehicleIcons/TruckWarVehicleIcon.png">
        <div><strong>Dunne Transport · 15 ${t('slots','places')} · Diesel</strong>
        <p>${t('At a friendly storage depot, take an available truck from public stock and check the fuel. Open the map and hover over the front-line base to see its supplies.', 'Dans un dépôt allié, prends un camion disponible dans le stock public et vérifie le carburant. Ouvre la carte et survole la base du front pour consulter ses réserves.')}</p></div>
      </div>
      <section>
        <small>01 / ${t('BUNKER BASE · STOCKPILE','BASE BUNKER · STOCK')}</small>
        <h2>${t('Only eight respawns left. What do you load first?', 'Encore huit réapparitions. Que charges-tu en priorité ?')}</h2>
        <div class="run-options">${stock.map(([icon,name,count]) => `<button><img alt="" src="${icons}ItemIcons/${icon}.png">${name} <b>× ${count}</b></button>`).join('')}</div>
        <p role="status"></p>
      </section>
      <section>
        <small>02 / ${t('RADIO REPORT','MESSAGE RADIO')}</small>
        <h2>${t('Enemy scouts at the bridge. Which road do you take?', 'Éclaireurs ennemis au pont. Quelle route prends-tu ?')}</h2>
        <div class="run-options"><button>${t('Forest road · clear at last check','Route forestière · dernier passage sans incident')}</button><button>${t('Bridge · 2 min faster','Pont · 2 min de moins')}</button></div>
        <p role="status"></p>
      </section>
      <section>
        <small>03 / ${t('DELIVERY','LIVRAISON')}</small>
        <h2>${t('Get the shirts into the base','Livre les shirts à la base')}</h2>
        <p>${t('Pull up close without blocking the entrance. From the driver’s seat, open the base inventory (E by default). Right-click a crate in your truck and select “Submit All to Stockpile”. Check that the Soldier Supplies count went up.', 'Gare-toi près de la base sans bloquer l’entrée. Depuis le siège conducteur, ouvre son inventaire (E par défaut). Fais un clic droit sur une caisse du camion et choisis « Submit All to Stockpile ». Vérifie que le nombre de Soldier Supplies a augmenté.')}</p>
      </section>
      <footer><a href="${route('learning','bases')}">${t('Explore the full supply chain','Découvrir toute la chaîne logistique')} →</a>
      <a href="${route('learning','transport')}">${t('Transport guide','Guide du transport')} →</a></footer>`;
    host.querySelectorAll('.run-options').forEach((group, i) => {
      const buttons = group.querySelectorAll('button');
      const select = (index: number) => {
        if (i === 0) this.cargo = index;
        else this.road = index;
        buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(index === j)));
        group.nextElementSibling!.textContent = answers[i][index];
      };
      buttons.forEach((button, index) => {
        button.onclick = () => select(index);
        button.setAttribute('aria-pressed', 'false');
      });
      const saved = i === 0 ? this.cargo : this.road;
      if (saved !== undefined) select(saved);
    });
  }
}
