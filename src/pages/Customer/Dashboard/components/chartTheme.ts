// Paleta categórica validada (skill dataviz, ordem fixa; nunca reciclar tons).
export const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#008a17', '#ec4647'] as const;
export const OTHER_COLOR = '#9c9c9c';
export const MAX_SERIES = SERIES_COLORS.length;

// Rampa sequencial de um só tom (azul) para magnitude: claro -> escuro.
const RAMP = ['#e7f0fc', '#cfe1f8', '#a9c9f2', '#7eaeea', '#5493e3', '#257de0', '#1c63b4', '#154b88'];

/** Cor de fundo da célula e se o texto precisa ser claro, segundo a razão valor/máximo. */
export function heatCell(value: number, max: number): { background: string; light: boolean } | null {
  if (value <= 0 || max <= 0) return null;
  const idx = Math.min(RAMP.length - 1, Math.floor((value / max) * RAMP.length - 1e-9));
  return { background: RAMP[Math.max(0, idx)], light: idx >= 4 };
}

export const AXIS_COLOR = 'var(--muted-foreground, #666666)';
export const GRID_COLOR = 'rgba(128,128,128,0.18)';
