import { readFileSync } from 'node:fs';
import { mountExercise, shellPlan } from '../components/LearningExercise';
import { store } from '../store';
import type { FacilitiesCatalog } from '../services/facilitiesCatalog';

const catalog: FacilitiesCatalog = JSON.parse(readFileSync('public/facilitiesData.json', 'utf8'));

test('CM stock offsets upstream salvage without changing the shell order', () => {
  expect(shellPlan(catalog, 0)).toEqual({ make: 60, salvage: 600, hemats: 60 });
  expect(shellPlan(catalog, 30)).toEqual({ make: 30, salvage: 300, hemats: 60 });
  expect(shellPlan(catalog, 60)).toEqual({ make: 0, salvage: 0, hemats: 60 });
});

test('grouping MPF orders saves materials without writing to the workspace', () => {
  const previous = store.mpfData;
  try {
    store.mpfData = JSON.parse(readFileSync('public/mpfData.json', 'utf8'));
    const snapshot = JSON.stringify(localStorage);
    const host = document.createElement('section');
    host.dataset.exercise = 'mpf';
    mountExercise(host, true);
    expect(host.querySelector('output span:last-child b')!.textContent).toBe('96 Bmats · 8 HEmats');
    const select = host.querySelector('select')!;
    select.value = '9';
    select.dispatchEvent(new Event('change'));
    expect(host.querySelector('output span:last-child b')!.textContent).toBe('204 Bmats · 17 HEmats');
    expect(JSON.stringify(localStorage)).toBe(snapshot);
  } finally {
    store.mpfData = previous;
  }
});
