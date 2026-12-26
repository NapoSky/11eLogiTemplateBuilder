const icons = {
  hammer: ['HammerIcon', 'Hammer', 'Marteau'],
  sledge: ['SledgeHammerItemIcon', 'Sledgehammer', 'Masse'],
  harvester: ['VehicleIcons/Harvester', 'Harvester', 'Moissonneuse'],
  truck: ['VehicleIcons/TruckVehicleIcon', 'Truck', 'Camion'],
  flatbed: ['VehicleIcons/FlatbedTruckVehicleIcon', 'Flatbed', 'Flatbed'],
  train: ['VehicleIcons/TrainEngineVehicleIcon', 'Train', 'Train'],
  ship: ['VehicleIcons/Freighter02ItemIcon', 'Freighter', 'Cargo'],
  radio: ['RadioItemIcon', 'Radio', 'Radio'],
  rifle: ['RifleW', 'Loughcaster', 'Loughcaster'],
  ammo: ['RifleAmmoItemIcon', '7.62 mm', '7,62 mm'],
  shirts: ['ClothItemIcon', 'Soldier Supplies', 'Shirts'],
  bmat: ['BasicMaterialsIcon', 'Bmats', 'Bmats'],
  emat: ['ExplosiveMaterialIcon', 'Emats', 'Emats'],
  mammons: ['HEGrenadeItemIcon', 'Mammon', 'Mammon'],
  salvage: ['SalvageIcon', 'Salvage', 'Salvage'],
  crate: ['FacilityTransferCrateIcon', 'Crates', 'Caisses'],
  depot: ['StructureIcons/StorageItemIcon', 'Depot', 'Dépôt'],
  cm: ['Facilities/ConstructionMaterialsIcon', 'Construction materials', 'Matériaux de construction'],
  msup: ['MaintenanceSuppliesIcon', 'Maintenance supplies', 'Msupps'],
  shell: ['LightArtilleryAmmoItemIcon', '120 mm', '120 mm'],
  diesel: ['Slate/Images/ResourceFuelIcon', 'Diesel', 'Diesel'],
  bandage: ['BandagesItemIcon', 'Bandages', 'Bandages'],
  sticky: ['StickyBombIcon', 'AT grenades', 'Grenades AT'],
  frag: ['GrenadeItemIcon', 'Frag grenades', 'Grenades frag'],
  aid: ['FirstAidKitItem', 'First aid', 'Premiers soins'],
  filter: ['GasMaskFilterIcon', 'Filters', 'Filtres'],
  mask: ['GasmaskIcon', 'Gas masks', 'Masques'],
  plasma: ['BloodPlasmaItemIcon', 'Plasma', 'Plasma'],
  trauma: ['TraumaKitItemIcon', 'Trauma kits', 'Kits de trauma'],
  shovel: ['ShovelIcon', 'Shovels', 'Pelles'],
  components: ['ComponentsIcon', 'Components', 'Composants'],
  sulfur: ['SulfurIcon', 'Sulfur', 'Soufre'],
  rmat: ['RefinedMaterialsIcon', 'Rmats', 'Rmats'],
} as const;

export type Icon = keyof typeof icons;
type Cargo = Partial<Record<Icon, number>>;
const trucks: Cargo[] = [
  { shirts: 5, rifle: 1, ammo: 1, bandage: 1, sticky: 1, frag: 1, bmat: 5 },
  { shirts: 10, rifle: 1, ammo: 2, sticky: 2 },
  { bmat: 10, aid: 1, bandage: 1, filter: 1, mask: 1, frag: 1 },
  { bmat: 6, radio: 1, plasma: 1, trauma: 1, shovel: 1, mammons: 4, frag: 1 },
];

export function image(key: Icon) {
  const name = icons[key][0];
  const path = name.startsWith('Slate/') ? name : 'Textures/UI/' + (name.includes('/') ? name : 'ItemIcons/' + name);
  return `<img loading="lazy" alt="" src="/assets/icons/${path}.png">`;
}

