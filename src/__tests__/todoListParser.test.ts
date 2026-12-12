import { parseTodoList } from '../services/todoListParser';
import { renderTodoList } from '../services/todoListExporter';
import { MpfDataEntry, TodoList } from '../types';
import { readFileSync } from 'node:fs';

const mpf: MpfDataEntry[] = [
  {
    iconFilename: 'UI/ItemIcons/RifleCItemIcon.png',
    itemName: 'Argenti r.II Rifle',
    itemCategory: 'small_arms',
    faction: ['neutral', 'colonial'],
    cost: { bmat: 100 },
    numberProduced: 20,
    maxCrates: 9,
  },
  {
    iconFilename: 'UI/ItemIcons/MortarItemIcon.png',
    itemName: 'Cremari Mortar',
    itemCategory: 'heavy_arms',
    faction: ['neutral', 'colonial', 'warden'],
    cost: { bmat: 100, rmat: 25 },
    numberProduced: 5,
    maxCrates: 9,
  },
  {
    iconFilename: 'UI/ItemIcons/ATMortarItemIcon.png',
    itemName: 'Bonesaw MK.3',
    itemCategory: 'heavy_arms',
    faction: ['neutral', 'warden'],
    cost: { bmat: 100, rmat: 25 },
    numberProduced: 5,
    maxCrates: 9,
  },
  {
    iconFilename: 'UI/ItemIcons/ATMortarWTripodItemIcon.png',
    itemName: 'Mounted Bonesaw MK.3',
    itemCategory: 'heavy_arms',
    faction: ['neutral', 'warden'],
    cost: { bmat: 100, rmat: 5 },
    numberProduced: 5,
    maxCrates: 9,
  },
  {
    iconFilename: 'UI/ItemIcons/MaintenanceSuppliesIcon.png',
    itemName: 'Maintenance Supplies',
    itemCategory: 'supplies',
    faction: ['neutral', 'colonial', 'warden'],
    cost: { bmat: 250 },
    numberProduced: 100,
    maxCrates: 9,
  },
];

