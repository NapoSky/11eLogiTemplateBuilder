import { bindChoices } from './LearningMissions';
import { route } from '../services/routes';

import { briefing } from './LogiCampaign';

export class FirstRun {
  private cargo?: number;
  private road?: number;

  mount(host: HTMLElement, fr: boolean, complete: () => void) {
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
      ${briefing('first-run',fr)}
      <p class="radio-call">${t('“Case, eight respawns left at the bunker. Bring what we need. Leave the shovels.”','« Pigeokune, il reste huit réapparitions au bunker. Ramène le nécessaire. Et laisse les pelles. »')}</p>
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
      <button class="practice-jump deliver">${t('Submit the shipment','Déposer la cargaison')}</button>
      <div class="practice-finish" role="status"></div>
      <footer><a href="${route('learning','bases')}">${t('Explore the full supply chain','Découvrir toute la chaîne logistique')} →</a>
      <a href="${route('learning','transport')}">${t('Transport guide','Guide du transport')} →</a></footer>`;
    const report = host.querySelector<HTMLElement>('.practice-finish')!;
    const deliver = host.querySelector<HTMLButtonElement>('.deliver')!;
    const readiness = document.createElement('p');
    deliver.before(readiness);
    const update = () => {
      const cargo = this.cargo === 1;
      const road = this.road === 0;
      readiness.textContent = (cargo ? '✓ ' : '○ ') + t('Cargo','Chargement') + '  ·  ' + (road ? '✓ ' : '○ ') + t('Route','Itinéraire');
    };
    update();
    deliver.onclick = () => {
      if (this.cargo !== 1 || this.road !== 0) {
        const checkCargo = this.cargo !== 1;
        report.classList.add('mission-error');
        report.textContent = checkCargo ? t('Check the bunker inventory. Which item allows respawns?', 'Vérifie les stocks du bunker. Quel objet permet de réapparaître ?') :
          t('Check the radio report and choose a safe route.', 'Relis le message radio et choisis un itinéraire sûr.');
        host.querySelectorAll('.run-options')[checkCargo ? 0 : 1].querySelector('button')?.focus();
        return;
      }
      complete();
      report.classList.remove('mission-error');
      report.innerHTML = `✓ ${t('“Shirts received, Case. You’re on the roster.”','« Shirts reçues, Pigeokune. Bienvenue dans la squad. »')} <a href="#/learning/mission-bases">${t('Return to the depot','Retour au dépôt')} →</a>`;
    };
    host.querySelectorAll('.run-options').forEach((group, i) => {
      bindChoices(group, fr, i === 0 ? 1 : 0, answers[i], index => {
        report.classList.remove('mission-error');
        report.textContent = '';
        if (i === 0) this.cargo = index;
        else this.road = index;
        update();
      }, i === 0 ? this.cargo : this.road);
    });
  }
}
