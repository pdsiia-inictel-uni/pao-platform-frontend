/**
 * Styles the viewer sends with every WMS request.
 *
 * <p><strong>Why the style travels in the request.</strong> A vegetation index is
 * a single band of values between −1 and 1; without a style, GeoServer draws it
 * in greyscale and a healthy aguajal looks as dark as bare soil. The alternative
 * was creating the style inside GeoServer, but the account the backend publishes
 * with only has permission over the data stores —on purpose—, and widening it to
 * write styles would give the anonymous upload more reach than it needs.
 * `SLD_BODY` solves the same without touching that permission or adding a manual
 * step to the deployment.
 *
 * <p>No injection risk: the only variable data is the name of the layer, which
 * the server generated and which is checked here again against the OGC
 * identifier pattern before embedding it.
 */

/**
 * Ramp of the vegetation index, from −1 to 1.
 *
 * <p>The usual NDVI scale: red for water and bare soil, yellow for sparse
 * vegetation and green for dense. The same list feeds the legend of the panel,
 * so what is seen on the map and what the legend explains cannot diverge.
 */
export const INDEX_RAMP: readonly { readonly value: number; readonly color: string }[] = [
  { value: -1.0, color: '#A50026' },
  { value: 0.0, color: '#D73027' },
  { value: 0.1, color: '#F46D43' },
  { value: 0.2, color: '#FDAE61' },
  { value: 0.3, color: '#FEE08B' },
  { value: 0.4, color: '#D9EF8B' },
  { value: 0.5, color: '#A6D96A' },
  { value: 0.6, color: '#66BD63' },
  { value: 0.8, color: '#1A9850' },
  { value: 1.0, color: '#006837' },
];

/** OGC layer identifier: `workspace:layer`, which is what the server generates. */
const LAYER_NAME = /^[A-Za-z][A-Za-z0-9_-]*(:[A-Za-z][A-Za-z0-9_-]*)?$/;

/**
 * SLD that paints a vegetation index with the ramp.
 *
 * <p>The two transparent bands at the ends are not decoration: an NDVI GeoTIFF
 * marks «no data» with an impossible value —−9999 or the float32 minimum—, and
 * without them that filler would be painted with the colour of the first band,
 * that is, as if it were water. With the ramp opened in transparent at both ends,
 * what is not an index is not drawn.
 *
 * @returns the SLD, or `null` if the layer name is not a valid identifier
 */
export function indexSld(wmsLayer: string): string | null {
  if (!LAYER_NAME.test(wmsLayer)) {
    return null;
  }
  const entries = [
    '<ColorMapEntry color="#000000" quantity="-1.0001" opacity="0"/>',
    ...INDEX_RAMP.map(
      (step) => `<ColorMapEntry color="${step.color}" quantity="${step.value}" opacity="1"/>`,
    ),
    '<ColorMapEntry color="#000000" quantity="1.0001" opacity="0"/>',
  ].join('');

  return (
    '<StyledLayerDescriptor version="1.0.0"' +
    ' xmlns="http://www.opengis.net/sld" xmlns:ogc="http://www.opengis.net/ogc">' +
    `<NamedLayer><Name>${wmsLayer}</Name><UserStyle><FeatureTypeStyle><Rule>` +
    '<RasterSymbolizer><Opacity>1</Opacity>' +
    `<ColorMap type="ramp">${entries}</ColorMap>` +
    '</RasterSymbolizer></Rule></FeatureTypeStyle></UserStyle></NamedLayer>' +
    '</StyledLayerDescriptor>'
  );
}

/**
 * Colour of the ramp for a given value, interpolating between steps.
 *
 * <p>The pixel panel uses it to show the number together with the colour that
 * point is painted with on the map.
 */
export function indexColor(value: number): string {
  if (!Number.isFinite(value) || value < -1 || value > 1) {
    return '#94A3B8';
  }
  const next = INDEX_RAMP.findIndex((step) => value <= step.value);
  if (next <= 0) {
    return INDEX_RAMP[0].color;
  }
  const before = INDEX_RAMP[next - 1];
  const after = INDEX_RAMP[next];
  const fraction = (value - before.value) / (after.value - before.value);
  return mix(before.color, after.color, fraction);
}

function mix(from: string, to: string, fraction: number): string {
  const a = components(from);
  const b = components(to);
  const mixed = a.map((component, i) => Math.round(component + (b[i] - component) * fraction));
  return '#' + mixed.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
}

function components(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}