describe('parseTodoList', () => {
  it('parses title with date and sets autoDate', () => {
    const raw = '__**TODOLIST 02/03**__\n';
    const { result } = parseTodoList(raw, mpf);
    expect(result.title).toBe('TODOLIST');
    expect(result.autoDate).toBe(true);
  });

  it('parses title without date', () => {
    const { result } = parseTodoList('__**MA LISTE**__\n', mpf);
    expect(result.title).toBe('MA LISTE');
    expect(result.autoDate).toBe(false);
  });

  it('parses items with regional indicator + ・ separator', () => {
    const raw = '__**T**__\n\n__Small arms__\n🇦・Argenti r.II Rifle – 100 Bmats\n';
    const { result, warnings } = parseTodoList(raw, mpf);
    expect(warnings).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].itemName).toBe('Argenti r.II Rifle');
    expect(result.items[0].category).toBe('small_arms');
    expect(result.items[0].orderCount).toBe(1);
  });

  it('parses items with ASCII letter + - separator and (xN)', () => {
    const raw = '__**T**__\n\n__Supplies__\nH-Maintenance Supplies - 1375 Bmats (x5)\n';
    const { result } = parseTodoList(raw, mpf);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].itemName).toBe('Maintenance Supplies');
    expect(result.items[0].orderCount).toBe(5);
  });

  it('prefers longest matching item name (Mounted Bonesaw vs Bonesaw)', () => {
    const raw = '__**T**__\n\n__Heavy arms__\nA・Mounted Bonesaw MK.3 – 100 Bmats\nB・Bonesaw MK.3 – 100 Bmats\n';
    const { result } = parseTodoList(raw, mpf);
    expect(result.items.map(i => i.itemName)).toEqual([
      'Mounted Bonesaw MK.3',
      'Bonesaw MK.3',
    ]);
  });

  it('warns on unknown item and skips it', () => {
    const raw = '__**T**__\n\n__Small arms__\nA・Unknown Weapon 9000 – 50 Bmats\n';
    const { result, warnings } = parseTodoList(raw, mpf);
    expect(result.items).toHaveLength(0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/Unknown Weapon 9000/);
  });

  it('captures top text blocks before any category', () => {
    const raw = '__**T**__\n\nFirst note\nSecond line\n\n__Small arms__\n';
    const { result } = parseTodoList(raw, mpf);
    expect(result.textBlocks).toHaveLength(1);
    expect(result.textBlocks[0].anchor).toEqual({ kind: 'top' });
    expect(result.textBlocks[0].content).toBe('First note\nSecond line');
  });

  it('captures category-anchored text block including alarm emoji verbatim', () => {
    const raw =
      '__**T**__\n\n__Heavy ammunition__\n<a:bell:1308239734618984508> Heads up!\n--> link here\n\n__Small arms__\n';
    const { result } = parseTodoList(raw, mpf);
    expect(result.textBlocks).toHaveLength(1);
    expect(result.textBlocks[0].anchor).toEqual({
      kind: 'category',
      category: 'heavy_ammunition',
    });
    expect(result.textBlocks[0].content).toContain('<a:bell:1308239734618984508>');
    expect(result.textBlocks[0].content).toContain('--> link here');
  });

  it('round-trips Forge shortcodes and complete emoji tokens without losing names, IDs or animation', () => {
    const note = ':alarm: :large_orange_diamond: :green_circle: :red_square: :todolist: :rx: :x: :ALARM:\n<a:alarm:1528448700534231262> <:rx:1561000493486972998> <a:alarm:1308239734618984508> <:unknown:123>';
    const { result, warnings } = parseTodoList(`__**T**__\n\n${note}\n`, mpf);
    expect(warnings).toEqual([]);
    expect(result.textBlocks[0].content).toBe(note);
    const exported = renderTodoList({ ...result, faction: 'all' });
    expect(exported).toContain(note);
    expect(parseTodoList(exported, mpf).result.textBlocks[0].content).toBe(note);
  });

  it('round-trips renderTodoList → parseTodoList preserving items and orderCount', () => {
    const tl: TodoList = {
      title: 'RT',
      autoDate: false,
      faction: 'all',
      items: [
        {
          id: 'x',
          iconFilename: 'UI/ItemIcons/RifleCItemIcon.png',
          itemName: 'Argenti r.II Rifle',
          category: 'small_arms',
          faction: ['neutral', 'colonial'],
          cost: { bmat: 100 },
          maxCrates: 9,
          numberProduced: 20,
          orderCount: 3,
        },
        {
          id: 'y',
          iconFilename: 'UI/ItemIcons/MortarItemIcon.png',
          itemName: 'Cremari Mortar',
          category: 'heavy_arms',
          faction: ['neutral', 'colonial', 'warden'],
          cost: { bmat: 100, rmat: 25 },
          maxCrates: 9,
          numberProduced: 5,
          orderCount: 1,
        },
      ],
      textBlocks: [],
    };

    const exported = renderTodoList(tl);
    const { result, warnings } = parseTodoList(exported, mpf);

    expect(warnings).toEqual([]);
    expect(result.title).toBe('RT');
    expect(result.items.map(i => ({ name: i.itemName, qty: i.orderCount }))).toEqual([
      { name: 'Argenti r.II Rifle', qty: 3 },
      { name: 'Cremari Mortar', qty: 1 },
    ]);
  });

  it('parses categories with different markdown formats (__text__, **text**, __**text**__, **__text__**)', () => {
    const formats = [
      '__**T**__\n\n__Small arms__\n🇦・Argenti r.II Rifle – 100 Bmats\n',
      '__**T**__\n\n**Small arms**\n🇦・Argenti r.II Rifle – 100 Bmats\n',
      '__**T**__\n\n__**Small arms**__\n🇦・Argenti r.II Rifle – 100 Bmats\n',
      '__**T**__\n\n**__Small arms__**\n🇦・Argenti r.II Rifle – 100 Bmats\n',
    ];

    formats.forEach((raw, idx) => {
      const { result, warnings } = parseTodoList(raw, mpf);
      expect(warnings).toEqual([], `Format ${idx} should parse without warnings`);
      expect(result.items).toHaveLength(1, `Format ${idx} should find the item`);
      expect(result.items[0].itemName).toBe('Argenti r.II Rifle', `Format ${idx} should parse item name`);
      expect(result.items[0].category).toBe('small_arms', `Format ${idx} should recognize category`);
    });
  });
});

