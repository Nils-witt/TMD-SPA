// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { capabilitiesUrl, mapLibreTiles, padZoom, parseCapabilities } from './wmts';

const base = 'https://maps.example.org/wmts?REQUEST=GetCapabilities';
const scale0 = 559082264.0287178;
const corner = '-20037508.3427892 20037508.3427892';

type MatrixOptions = {
  crs?: string;
  name?: (z: number) => string;
  zooms?: number[];
  size?: number;
  topLeft?: string;
  scale?: number;
};

const matrixSet = (
  id: string,
  {
    crs = 'urn:ogc:def:crs:EPSG::3857',
    name = String,
    zooms = [0, 1, 2, 3],
    size = 256,
    topLeft = corner,
    scale = scale0,
  }: MatrixOptions = {},
) => `<TileMatrixSet><ows:Identifier>${id}</ows:Identifier><ows:SupportedCRS>${crs}</ows:SupportedCRS>
  ${zooms
    .map(
      (z) => `<TileMatrix><ows:Identifier>${name(z)}</ows:Identifier>
      <ScaleDenominator>${((scale / 2 ** z) * 256) / size}</ScaleDenominator><TopLeftCorner>${topLeft}</TopLeftCorner>
      <TileWidth>${size}</TileWidth><TileHeight>${size}</TileHeight></TileMatrix>`,
    )
    .join('')}</TileMatrixSet>`;

const rest = (template: string, format = 'image/png') =>
  `<ResourceURL format="${format}" resourceType="tile" template="${template}"/>`;

const layer = ({
  body = rest('https://t.example.org/{Style}/{TileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.png'),
  format = 'image/png',
  link = '<TileMatrixSet>web</TileMatrixSet>',
} = {}) => `<Layer><ows:Title>Roads</ows:Title><ows:Abstract>All roads</ows:Abstract>
  <ows:WGS84BoundingBox><ows:LowerCorner>5.5 47</ows:LowerCorner><ows:UpperCorner>15.5 90</ows:UpperCorner></ows:WGS84BoundingBox>
  <ows:Identifier>ws:roads</ows:Identifier>
  <Style><ows:Identifier>other</ows:Identifier></Style>
  <Style isDefault="true"><ows:Identifier>main style</ows:Identifier></Style>
  <Format>${format}</Format><TileMatrixSetLink>${link}</TileMatrixSetLink>${body}</Layer>`;

const getTile = (href: string, encoding = 'KVP') => `<ows:OperationsMetadata>
  <ows:Operation name="GetTile"><ows:DCP><ows:HTTP><ows:Get xlink:href="${href}">
  <ows:Constraint name="GetEncoding"><ows:AllowedValues><ows:Value>${encoding}</ows:Value></ows:AllowedValues></ows:Constraint>
  </ows:Get></ows:HTTP></ows:DCP></ows:Operation></ows:OperationsMetadata>`;

const capabilities = (contents: string, operations = '') => `<?xml version="1.0"?>
<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1"
  xmlns:xlink="http://www.w3.org/1999/xlink" version="1.0.0">
  <ows:ServiceProvider><ows:ProviderName>Example Survey</ows:ProviderName></ows:ServiceProvider>
  ${operations}<Contents>${contents}</Contents></Capabilities>`;

const only = (contents: string, operations = '') =>
  parseCapabilities(capabilities(contents, operations), base).layers[0]!;

describe('capabilitiesUrl', () => {
  it('asks a bare address for its capabilities, keeping other parameters', () => {
    expect(capabilitiesUrl(' https://a.example/wmts ')).toBe(
      'https://a.example/wmts?SERVICE=WMTS&REQUEST=GetCapabilities&VERSION=1.0.0',
    );
    expect(capabilitiesUrl('https://a.example/wmts?key=1&request=GetTile&layer=x')).toBe(
      'https://a.example/wmts?key=1&SERVICE=WMTS&REQUEST=GetCapabilities&VERSION=1.0.0',
    );
  });

  it('leaves the address of a document as it is', () => {
    for (const url of [
      'https://a.example/1.0.0/WMTSCapabilities.xml',
      'https://a.example/wmts?service=wmts&request=getcapabilities',
    ]) {
      expect(capabilitiesUrl(url)).toBe(url);
    }
  });

  it('refuses what the browser may not load', () => {
    expect(() => capabilitiesUrl('a.example/wmts')).toThrow('full URL');
    expect(() => capabilitiesUrl('http://a.example/wmts')).toThrow('https://');
    expect(() => capabilitiesUrl('https://u:p@a.example/wmts')).toThrow('password');
  });
});

