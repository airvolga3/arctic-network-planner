import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {validateWorkspace} from '../editor-model.js';
import {projectRange, isDomesticRoute, fleet} from '../flight-range.js';

const readData = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const {points, sources} = readData('network');
const {routes} = validateWorkspace(readData('project-routes'), points);
const routeById = id => routes.find(route => route.id === id);

test('the cutoff applies before rounding and checks the longest leg', () => {
  const limits = Object.values(fleet).map(aircraft => aircraft.limit);
  assert.deepEqual(limits, [1500, 2000, 3000]);
  const pointsOnEquator = {A: {pos: [0, 0]}, B: {pos: [13.491, 0]}, C: {pos: [20, 0]}};
  const route = {kind: 'wpDev', segments: [['A', 'B'], ['B', 'C']]};
  const result = projectRange(route, pointsOnEquator);
  assert.equal(Math.round(result.longestKm), 1500);
  assert.ok(result.longestKm > fleet.il114.limit);
  assert.deepEqual(result.eligible, ['crj', 'ssj100']);
  assert.equal(projectRange({...route, kind: 'wpGround'}, pointsOnEquator), null);
});

test('the published West project keeps Russian routes from each hub', () => {
  const expanded = routes.filter(route => route.id.startsWith('wp-growth-'));
  for (const hub of ['Талаги', 'Мурманск', 'Петрозаводск', 'Нарьян-Мар']) {
    assert.ok(expanded.some(route => route.base === hub));
  }
  assert.ok(routes.every(route => isDomesticRoute(route, points)));
  for (const route of expanded) {
    assert.ok(route.refs.length && route.refs.every(ref => Object.hasOwn(sources, ref)));
  }
  const viaMakhachkala = projectRange(routeById('wp-growth-nnm-mcx-aer'), points);
  assert.deepEqual(viaMakhachkala.eligible, ['ssj100']);
  assert.ok(viaMakhachkala.legs.reduce((total, leg) => total + leg.km, 0) > fleet.ssj100.limit);
});

test('the domestic filter excludes foreign points anywhere in a route', () => {
  const names = ['Талаги', 'Казань', 'Минск', 'Казань', 'Талаги'];
  assert.equal(isDomesticRoute({names}, points), false);
  assert.equal(isDomesticRoute({names:['Талаги','Казань','Уфа']}, points), true);
  assert.equal(isDomesticRoute({names:['Талаги', 'Чужой аэропорт']}, {...points, 'Чужой аэропорт':{foreign:true}}), false);
});