function visual(name: string, fr: boolean): string {
  const t = (en: string, french: string) => fr ? french : en;
  const label = (id: Icon) => icons[id][fr ? 2 : 1];
  const row = (id: Icon, text: string, value: string) =>
    `<li>${image(id)}<strong>${text}</strong><span>${value}</span></li>`;
  const panel = (caption: string, ...rows: string[]) =>
    `<figcaption>${caption}</figcaption><ul class="learn-facts">${rows.join('')}</ul>`;
  const cargo = (n: number) => {
    const load = trucks[n];
    const total = Object.values(load).reduce((a,b) => a + b, 0);
    return `<section class="learn-cargo"><h4>${t('Truck','Camion')} ${n || 1} · ${total}/15</h4>
      <ul>${(Object.keys(load) as Icon[]).map(id => `<li>${image(id)}<b>×${load[id]}</b>${label(id)}</li>`).join('')}</ul></section>`;
  };
  switch (name) {
    case 'upkeep':
      return panel(t('From field to upkeep','Du champ à l’entretien'),
        row('salvage','Salvage','150'), row('msup','Materials Factory','20 Msupps'),
        row('truck',t('Delivery','Livraison'),'Maintenance Tunnel'));
    case 'solo':
    case 'convoy':
      return `<figcaption>${t('Example load · quantities in crates', 'Exemple de chargement · quantités en caisses')}</figcaption>` +
        (name === 'solo' ? cargo(0) : [1,2,3].map(cargo).join(''));
    case 'start': {
      const loads: Icon[] = ['emat','bmat','bmat','emat','bmat','diesel'];
      return `<figcaption>${t('Personal queue · one truckload of salvage per step', 'File personnelle · un camion de salvage par étape')}</figcaption>
        <ol class="learn-load">${loads.map((id,i) => `<li>${image(id)}${i + 1} · ${label(id)}</li>`).join('')}</ol>`;
    }
    case 'bases':
      return panel(t('Follow a crate of supplies','Le trajet d’une caisse'),
        row('salvage','01 · Salvage',t('Field → Refinery','Champ → Raffinerie')),
        row('bmat','02 · Bmats',t('Refinery → Factory','Raffinerie → Usine')),
        row('shirts','03 · Soldier Supplies',t('Factory → Spawn','Usine → Spawn')));
    case 'guerre':
      return panel(t('Which squad should I join?', 'Quelle escouade rejoindre ?'),
        row('truck',t('Move supplies','Livrer'),t('Rear logistics','Logistique arrière')),
        row('rifle',t('Take ground','Conquérir'),t('Front line','Front')),
        row('hammer',t('Secure a position','Consolider'),t('Builders','Construction')));
    case 'tools':
      return panel(t('Tools in the field','Outils sur le terrain'),
        row('hammer',label('hammer'),t('Salvage and coal','Ferraille et charbon')),
        row('sledge',label('sledge'),t('Also components and sulfur','Aussi composants et soufre')),
        row('harvester','Harvester',t('Bulk gathering · needs fuel','Gros volumes · prévoir du carburant')));
    case 'farm':
      return panel(t('Choose a field by output','Quel champ pour quel besoin ?'),
        row('salvage','Salvage','Bmats · Emats · Diesel'),
        row('components',label('components'),'Rmats'),
        row('sulfur',label('sulfur'),'HEmats'));
    case 'production':
      return panel(t('Refinery · example batches','Raffinerie · exemples de lots'),
        row('bmat','200 Salvage','100 Bmats'), row('diesel','200 Salvage','2 000 L · Diesel'),
        row('rmat','200 '+label('components'),'10 Rmats'));
    case 'facilities':
      return panel(t('Route each output','Où envoyer chaque production ?'),
        row('msup','Msupps',t('Maintenance tunnel','Tunnel de maintenance')),
        row('shell','CM + HEmats',t('Ammo Factory → Shells','Ammo Factory → Obus')),
        row('frag','CM + Emats','Infantry Kit Factory → Grenades'));
    case 'stocks':
      return panel(t('Where can I submit this crate?', 'Où déposer cette caisse ?'),
        row('crate',t('Reservable','Réservable'),t('Private or public','Privé ou public')),
        row('depot',t('Taken from public stock','Retirée du public'),t('Public only','Public uniquement')));
    case 'regles':
      return panel(t('Discord · stockpiles-codes','Discord · stockpiles-codes'),
        row('depot',t('New reserve','Nouvelle réserve'),'<code>/stockpiles add</code>'),
        row('radio',t('Timer refreshed in game','Délai actualisé en jeu'),t('React to the bot message','Réagir au message du bot')));
    case 'transport':
      return panel(t('Check the unloading point first','Vérifie le déchargement avant de partir'),
        row('truck',label('truck'),t('Direct to spawn','Directement au spawn')),
        row('flatbed',label('flatbed'),t('Crane at both ends','Grue aux deux extrémités')),
        row('train','Train',t('Continuous rail link','Voie ferrée continue')),
        row('ship',label('ship'),t('Connected seaports','Ports reliés par voie navigable')));
    case 'macro':
      return panel(t('Example · how many crates to order?', 'Exemple · combien de caisses commander ?'),
        row('shirts',t('Target','Objectif'),'100'),
        row('depot',t('Available locally','Disponibles sur place'),'− 45'),
        row('truck',t('Confirmed in transit','En route, confirmées'),'− 15'),
        row('crate',t('Still needed','Reste à produire'),'40'));
    case 'outils':
      return panel(t('Which workspace?', 'Quel onglet utiliser ?'),
        row('crate',t('Set a target','Définir un objectif'),'Template'),
        row('depot',t('Compare a CSV','Comparer un CSV'),'Stockpiles'),
        row('radio',t('Prepare the briefing','Préparer le briefing'),'Production'));
    default: throw new Error('Unknown learning visual: ' + name);
  }
}

export function illustrate(article: HTMLElement, fr: boolean) {
  article.querySelectorAll<HTMLElement>('figure[data-visual]').forEach(figure => {
    figure.innerHTML = visual(figure.dataset.visual!, fr);
  });
}
