import type { Guide } from './fieldGuides';

const icons = {
  hammer: ['HammerIcon', 'Hammer', 'Marteau'],
  sledge: ['SledgeHammerItemIcon', 'Sledgehammer', 'Masse'],
  harvester: ['VehicleIcons/Harvester', 'Harvester', 'Moissonneuse'],
  truck: ['VehicleIcons/TruckVehicleIcon', 'Truck', 'Camion'],
  flatbed: ['VehicleIcons/FlatbedTruckVehicleIcon', 'Flatbed', 'Plateau'],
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
} as const;

type Figure = [heading: number, en: string, fr: string, ...items: (keyof typeof icons)[]];
const at = (index: number, [, en, fr, ...items]: Figure): Figure => [index, en, fr, ...items];
const transport: Figure = [0, 'Transport options', 'Modes de transport', 'truck', 'flatbed', 'train', 'ship'];
const kits: Figure = [0, 'Infantry supplies', 'Ravitaillement infanterie', 'shirts', 'rifle', 'ammo', 'mammons'];
const field: Figure = [0, 'Harvesting tools', 'Outils de récolte', 'hammer', 'sledge', 'harvester'];
const reserves: Figure = [0, 'Depot transfer', 'Transfert au dépôt', 'truck', 'crate', 'depot'];
const kit: Figure = [0, 'Driver essentials', 'Équipement du chauffeur', 'radio', 'hammer', 'bmat'];
const production: Figure = [0, 'From salvage to grenades', 'Du salvage aux grenades', 'salvage', 'bmat', 'emat', 'mammons'];

// Section positions are shared by both languages. A missing heading simply skips its visual.
const figures: Record<Guide, Figure[]> = {
  bases: [kits, at(2, field), at(5, transport)],
  start: [kits, at(1, kit)],
  primo: [kits],
  guerre: [production, at(1, kits)],
  regles: [reserves],
  stocks: [reserves, at(4, kits)],
  transport: [transport, at(8, kit)],
  production: [production, at(3, kits)],
  farm: [field, at(4, kit)],
  facilities: [[1, 'Compound supplies', 'Approvisionnement du compound', 'salvage', 'cm', 'msup', 'shell']],
  macro: [at(2, kits), at(4, transport)],
  outils: [reserves],
};

export function illustrate(article: HTMLElement, id: Guide, fr: boolean) {
  const headings = article.querySelectorAll('h2');
  for (const [index, en, label, ...items] of figures[id]) {
    const figure = document.createElement('figure');
    figure.innerHTML = `<figcaption>${fr ? label : en}</figcaption><div>${items.map(key => {
      const [path, name, nom] = icons[key];
      return `<span><img loading="lazy" alt="" src="/assets/icons/Textures/UI/${path.includes('/') ? path : 'ItemIcons/' + path}.png">${fr ? nom : name}</span>`;
    }).join('')}</div>`;
    headings[index]?.after(figure);
  }
}
