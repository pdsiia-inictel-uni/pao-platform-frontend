/** Styles the viewer sends with every WMS request. */

/** Ramp of the vegetation index, from −1 to 1. */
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

/** SLD that paints a vegetation index with the ramp. */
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

/** Colour of the ramp for a given value, interpolating between steps. */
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
