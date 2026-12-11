import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makePoint, makeRoute, validateWorkspace} from '../editor-model.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const network = read('../data/network.json');
const published = validateWorkspace(read('../data/project-routes.json'), network.points);

test('published project contains the documented civil Novaya Zemlya charter', () => {
  const route = published.routes.find(item => item.id === 'wp-novaya-zemlya');
  assert.equal(route.kind, 'wpContract');
  assert.deepEqual(route.segments, [['Талаги', 'Новая Земля · Амдерма-2']]);
  assert.ok(network.routes.some(item => item.id === 'nz-arkhangelsk-2026' && item.kind === 'charter'));
  assert.ok(network.routes.some(item => item.names.includes('Амдерма')));
  assert.ok(route.refs.every(key => Object.hasOwn(network.sources, key)));
});

test('round trip preserves custom cities, routes and an empty working network', () => {
  const withPoint = makePoint({name:'Новый пункт',latitude:'66,2',longitude:'40.5',code:'ZZ1'},published,network.points);
  const added = makeRoute({from:'Талаги',to:'Новый пункт',kind:'wpDev',when:'Сценарий'},withPoint);
  const withRoute = validateWorkspace({...withPoint,routes:[...withPoint.routes,added]},network.points);
  assert.deepEqual(validateWorkspace(JSON.parse(JSON.stringify(withRoute)),network.points),withRoute);
  assert.deepEqual(validateWorkspace({...withRoute,routes:[]},network.points).routes,[]);
  assert.throws(() => makeRoute({from:'Новый пункт',to:'Талаги',kind:'wpDev'},withRoute), /уже есть/);
});

test('import does not change published facts or introduce missing endpoints', () => {
  const valid = makeRoute({from:'Талаги',to:'Тестовая точка',kind:'wpDev'},published);
  assert.throws(() => validateWorkspace({...published,routes:[...published.routes,valid]},network.points), /отсутствует на карте/);
  assert.ok(published.routes.length > 0);
});
