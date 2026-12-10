export const SCORE_COLORS = { eagle: '#f9a825', birdie: '#e53935', bogey: '#64b5f6', double: '#1565c0' };

/** Badge colour for a score relative to par (null = par, or par unknown). */
export function scoreColor(strokes: number, par: number | null): string | null {
  if (par === null) return null;
  const d = strokes - par;
  if (d <= -2) return SCORE_COLORS.eagle;
  if (d === -1) return SCORE_COLORS.birdie;
  if (d === 0) return null;
  if (d === 1) return SCORE_COLORS.bogey;
  return SCORE_COLORS.double;
}

/** "Wed 10 Dec 2026, 7:42 am" */
export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleString('en-AU', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}
