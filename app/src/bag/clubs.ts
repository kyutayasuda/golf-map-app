// Pure club data and helpers: no React, no database. Unit-tested in clubs.test.ts.

export type ClubType = 'driver' | 'wood' | 'hybrid' | 'iron' | 'wedge' | 'putter';

export const CLUB_TYPES: { type: ClubType; label: string }[] = [
  { type: 'driver', label: 'Driver' },
  { type: 'wood', label: 'Wood' },
  { type: 'hybrid', label: 'Hybrid' },
  { type: 'iron', label: 'Iron' },
  { type: 'wedge', label: 'Wedge' },
  { type: 'putter', label: 'Putter' },
];

export interface ClubSpec {
  name: string;
  type: ClubType;
  loft: number | null;
}

/** Common clubs offered as one-tap "quick add" options, in bag order. Lofts are typical values. */
export const CLUB_PRESETS: ClubSpec[] = [
  { name: 'Driver', type: 'driver', loft: 10.5 },
  { name: '3 Wood', type: 'wood', loft: 15 },
  { name: '5 Wood', type: 'wood', loft: 18 },
  { name: '7 Wood', type: 'wood', loft: 21 },
  { name: '2 Hybrid', type: 'hybrid', loft: 17 },
  { name: '3 Hybrid', type: 'hybrid', loft: 19 },
  { name: '4 Hybrid', type: 'hybrid', loft: 22 },
  { name: '5 Hybrid', type: 'hybrid', loft: 25 },
  { name: '2 Iron', type: 'iron', loft: 18 },
  { name: '3 Iron', type: 'iron', loft: 20 },
  { name: '4 Iron', type: 'iron', loft: 23 },
  { name: '5 Iron', type: 'iron', loft: 26 },
  { name: '6 Iron', type: 'iron', loft: 29 },
  { name: '7 Iron', type: 'iron', loft: 33 },
  { name: '8 Iron', type: 'iron', loft: 37 },
  { name: '9 Iron', type: 'iron', loft: 41 },
  { name: 'PW', type: 'wedge', loft: 46 },
  { name: 'GW', type: 'wedge', loft: 50 },
  { name: 'SW', type: 'wedge', loft: 56 },
  { name: 'LW', type: 'wedge', loft: 60 },
  { name: 'Putter', type: 'putter', loft: null },
];

/** The bag a new install starts with: a typical 14-club set. */
export const DEFAULT_BAG: string[] = [
  'Driver', '3 Wood', '5 Wood', '4 Hybrid', '5 Iron', '6 Iron', '7 Iron', '8 Iron', '9 Iron',
  'PW', 'GW', 'SW', 'LW', 'Putter',
];

/** The Rules of Golf allow at most 14 clubs in the bag (putter included). */
export const MAX_CLUBS = 14;

/** Presets whose name isn't already in the bag (case-insensitive), for the quick-add list. */
export function availablePresets(existingNames: string[]): ClubSpec[] {
  const have = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  return CLUB_PRESETS.filter((p) => !have.has(p.name.toLowerCase()));
}

/** Copy of `items` with the element at `from` moved to index `to` (clamped to the array). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const out = items.slice();
  if (from < 0 || from >= out.length) return out;
  const dest = Math.max(0, Math.min(out.length - 1, to));
  const [it] = out.splice(from, 1);
  out.splice(dest, 0, it);
  return out;
}

/** Validate a loft typed by the user: blank → null, otherwise 0–90 degrees. */
export function parseLoft(text: string): { ok: true; value: number | null } | { ok: false } {
  const t = text.trim().replace(',', '.').replace(/°$/, '');
  if (t === '') return { ok: true, value: null };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 90) return { ok: false };
  return { ok: true, value: Math.round(n * 10) / 10 };
}

/** Compact label for map and list use: "7 Iron" → "7i", "3 Wood" → "3W", "4 Hybrid" → "4H", "Driver" → "Dr". */
export function shortClubName(name: string): string {
  const n = name.trim();
  const m = n.match(/^(\d+)\s*(iron|wood|hybrid)$/i);
  if (m) return m[1] + { iron: 'i', wood: 'W', hybrid: 'H' }[m[2].toLowerCase() as 'iron' | 'wood' | 'hybrid'];
  if (/^driver$/i.test(n)) return 'Dr';
  if (/^putter$/i.test(n)) return 'Pt';
  return n.length <= 4 ? n : n.slice(0, 4);
}
