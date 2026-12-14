/**
 * UYAP 5.4.20 renk paleti.
 *
 * 10 tema sütunu × (tema + 5 ton) ve 10 ana renk. Değerler opak sRGB'dir;
 * UDF'e yazarken işaretli 32-bit ARGB'ye çevrilir (`#RRGGBB → 0xFFRRGGBB`).
 */
export interface PaletteColor {
  hex: string;
  label: string;
}

const THEMES: Array<[string, string[]]> = [
  ['#FFFFFF', ['#FFFFFF', '#CCCCCC', '#999999', '#666666', '#333333']],
  ['#000000', ['#808080', '#666666', '#4D4D4D', '#333333', '#1A1A1A']],
  ['#A0A0A0', ['#D0D0D0', '#A6A6A6', '#7D7D7D', '#535353', '#292929']],
  ['#104080', ['#B5D4FF', '#80ABE4', '#4D7BB8', '#234C82', '#092244']],
  ['#5080C0', ['#CDE3FF', '#A2BEE4', '#718FB8', '#435E82', '#1D2E44']],
  ['#B45050', ['#FFD0D0', '#E4A5A5', '#B87474', '#824646', '#441E1E']],
  ['#A0C050', ['#F1FFCD', '#D1E4A2', '#A4B871', '#708243', '#39441D']],
  ['#805CA0', ['#EEDBFF', '#CDB4E4', '#A084B8', '#6D5482', '#372744']],
  ['#50A0D0', ['#CBEBFF', '#9ECAE4', '#6D9CB8', '#3F6982', '#1A3544']],
  ['#FF9040', ['#FFDABF', '#E4B38F', '#B8835C', '#825331', '#442711']],
];

export const THEME_COLUMNS: PaletteColor[][] = THEMES.map(
  ([theme, tints]) => [
    { hex: theme, label: theme },
    ...tints.map((hex) => ({ hex, label: hex })),
  ],
);

export const MAIN_COLORS: PaletteColor[] = [
  '#8C0000',
  '#FD0000',
  '#FFA000',
  '#FFFF00',
  '#90F090',
  '#008000',
  '#A0E0E0',
  '#0000FF',
  '#000080',
  '#800080',
].map((hex) => ({ hex, label: hex }));

/** Paleti satır sırasıyla (sütunlar soldan sağa) düz listeye çevirir. */
export function paletteRows(): PaletteColor[][] {
  const rows: PaletteColor[][] = [];
  for (let tint = 0; tint < 6; tint += 1) {
    rows.push(THEME_COLUMNS.map((column) => column[tint]));
  }
  return rows;
}

/** `#RRGGBB` → UDF işaretli 32-bit ARGB. */
export function toUdfArgb(hex: string): number {
  const clean = hex.replace('#', '').slice(-6).padStart(6, '0');
  return (0xff000000 | parseInt(clean, 16)) | 0;
}
