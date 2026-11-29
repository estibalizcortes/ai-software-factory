// Ejemplo con datos inventados: tres proveedores, un fichero de cada tipo, con errores a propósito.
(function (root) {
  'use strict';

  function sampleFiles() {
    const feature = (properties, type, coordinates) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
    const producer = { ProducerName: 'Cooperativa Ficticia Ejemplo', ProducerCountry: 'CO' };
    const geojson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        feature({ ...producer, ProductionPlace: 'Lote inventado 1' }, 'Polygon',
          [[[-75.500001, 5.100001], [-75.498001, 5.100002], [-75.498003, 5.102004], [-75.500005, 5.102006], [-75.500001, 5.100001]]]),
        feature({ ...producer, ProductionPlace: 'Lote inventado 2', Area: 2.5 }, 'Point', [-75.4912345678, 5.1109876543]),
        feature({ ...producer, ProductionPlace: 'Lote inventado 3 (lados cruzados)' }, 'Polygon',
          [[[-75.480001, 5.120001], [-75.478001, 5.122001], [-75.478002, 5.120002], [-75.480002, 5.122002], [-75.480001, 5.120001]]]),
        feature({ ...producer, productionplace: 'Lote inventado 4' }, 'Point', [-75.470001, 5.130001]),
      ],
    });
    const csv = [
      'id;latitud;longitud;ProducerName;ProducerCountry;ProductionPlace;Area;notas',
      'P-001;6,200001;-1,600001;Finca Imaginaria;GH;Campo A;;revisado',
      'P-001;6,200002;-1,598001;Finca Imaginaria;GH;Campo A;;',
      'P-001;6,202003;-1,598002;Finca Imaginaria;GH;Campo A;;',
      'P-002;6,210001;-1,590001;Finca Imaginaria;GH;Campo B;1,75;',
      'P-003;6,220001;-1,580001;Finca Imaginaria;;Campo C;6,5;',
    ].join('\r\n');
    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
  <Placemark><name>Parcela imaginaria norte</name>
    <ExtendedData><Data name="ProducerName"><value>Productor Inventado</value></Data><Data name="ProducerCountry"><value>PE</value></Data></ExtendedData>
    <Polygon><outerBoundaryIs><LinearRing><coordinates>
      -76.300001,-6.400001,0 -76.298001,-6.400002,0 -76.298002,-6.398003,0 -76.300004,-6.398004,0 -76.300001,-6.400001,0
    </coordinates></LinearRing></outerBoundaryIs></Polygon>
  </Placemark>
  <Placemark><name>Nota sin geometría</name></Placemark>
</Document></kml>`;
    return [
      ['proveedor-ficticio-1.geojson', geojson],
      ['proveedor-ficticio-2.csv', csv],
      ['proveedor-ficticio-3.kml', kml],
    ].map(([name, text]) => ({ name, bytes: new TextEncoder().encode(text) }));
  }

  const api = { sampleFiles };
  root.Parcela = Object.assign(root.Parcela || {}, api);
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
