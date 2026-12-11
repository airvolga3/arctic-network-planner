const ROUTE_KINDS = new Set(['wpBase', 'wpDev', 'wpPartner', 'wpContract', 'wpGround']);
const MAX_ROUTES = 500;
const MAX_POINTS = 300;
const MAX_STOPS = 60;

function isRecord(value) {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function safeKey(key) {
  return key !== 'prototype' && !Object.hasOwn(Object.prototype, key);
}

function text(value, limit, label) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) {
    throw new Error(`Проверьте поле «${label}».`);
  }
  return value.trim();
}

function pointName(value) {
  const name = text(value, 120, 'Название пункта');
  if (!name || !safeKey(name) || /[<>\r\n\t]/u.test(name)) {
    throw new Error('Введено недопустимое название пункта.');
  }
  return name;
}

function pointKey(name) {
  return name.normalize('NFKC').toLocaleLowerCase('ru-RU');
}

function coordinate(value, limit, label) {
  const input = typeof value === 'string' ? value.trim().replace(',', '.') : value;
  const valid = typeof input === 'number' ||
    (typeof input === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(input));
  const result = valid ? Number(input) : NaN;
  if (!Number.isFinite(result) || Math.abs(result) > limit) {
    throw new Error(`Проверьте координаты. ${label} должна быть в пределах ±${limit}°.`);
  }
  return result === 0 ? 0 : result;
}

function sanitizePoint(value) {
  if (!isRecord(value) || !Array.isArray(value.pos) || value.pos.length !== 2) {
    throw new Error('У нового пункта должны быть две координаты.');
  }
  const code = text(value.code, 8, 'Код аэропорта').toUpperCase();
  if (code && !/^[A-ZА-ЯЁ0-9]{2,8}$/u.test(code)) {
    throw new Error('Код аэропорта должен состоять из букв или цифр.');
  }
  return {
    pos: [
      coordinate(value.pos[0], 180, 'Долгота'),
      coordinate(value.pos[1], 90, 'Широта'),
    ],
    code: code || null,
    town: true,
    ...(value.foreign===true ? {foreign:true} : {}),
    role: text(value.role, 200, 'Описание пункта') || 'Пункт добавлен в рабочий сценарий.',
  };
}

function sanitizeRefs(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 35 ||
      value.some(id => typeof id !== 'string' || !safeKey(id) || !/^[a-z][a-z0-9_-]{0,79}$/iu.test(id))) {
    throw new Error('Некорректный список ссылок на источники.');
  }
  return [...new Set(value)];
}

function sanitizeRoute(value, knownPoints) {
  if (!isRecord(value) || !ROUTE_KINDS.has(value.kind)) throw new Error('Укажите тип маршрута.');
  const id = typeof value.id === 'string' ? value.id : '';
  if (!/^wp-[a-z0-9_-]{1,90}$/iu.test(id)) throw new Error('Недопустимый идентификатор маршрута.');
  if (!Array.isArray(value.names) || value.names.length < 2 || value.names.length > MAX_STOPS) {
    throw new Error('Укажите не менее двух пунктов маршрута.');
  }
  const names = value.names.map(pointName);
  const stops = new Set(names);
  if (stops.size < 2) throw new Error('Выберите два разных пункта.');
  for (const name of stops) {
    if (knownPoints && !knownPoints.has(name)) throw new Error(`Пункт «${name}» отсутствует на карте.`);
  }
  const edges = value.segments === undefined ? names.slice(0, -1).map((from, index) => [from, names[index + 1]]) : value.segments;
  if (!Array.isArray(edges) || !edges.length || edges.length >= MAX_STOPS * 2) {
    throw new Error('В маршруте не указаны участки перелёта.');
  }
  const segments = edges.map(edge => {
    if (!Array.isArray(edge) || edge.length !== 2) throw new Error('Некорректный участок маршрута.');
    const [from, to] = edge.map(pointName);
    if (from === to || !stops.has(from) || !stops.has(to)) {
      throw new Error('Участок должен соединять два разных пункта маршрута.');
    }
    return [from, to];
  });
  return {
    id,
    area: 'westProject',
    base: names[0],
    kind: value.kind,
    phase: 'seasonal',
    flight: text(value.flight, 100, 'Рейс'),
    equip: text(value.equip, 100, 'Тип воздушного судна'),
    carrier: text(value.carrier, 150, 'Перевозчик'),
    time: text(value.time, 80, 'Время'),
    dashed: typeof value.dashed === 'boolean' ? value.dashed : value.kind !== 'wpBase',
    names,
    segments,
    when: text(value.when, 300, 'Период'),
    detail: text(value.detail, 2000, 'Комментарий'),
    refs: sanitizeRefs(value.refs),
  };
}

export function validateWorkspace(value, referencePoints = {}) {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.routes) || !isRecord(value.customPoints)) {
    throw new Error('Файл должен содержать сценарий маршрутной сети версии 1.');
  }
  const entries = Object.entries(value.customPoints);
  if (entries.length > MAX_POINTS || value.routes.length > MAX_ROUTES) {
    throw new Error(`В сценарии допускается до ${MAX_POINTS} новых пунктов и ${MAX_ROUTES} маршрутов.`);
  }
  const referenceNames = Object.keys(referencePoints);
  const occupiedKeys = new Set(referenceNames.map(pointKey));
  const customPoints = {};
  for (const [label, point] of entries) {
    const name = pointName(label);
    const key = pointKey(name);
    if (occupiedKeys.has(key)) throw new Error(`Пункт «${name}» уже существует.`);
    customPoints[name] = sanitizePoint(point);
    occupiedKeys.add(key);
  }
  const knownPoints = new Set([...referenceNames, ...Object.keys(customPoints)]);
  const usedIds = new Set();
  const routes = value.routes.map(raw => {
    const route = sanitizeRoute(raw, knownPoints);
    if (usedIds.has(route.id)) throw new Error(`Маршрут «${route.id}» повторяется.`);
    usedIds.add(route.id);
    return route;
  });
  return {version: 1, routes, customPoints};
}

export function makeRoute({from, to, kind, carrier, when, detail}, workspace) {
  const names = [pointName(from), pointName(to)];
  if (names[0] === names[1]) throw new Error('Выберите два разных пункта.');
  if (workspace.routes.length >= MAX_ROUTES) throw new Error(`В сценарии уже ${MAX_ROUTES} маршрутов.`);
  if (workspace.routes.some(route => route.kind === kind && route.names.length === 2 &&
      route.names.includes(names[0]) && route.names.includes(names[1]))) {
    throw new Error('Маршрут этого типа между выбранными пунктами уже есть.');
  }
  let id;
  do {
    const key = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    id = `wp-${key}`;
  } while (workspace.routes.some(route => route.id === id));
  return sanitizeRoute({id, names, kind, carrier, when, detail});
}

export function makePoint({name, latitude, longitude, code, foreign}, workspace, referencePoints = {}) {
  const label = pointName(name);
  if ([...Object.keys(referencePoints), ...Object.keys(workspace.customPoints)].some(key => pointKey(key) === pointKey(label))) {
    throw new Error(`Пункт «${label}» уже существует.`);
  }
  const point = sanitizePoint({pos: [longitude, latitude], code, foreign:foreign==='yes' || foreign===true});
  return validateWorkspace({
    ...workspace,
    customPoints: {...workspace.customPoints, [label]: point},
  }, referencePoints);
}
