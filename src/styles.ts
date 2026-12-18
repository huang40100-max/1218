export type GlyphSet = 'ascii' | 'dots' | 'blocks';

export interface TreeStyle {
  key: string;
  label: string;
  /** signature colour for the picker dot */
  sig: string;
  /** needle shades, dark -> bright */
  leaf: [string, string, string];
  /** bright tip highlight */
  tip: string;
  glyphs: GlyphSet;
  /** small hanging ornaments on the needle shell */
  ornaments: string[];
  ornamentRate: number;
  /** twinkling fairy lights */
  lights: string[];
  lightRate: number;
  /** spiral garland colour */
  garland?: string;
  /** snow caps on the tier tops */
  snow?: { color: string; amount: number };
  /** lace edge along each tier's hem */
  lace?: string;
  /** spherical baubles */
  baubles: string[];
  baubleCount: number;
  baubleGap: number;
  star: string;
  starCore: string;
  trunk: string;
  /** finder-pattern colour in the QR view */
  finder: string;
  /** glow strength */
  bloom: number;
  /** occasional random glyph flicker */
  glitch?: boolean;
  hearts?: boolean;
}

export const STYLES: Record<string, TreeStyle> = {
  classic: {
    key: 'classic', label: 'Classic', sig: '#E5484D',
    leaf: ['#1D6338', '#2E8C4C', '#5CBF66'], tip: '#D9F5CF', glyphs: 'ascii',
    ornaments: ['#E5484D', '#FF6B57'], ornamentRate: 0.08,
    lights: ['#FFD978'], lightRate: 0.05, garland: '#E9B949',
    baubles: ['#E5484D', '#E9B949', '#D7DCE6', '#E5484D', '#3E7DE0'], baubleCount: 42, baubleGap: 2,
    star: '#F5C344', starCore: '#FFF6C9', trunk: '#9A5B34', finder: '#E5484D', bloom: 0.85, hearts: true,
  },
  silver: {
    key: 'silver', label: 'Silver', sig: '#CDD0DA',
    leaf: ['#85858F', '#C0C1CA', '#FFFFFF'], tip: '#FFFFFF', glyphs: 'dots',
    ornaments: ['#FF2D4A', '#D11534'], ornamentRate: 0.08,
    lights: ['#FFFFFF', '#FF7887'], lightRate: 0.08,
    baubles: ['#FF2D4A', '#C9102E', '#FF5468'], baubleCount: 40, baubleGap: 2,
    star: '#FFFFFF', starCore: '#FFFFFF', trunk: '#8A8A92', finder: '#E8273F', bloom: 1,
  },
  blush: {
    key: 'blush', label: 'Blush', sig: '#F5A3C0',
    leaf: ['#1E5A35', '#2F7A47', '#62A96C'], tip: '#E9F3DC', glyphs: 'ascii',
    ornaments: ['#F5A3C0', '#FFFFFF'], ornamentRate: 0.08,
    lights: ['#FFF0C9', '#FFE3A3'], lightRate: 0.17, garland: '#FF8FB5', lace: '#FFFFFF',
    baubles: ['#FF5E9C', '#FFFFFF', '#E8437C', '#FFA3C6'], baubleCount: 76, baubleGap: 0.7,
    star: '#FFFFFF', starCore: '#FFFFFF', trunk: '#7A5A45', finder: '#E86C98', bloom: 1,
  },
  snowy: {
    key: 'snowy', label: 'Snowy', sig: '#A8C7FF',
    leaf: ['#0F3727', '#1A5039', '#2B6F51'], tip: '#DCEAFF', glyphs: 'ascii',
    ornaments: ['#A2D2FF', '#EEF3FA'], ornamentRate: 0.05,
    lights: ['#FFFFFF', '#DCEAFF'], lightRate: 0.08, snow: { color: '#FFFFFF', amount: 0.95 },
    baubles: ['#A2D2FF', '#EEF3FA', '#5F90D9', '#C9D6EE'], baubleCount: 40, baubleGap: 2,
    star: '#E5F0FF', starCore: '#FFFFFF', trunk: '#5A4A40', finder: '#4F8FE0', bloom: 0.7,
  },
  midnight: {
    key: 'midnight', label: 'Midnight', sig: '#3B5DCA',
    leaf: ['#1F3567', '#3457A1', '#5B81D1'], tip: '#D3DDFF', glyphs: 'ascii',
    ornaments: ['#4E7DFF', '#FF5D94', '#90B4FF'], ornamentRate: 0.08,
    lights: ['#5D8CFF', '#FF5D94', '#A0C1FF'], lightRate: 0.18, garland: '#F2C14E',
    snow: { color: '#BABDEB', amount: 0.45 },
    baubles: ['#4E7DFF', '#FF5D94', '#C9D2F0', '#E8C77A'], baubleCount: 44, baubleGap: 2,
    star: '#F59E2B', starCore: '#FFE6B8', trunk: '#4A4F6A', finder: '#3D6BFF', bloom: 0.9,
  },
  fairy: {
    key: 'fairy', label: 'Fairy', sig: '#F2C14E',
    leaf: ['#151B16', '#27312B', '#5F6B5D'], tip: '#CAD0BF', glyphs: 'ascii',
    ornaments: ['#FFD27A'], ornamentRate: 0.04,
    lights: ['#FFD98A', '#FFC25A'], lightRate: 0.17, garland: '#FFD27A',
    snow: { color: '#AEB5A4', amount: 0.2 },
    baubles: ['#D8A84E', '#F4ECD8', '#B07A3A', '#FFE7A8'], baubleCount: 60, baubleGap: 1,
    star: '#FFE3A0', starCore: '#FFF6DC', trunk: '#3A2E24', finder: '#D8A84E', bloom: 1,
  },
  neon: {
    key: 'neon', label: 'Neon', sig: '#B6FF3B',
    leaf: ['#1FA34A', '#37C55B', '#7DE07B'], tip: '#E6FFD8', glyphs: 'ascii',
    ornaments: ['#FF4D4D', '#FFD23F', '#3FA7FF', '#FF7AE0', '#FF9A3C'], ornamentRate: 0.15,
    lights: ['#FFFFFF', '#FFD23F'], lightRate: 0.07, garland: '#FFD23F',
    baubles: ['#FF4D4D', '#FFD23F', '#3FA7FF', '#FF7AE0', '#FF9A3C'], baubleCount: 44, baubleGap: 2,
    star: '#FFB23C', starCore: '#FFF0C2', trunk: '#E23B3B', finder: '#2D7FF0', bloom: 1, hearts: true,
  },
  lace: {
    key: 'lace', label: 'Lace', sig: '#3FCB74',
    leaf: ['#1C7A3E', '#30A04F', '#5DC469'], tip: '#E4FADF', glyphs: 'ascii',
    ornaments: ['#FF4A3D', '#F2C14E', '#3FA7E0', '#C46BE0'], ornamentRate: 0.07,
    lights: ['#FFF3B0'], lightRate: 0.05, lace: '#FFFFFF',
    baubles: ['#E0302C', '#E8B44A', '#3FA7E0', '#D0D6E2'], baubleCount: 44, baubleGap: 2,
    star: '#F6C945', starCore: '#FFF6C9', trunk: '#8B5A3A', finder: '#C8302F', bloom: 0.55,
  },
  glitch: {
    key: 'glitch', label: 'Glitch', sig: '#1FA8FF',
    leaf: ['#1546E8', '#19A8FF', '#80D8FF'], tip: '#D6F6FF', glyphs: 'blocks',
    ornaments: ['#FF2E9A', '#FFD21A', '#2BFF88', '#19E3FF'], ornamentRate: 0.2,
    lights: ['#FF2E9A'], lightRate: 0.05,
    baubles: ['#FF2E9A', '#FFD21A', '#19E3FF', '#2BFF88'], baubleCount: 44, baubleGap: 2,
    star: '#FFE36B', starCore: '#FFFFFF', trunk: '#5A3AC0', finder: '#E0207F', bloom: 0.4, glitch: true,
  },
  pink: {
    key: 'pink', label: 'Pink', sig: '#FF4F8E',
    leaf: ['#C2386A', '#E85F94', '#FF9CC0'], tip: '#FFD3E2', glyphs: 'ascii',
    ornaments: ['#FFFFFF'], ornamentRate: 0.03,
    lights: ['#FFF1CC'], lightRate: 0.1, garland: '#FF2F78', lace: '#FFFFFF',
    baubles: ['#FFFFFF', '#A0104E', '#FFE3A0', '#7A0A3C'], baubleCount: 110, baubleGap: 1.3,
    star: '#FFFFFF', starCore: '#FFFFFF', trunk: '#9A5A6E', finder: '#E8407A', bloom: 0.8,
  },
};

export const STYLE_ORDER = ['classic', 'silver', 'blush', 'snowy', 'midnight', 'fairy', 'neon', 'lace', 'glitch', 'pink'];

/** Neutral look before any tree is picked. */
export const PLAIN: TreeStyle = {
  key: 'plain', label: 'QR', sig: '#FFFFFF',
  leaf: ['#E7E7EC', '#E7E7EC', '#E7E7EC'], tip: '#FFFFFF', glyphs: 'ascii',
  ornaments: [], ornamentRate: 0, lights: [], lightRate: 0,
  baubles: [], baubleCount: 0, baubleGap: 2,
  star: '#FFFFFF', starCore: '#FFFFFF', trunk: '#E7E7EC', finder: '#F4C152', bloom: 0.2,
};
