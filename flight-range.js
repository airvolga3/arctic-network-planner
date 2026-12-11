export const fleet = Object.freeze({
  il114: Object.freeze({name: 'Ил‑114', limit: 1500}),
  crj: Object.freeze({name: 'CRJ', limit: 2000}),
  ssj100: Object.freeze({name: 'SSJ100', limit: 3000}),
});

const toRadians = degrees => degrees * Math.PI / 180;

export function greatCircleKm([firstLon, firstLat], [secondLon, secondLat]) {
  const phi1 = toRadians(firstLat);
  const phi2 = toRadians(secondLat);
  const h = Math.sin((phi2 - phi1) / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(toRadians(secondLon - firstLon) / 2) ** 2;
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

export function projectGeography(route, points) {
  return route.names.some(name => points[name]?.foreign) ? 'international' : 'domestic';
}

export function projectRange(route, points) {
  if (route.kind === 'wpGround' || !route.segments.length) return null;
  const legs = route.segments.map(([from, to]) => ({
    from, to, km: greatCircleKm(points[from].pos, points[to].pos),
  }));
  const longestKm = legs.reduce((max, leg) => Math.max(max, leg.km), 0);
  return {
    legs,
    longestKm,
    // Apply planning limits before rounding the value for display.
    eligible: Object.keys(fleet).filter(type => longestKm <= fleet[type].limit),
  };
}