describe('Discord embed todolist import', () => {
  const flag = (letter: string) => `[${String.fromCodePoint(0x1f1e6 + letter.charCodeAt(0) - 65)}](https://canary.discord.com/assets/example.svg)・`;
  const fixture = readFileSync('src/__tests__/fixtures/discord-embed-todolist.txt', 'utf8');
  const catalogue: MpfDataEntry[] = JSON.parse(readFileSync('public/mpfData.json', 'utf8'));

  it.each([
    ['flattened', fixture],
    ['single spaces', fixture.replace(/\s+/g, ' ')],
    ['line breaks', fixture.replace(/ (?=\[🇦|\[🇧|\[🇨)/gu, '\n')],
    ['plain title', fixture.replace('**TODOLIST 12/12**', 'TODOLIST 12/12')],
    ['bare emoji', fixture.replace(/\[([\u{1F1E6}-\u{1F1FF}])\]\([^)]+\)/gu, '$1')],
  ])('imports the complete user example (%s), including crossed-out tasks as active orders', (_label, raw) => {
    const { result, warnings } = parseTodoList(raw, catalogue);
    expect(warnings).toEqual([]);
    expect(result.title).toBe('TODOLIST');
    expect(result.autoDate).toBe(true);
    expect(result.items).toHaveLength(21);
    expect(result.items.map(item => item.orderCount)).toEqual([6, 3, 2, 4, 1, 1, 3, 1, 1, 1, 2, 5, 2, 3, 2, 1, 4, 11, 1, 1, 1]);
    expect(result.items.reduce((sum, item) => sum + item.orderCount, 0)).toBe(56);
    expect(result.textBlocks).toEqual([]);
    for (const name of ['Clancy Cinder M3', 'Maintenance Supplies', "Physician's Jacket", 'Caoivish Parka']) {
      expect(result.items.some(item => item.itemName === name)).toBe(true);
    }
  });

  it('keeps top notes, category notes and text after/between tasks without treating asset names or multipliers as orders', () => {
    const top = ':alarm: Prévoir des camions [plan](https://example.test/Heavy-arms)';
    const before = 'Argenti r.II Rifle à vérifier (x7), ~~ancienne consigne~~';
    const between = '<a:alarm:1308239734618984508> Apporter 20 Basic Materials (x3)';
    const after = '[Documentation](https://example.test/help) :green_circle: Ne pas lancer avant demain';
    const raw = `**TODOLIST 12/12** ${top}  Small arms ${before} ${flag('A')}Argenti r.II Rifle – 100 Bmats (x2) ${between} ${flag('B')}Argenti r.II Rifle – 100 Bmats  Heavy arms ${flag('C')}Cremari Mortar – 100 Bmats – 25 Rmats ${after}`;
    const { result, warnings } = parseTodoList(raw, mpf);
    expect(warnings).toEqual([]);
    expect(result.items.map(item => [item.itemName, item.orderCount])).toEqual([
      ['Argenti r.II Rifle', 2], ['Argenti r.II Rifle', 1], ['Cremari Mortar', 1],
    ]);
    expect(result.textBlocks.map(block => [block.content, block.anchor])).toEqual([
      [top, { kind: 'top' }],
      [before, { kind: 'category', category: 'small_arms' }],
      [between, { kind: 'category', category: 'small_arms' }],
      [after, { kind: 'category', category: 'heavy_arms' }],
    ]);
    const again = parseTodoList(renderTodoList({ ...result, faction: 'all' }), mpf);
    expect(again.warnings).toEqual([]);
    expect(again.result.items.map(item => [item.itemName, item.orderCount])).toEqual(result.items.map(item => [item.itemName, item.orderCount]));
    expect(again.result.textBlocks.map(block => [block.content, block.anchor])).toEqual(result.textBlocks.map(block => [block.content, block.anchor]));
  });

  it('preserves Markdown links and fenced code in notes even when they contain category names and task markers', () => {
    const note = `[Heavy arms](https://example.test/Medical)\n\n\`\`\`\nHeavy arms\n${flag('B')}Cremari Mortar – 100 Bmats\n\`\`\``;
    const { result, warnings } = parseTodoList(`**TODOLIST**\nSmall arms\n${note}\n${flag('A')}Argenti r.II Rifle – 100 Bmats`, mpf);
    expect(warnings).toEqual([]);
    expect(result.items.map(item => item.itemName)).toEqual(['Argenti r.II Rifle']);
    expect(result.textBlocks.map(block => block.content).join('\n\n')).toBe(note);
  });

  it('keeps unknown tasks as text with a warning and continues importing the following known item', () => {
    const unknown = `${flag('A')}Future rifle – 123 Bmats (x4)`;
    const { result, warnings } = parseTodoList(`**TODOLIST** Small arms ${unknown} ${flag('B')}Argenti r.II Rifle – 100 Bmats (x2)`, mpf);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].orderCount).toBe(2);
    expect(result.textBlocks[0].content).toBe(unknown);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('kept as text');
  });

  it('keeps category names used at the start of sentences in a note', () => {
    const note = 'Medical matériel à prendre\nSupplies à prévoir\nSmall arms à déposer demain';
    const { result, warnings } = parseTodoList(`**TODOLIST**\nSmall arms\n${flag('A')}Argenti r.II Rifle – 100 Bmats\n${note}`, mpf);
    expect(warnings).toEqual([]);
    expect(result.items).toHaveLength(1);
    expect(result.textBlocks.map(block => block.content)).toEqual([note]);
    expect(result.textBlocks[0].anchor).toEqual({ kind: 'category', category: 'small_arms' });
  });

  it('supports regional_indicator shortcodes and a middle dot without requiring emoji asset URLs', () => {
    const { result, warnings } = parseTodoList('**TODOLIST** Small arms :regional_indicator_a: · Argenti r.II Rifle – 100 Bmats (x3)', mpf);
    expect(warnings).toEqual([]);
    expect(result.items[0].orderCount).toBe(3);
  });

  it('keeps order multipliers inside or outside task strikethrough, while preserving crossed-out notes', () => {
    const { result, warnings } = parseTodoList(`**TODOLIST** Small arms ~~garder cette note~~ ${flag('A')}~~Argenti r.II Rifle – 100 Bmats (x3)~~ ${flag('B')}~~Argenti r.II Rifle – 100 Bmats~~ (x2)`, mpf);
    expect(warnings).toEqual([]);
    expect(result.items.map(item => item.orderCount)).toEqual([3, 2]);
    expect(result.textBlocks[0].content).toBe('~~garder cette note~~');
  });

  it('keeps partial MPF metadata and leaves invalid quantities rejected by the existing parser', () => {
    const { result, warnings } = parseTodoList(`**TODOLIST** Small arms ${flag('A')}Argenti r.II Rifle [MPF: 3 crates/order] – 100 Bmats (x4) ${flag('B')}Argenti r.II Rifle [MPF: 2 crates/order] – 100 Bmats`, mpf);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ productionSource: 'mpf', cratesPerOrder: 3, orderCount: 4 });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('Invalid MPF crate count');
  });

  it('does not reinterpret notes without a preceding category or a task marker', () => {
    const raw = `__**T**__\n\nSmall arms\nArgenti r.II Rifle (x3)\n[🇦](https://example.test/icon.svg) lien sans dot\n`;
    const { result } = parseTodoList(raw, mpf);
    expect(result.items).toEqual([]);
    expect(result.textBlocks.map(block => block.content).join('\n')).toContain('Small arms\nArgenti r.II Rifle (x3)');
  });

  it('retains the historical parsing of formatted sections pasted without a title', () => {
    const raw = '__Small arms__\nArgenti r.II Rifle – 100 Bmats (x2)\n🇦・Argenti r.II Rifle – 100 Bmats\n';
    const { result, warnings } = parseTodoList(raw, mpf);
    expect(warnings).toEqual([]);
    expect(result.items.map(item => item.orderCount)).toEqual([2, 1]);
    expect(result.textBlocks).toEqual([]);
  });
});
