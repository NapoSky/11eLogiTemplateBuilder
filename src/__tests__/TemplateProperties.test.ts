import { store } from '../store';
import { TemplateProperties } from '../components/TemplateProperties';

let properties: TemplateProperties;
const input = (value: string) => {
  const field = document.getElementById('selected-icon-quantity') as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('change', { bubbles: true }));
};
const selectIcon = () => document.querySelector<HTMLElement>('.section-icon')!.click();
const quantity = () => store.sections[0].icons[0].quantity;

beforeEach(() => {
  store.setViewMode('template');
  store.sections = [{ id: 'section', title: 'Ammo', color: '#ffffff', x: 0, y: 0, width: 200, height: 200,
    icons: [{ id: 'icon', iconId: 'ammo', filename: 'ammo.png', path: '/ammo.png', gridRow: 0, gridCol: 0, quantity: 20 }] }];
  store.setIcons([{ id: 'ammo', filename: 'ammo.png', path: '/ammo.png', category: 'Small Arms', displayName: 'Ammo' }]);
  store.setSubtypes([{ filename: 'crate.png', path: '/crate.png', displayName: 'Crate' }]);
  document.body.innerHTML = `<input id="template-property-mode" type="checkbox"><div id="template-properties"></div>
    <div id="main-view"><div class="section-icon" data-section-id="section" data-icon-instance-id="icon"></div></div>`;
  properties = new TemplateProperties();
  properties.mount();
  properties.refresh();
});
afterEach(() => { properties.destroy(); document.body.innerHTML = ''; });

function toolbar(): void {
  const toggle = document.getElementById('template-property-mode') as HTMLInputElement;
  toggle.checked = true; toggle.dispatchEvent(new Event('change'));
  selectIcon();
}

test('compact is the default and opens the existing menu for the selected instance', async () => {
  expect((document.getElementById('template-properties') as HTMLElement).hidden).toBe(true);
  const opened = new Promise<CustomEvent>(resolve => window.addEventListener('open-icon-context-menu', event => resolve(event as CustomEvent), { once: true }));
  selectIcon();
  expect((await opened).detail).toMatchObject({ sectionId: 'section', iconInstanceId: 'icon' });
  expect(quantity()).toBe(20);
});

test('toolbar edits the same saved quantities and subtype, retaining special values', () => {
  toolbar();
  input('0'); expect(quantity()).toBe(0);
  input('-1'); expect(quantity()).toBe(-1);
  input('999'); expect(quantity()).toBe(999);
  input('1000'); expect(quantity()).toBe(999);
  input(''); expect(quantity()).toBe(999);
  input('2.5'); expect(quantity()).toBe(999);
  document.querySelector<HTMLButtonElement>('[data-property-quantity="0"]')!.click(); expect(quantity()).toBe(0);
  document.querySelector<HTMLButtonElement>('[data-property-quantity="-1"]')!.click(); expect(quantity()).toBe(-1);
  const subtype = document.getElementById('selected-icon-subtype') as HTMLSelectElement;
  subtype.value = '/crate.png'; subtype.dispatchEvent(new Event('change'));
  expect(store.sections[0].icons[0].subtype).toBe('/crate.png');
  const saved = JSON.parse(localStorage.getItem('template')!);
  expect(saved.sections[0].icons[0]).toMatchObject({ quantity: -1, subtype: '/crate.png' });
  expect(saved).not.toHaveProperty('selection');
});

test('deleting the selected icon clears its properties and changing view clears selection', () => {
  toolbar();
  store.removeIconFromSection('section', 'icon');
  expect(document.getElementById('selected-icon-quantity')).toBeNull();
  expect(document.getElementById('template-properties')!.textContent).toContain('Select an icon');
  store.setViewMode('stockpile');
  expect(document.getElementById('selected-icon-quantity')).toBeNull();
});

test('the existing options action selects toolbar properties without opening another editor', () => {
  const toggle = document.getElementById('template-property-mode') as HTMLInputElement;
  toggle.checked = true; toggle.dispatchEvent(new Event('change'));
  window.dispatchEvent(new CustomEvent('open-icon-context-menu', { detail: { sectionId: 'section', iconInstanceId: 'icon' } }));
  expect((document.getElementById('selected-icon-quantity') as HTMLInputElement).value).toBe('20');
});