describe('parseCapabilities', () => {
  it('reads a REST layer', () => {
    const c = parseCapabilities(capabilities(layer() + matrixSet('web')), base);
    expect(c.provider).toBe('Example Survey');
    expect(c.layers).toEqual([
      {
        identifier: 'ws:roads',
        title: 'Roads',
        description: 'All roads',
        problem: null,
        source: {
          tile_url: 'https://t.example.org/main%20style/web/{z}/{y}/{x}.png',
          tile_size: 256,
          min_zoom: 0,
          max_zoom: 3,
          bounds: { west: 5.5, south: 47, east: 15.5, north: 85.051129 },
        },
      },
    ]);
  });

  it('builds GetTile requests, with prefixed zoom levels and the own host over https', () => {
    const l = only(
      layer({
        body: '<Dimension><ows:Identifier>time</ows:Identifier><Default>2026</Default></Dimension>',
      }) + matrixSet('web', { name: (z) => `EPSG:3857:${z}` }),
      getTile('http://maps.example.org/wmts?map=a&amp;service=x'),
    );
    expect(l.source?.tile_url).toBe(
      'https://maps.example.org/wmts?map=a&SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
        '&LAYER=ws:roads&STYLE=main%20style&FORMAT=image%2Fpng&TILEMATRIXSET=web' +
        '&TILEMATRIX=EPSG:3857:{z}&TILEROW={y}&TILECOL={x}&time=2026',
    );
  });

  it('takes the zoom levels from the scales and the limits of the layer', () => {
    const limits = [2, 3]
      .map((z) => `<TileMatrixLimits><TileMatrix>${z}</TileMatrix></TileMatrixLimits>`)
      .join('');
    const link = `<TileMatrixSet>web</TileMatrixSet><TileMatrixSetLimits>${limits}</TileMatrixSetLimits>`;
    expect(only(layer({ link }) + matrixSet('web')).source).toMatchObject({
      min_zoom: 2,
      max_zoom: 3,
    });
    expect(only(layer() + matrixSet('web', { size: 512, zooms: [1, 2] })).source).toMatchObject({
      tile_size: 512,
      min_zoom: 1,
      max_zoom: 2,
    });
  });

  it('follows zoom levels named in two digits', () => {
    const l = only(
      layer() +
        matrixSet('web', { name: (z) => `L${String(z).padStart(2, '0')}`, zooms: [8, 9, 10] }),
    );
    const url = l.source!.tile_url;
    expect(url).toBe('https://t.example.org/main%20style/web/L{zz}/{y}/{x}.png');
    const request = (z: number) => padZoom(mapLibreTiles(url).replace('{z}', String(z)));
    expect(request(9)).toBe('https://t.example.org/main%20style/web/L09/{y}/{x}.png');
    expect(request(10)).toBe('https://t.example.org/main%20style/web/L10/{y}/{x}.png');
  });

  it('picks the grid that fits, and PNG before JPEG', () => {
    const l = only(
      layer({
        link: '<TileMatrixSet>utm</TileMatrixSet></TileMatrixSetLink><TileMatrixSetLink><TileMatrixSet>web</TileMatrixSet>',
        body:
          rest('https://t.example.org/{TileMatrix}/{TileRow}/{TileCol}.jpg', 'image/jpeg') +
          rest('https://t.example.org/{TileMatrix}/{TileRow}/{TileCol}.png'),
      }) +
        matrixSet('utm', { crs: 'urn:ogc:def:crs:EPSG::25832' }) +
        matrixSet('web'),
    );
    expect(l.source?.tile_url).toBe('https://t.example.org/{z}/{y}/{x}.png');
  });

  it.each([
    ['another projection', layer() + matrixSet('web', { crs: 'EPSG:25832' }), 'Web Mercator'],
    ['another origin', layer() + matrixSet('web', { topLeft: '0 0' }), 'tile grid'],
    ['other scales', layer() + matrixSet('web', { scale: 5e8 }), 'tile grid'],
    ['shifted names', layer() + matrixSet('web', { name: (z) => `L${z + 1}` }), 'named'],
    [
      'mixed names',
      layer() + matrixSet('web', { name: (z) => (z === 9 ? 'a9' : 'b10'), zooms: [9, 10] }),
      'named',
    ],
    ['a gap', layer() + matrixSet('web', { zooms: [0, 2] }), 'missing'],
    [
      'vector tiles',
      layer({ format: 'application/vnd.mapbox-vector-tile', body: '' }) + matrixSet('web'),
      'PNG',
    ],
    ['no address', layer({ body: '' }) + matrixSet('web'), 'no address'],
    [
      'http only',
      layer({ body: rest('http://other.example/{TileMatrix}/{TileRow}/{TileCol}.png') }) +
        matrixSet('web'),
      'https',
    ],
    [
      'an unknown placeholder',
      layer({ body: rest('https://t.example.org/{Foo}/{TileMatrix}/{TileRow}/{TileCol}.png') }) +
        matrixSet('web'),
      'no address',
    ],
  ])('says why it cannot show %s', (_, contents, reason) => {
    const l = only(contents);
    expect(l.source).toBeNull();
    expect(l.problem).toContain(reason);
  });

  it('refuses other documents', () => {
    expect(() => parseCapabilities('<html><p></html>', base)).toThrow('not XML');
    expect(() => parseCapabilities('<WMS_Capabilities/>', base)).toThrow('WMS server');
    expect(() => parseCapabilities('<other/>', base)).toThrow('not the capabilities');
    expect(() =>
      parseCapabilities(
        '<ExceptionReport><Exception><ExceptionText>No key</ExceptionText></Exception></ExceptionReport>',
        base,
      ),
    ).toThrow('No key');
  });
});
