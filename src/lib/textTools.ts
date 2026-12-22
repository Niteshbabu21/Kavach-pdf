/** Small pure helpers behind the utility tools (unit-tested). */

export function formatJson(input: string, indent: number | 'minify'): string {
  const parsed = JSON.parse(input);
  return indent === 'minify'
    ? JSON.stringify(parsed)
    : JSON.stringify(parsed, null, indent);
}

export function jsonErrorPosition(input: string): string | null {
  try {
    JSON.parse(input);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Invalid JSON';
  }
}

export function base64EncodeText(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function base64DecodeText(encoded: string): string {
  const binary = atob(encoded.replace(/\s+/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(encoded: string): Uint8Array {
  const binary = atob(encoded.replace(/\s+/g, ''));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export async function hashBytes(
  bytes: Uint8Array,
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512',
): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest(algorithm, copy.buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateUuid(): string {
  return crypto.randomUUID();
}

export interface UnitGroup {
  id: string;
  label: string;
  units: { id: string; label: string; toBase: number }[];
  /** Temperature is affine, handled separately. */
  affine?: boolean;
}

export const UNIT_GROUPS: UnitGroup[] = [
  {
    id: 'length',
    label: 'Length',
    units: [
      { id: 'mm', label: 'Millimetres (mm)', toBase: 0.001 },
      { id: 'cm', label: 'Centimetres (cm)', toBase: 0.01 },
      { id: 'm', label: 'Metres (m)', toBase: 1 },
      { id: 'km', label: 'Kilometres (km)', toBase: 1000 },
      { id: 'in', label: 'Inches (in)', toBase: 0.0254 },
      { id: 'ft', label: 'Feet (ft)', toBase: 0.3048 },
      { id: 'yd', label: 'Yards (yd)', toBase: 0.9144 },
      { id: 'mi', label: 'Miles (mi)', toBase: 1609.344 },
    ],
  },
  {
    id: 'weight',
    label: 'Weight',
    units: [
      { id: 'g', label: 'Grams (g)', toBase: 0.001 },
      { id: 'kg', label: 'Kilograms (kg)', toBase: 1 },
      { id: 't', label: 'Tonnes (t)', toBase: 1000 },
      { id: 'lb', label: 'Pounds (lb)', toBase: 0.45359237 },
      { id: 'oz', label: 'Ounces (oz)', toBase: 0.028349523125 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperature',
    affine: true,
    units: [
      { id: 'c', label: 'Celsius (°C)', toBase: 1 },
      { id: 'f', label: 'Fahrenheit (°F)', toBase: 1 },
      { id: 'k', label: 'Kelvin (K)', toBase: 1 },
    ],
  },
  {
    id: 'data',
    label: 'Data',
    units: [
      { id: 'b', label: 'Bytes (B)', toBase: 1 },
      { id: 'kb', label: 'Kilobytes (KB)', toBase: 1000 },
      { id: 'mb', label: 'Megabytes (MB)', toBase: 1000 ** 2 },
      { id: 'gb', label: 'Gigabytes (GB)', toBase: 1000 ** 3 },
      { id: 'kib', label: 'Kibibytes (KiB)', toBase: 1024 },
      { id: 'mib', label: 'Mebibytes (MiB)', toBase: 1024 ** 2 },
      { id: 'gib', label: 'Gibibytes (GiB)', toBase: 1024 ** 3 },
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    units: [
      { id: 'kmh', label: 'Kilometres/hour (km/h)', toBase: 1 },
      { id: 'mph', label: 'Miles/hour (mph)', toBase: 1.609344 },
      { id: 'ms', label: 'Metres/second (m/s)', toBase: 3.6 },
      { id: 'kn', label: 'Knots (kn)', toBase: 1.852 },
    ],
  },
  {
    id: 'area',
    label: 'Area',
    units: [
      { id: 'sqm', label: 'Square metres (m²)', toBase: 1 },
      { id: 'sqft', label: 'Square feet (ft²)', toBase: 0.09290304 },
      { id: 'acre', label: 'Acres', toBase: 4046.8564224 },
      { id: 'ha', label: 'Hectares (ha)', toBase: 10000 },
      { id: 'sqkm', label: 'Square kilometres (km²)', toBase: 1e6 },
    ],
  },
];

export function convertUnit(
  groupId: string,
  value: number,
  fromId: string,
  toId: string,
): number {
  const group = UNIT_GROUPS.find((g) => g.id === groupId)!;
  if (group.affine) {
    const celsius =
      fromId === 'c' ? value : fromId === 'f' ? ((value - 32) * 5) / 9 : value - 273.15;
    return toId === 'c'
      ? celsius
      : toId === 'f'
        ? (celsius * 9) / 5 + 32
        : celsius + 273.15;
  }
  const from = group.units.find((u) => u.id === fromId)!;
  const to = group.units.find((u) => u.id === toId)!;
  return (value * from.toBase) / to.toBase;
}
