// Generadores de ficheros inventados para las pruebas unitarias y el recorrido en navegador.
'use strict';

const SQUARE = [[-3.000001, 40.000001], [-2.999001, 40.000001], [-2.999001, 40.001001], [-3.000001, 40.001001], [-3.000001, 40.000001]];
const PROPS = { ProducerCountry: 'CO' };

const feature = (geometry = { type: 'Polygon', coordinates: [SQUARE] }, properties = PROPS) => ({ type: 'Feature', properties, geometry });
const collection = (...features) => JSON.stringify({ type: 'FeatureCollection', features });
// Geometría escrita como texto, para conservar los decimales exactos.
const raw = (type, coordinates, properties = '{"ProducerCountry":"CO"}') =>
  `{"type":"Feature","properties":${properties},"geometry":{"type":"${type}","coordinates":${coordinates}}}`;

const degrees = (micro) => (micro / 1e6).toFixed(6);
const ringText = (points) => `[[${[...points, points[0]].map(([x, y]) => `[${degrees(x)},${degrees(y)}]`).join(',')}]]`;

// Polígono estrellado simple (sin cruces) de «n» vértices, en millonésimas de grado.
const star = (n) => Array.from({ length: n }, (_, i) => {
  const angle = (2 * Math.PI * i) / n;
  const r = i % 2 ? 900000 : 1000000;
  return [Math.round(r * Math.cos(angle)), Math.round(r * Math.sin(angle))];
});

// Peine simple con «teeth» dientes horizontales: muchos lados que comparten longitud.
function comb(teeth) {
  const points = [[0, 0]];
  for (let k = 0; k < teeth; k++) points.push([100000, 200 * k], [100000, 200 * k + 100], [1000, 200 * k + 100], [1000, 200 * k + 200]);
  points.push([0, 200 * teeth]);
  return points;
}

const manyPoints = (n) => collection(...Array.from({ length: n }, (_, i) =>
  feature({ type: 'Point', coordinates: [-3 - i / 100000 - 0.0000001, 40.0000001] }, { ProducerCountry: 'ES', Area: 1 })));

const kml = (body) => `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${body}</Document></kml>`;
const COORDS = SQUARE.map((p) => `${p[0]},${p[1]}`).join(' ');
const kmlPolygon = (coords = COORDS) => `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
const kmlPoint = (coords = '-3.000001,40.000001') => `<Point><coordinates>${coords}</coordinates></Point>`;
const data = (entries) => `<ExtendedData>${Object.entries(entries).map(([k, v]) => `<Data name="${k}"><value>${v}</value></Data>`).join('')}</ExtendedData>`;
const placemark = (geometry, extra = data(PROPS)) => `<Placemark>${extra}${geometry}</Placemark>`;

module.exports = { SQUARE, PROPS, feature, collection, raw, degrees, ringText, star, comb, manyPoints, kml, COORDS, kmlPolygon, kmlPoint, data, placemark };
