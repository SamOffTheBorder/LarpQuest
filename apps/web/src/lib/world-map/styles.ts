// Style, name and travel tables. Variation lives in data, never in engine branches.
import type { Biome } from './types';

export interface Style {
  paper: string;
  water: string;
  land: string;
  ink: string;
  coast: number;
  river: readonly number[];
  road: number;
  hatch: number;
  biomes: Readonly<Record<Biome, string>>;
}

export const STYLES: Readonly<Record<string, Readonly<Style>>> = Object.freeze({
  'parchment-v1': Object.freeze({
    paper: '#f3e4bf',
    water: '#d6ded5',
    land: '#ead9b0',
    ink: '#463a2c',
    coast: 1.5,
    river: Object.freeze([0.9, 1.4, 2]),
    road: 0.7,
    hatch: 0.5,
    biomes: Object.freeze({
      water: '#d6ded5',
      snow: '#f0ead5',
      alpine: '#ccba96',
      tundra: '#ddd7b6',
      desert: '#e8cc99',
      forest: '#c4c6a0',
      grassland: '#ead9b0',
    }),
  }),
});

export const NAMES = Object.freeze({
  starts: Object.freeze(['Al','Bel','Cor','Dun','El','Fen','Gal','Har','Is','Jun','Kel','Lor','Ash','Bryn','Caer','Dor','Eld','Fay','Glen','Hal','Ith','Jar','Kest','Lys','Mor','Nor','Oak','Pen','Quen','Rav','Syl','Tal','Ulv','Val','Wen','Yar','Zeph','Ard','Bran','Cair','Dru','Est','Fal','Gre','Hel','Iver','Kar','Leth','Mer','Orl','Pell','Rhos','Sel','Tor','Vey','Wil','Ysol','Zan']),
  middles: Object.freeze(['a','e','i','o','u','ar','en','or','an','el','ir','os','yn','ath','eth','in']),
  ends: Object.freeze(['bar','den','ford','gate','holm','mar','ton','vale','wick','mere','haven','fell','watch','crest','brook','stead','mont','reach','hallow','combe','wold','heath','cairn','bryn','spire','wood','moor','ness','dale','hurst','cliff','bridge']),
});

/** Travel effort multiplier per mille, by biome. */
export const FACTORS: Readonly<Record<string, number>> = Object.freeze({
  grassland: 1000,
  forest: 1400,
  desert: 1600,
  tundra: 1600,
  alpine: 2500,
  snow: 3000,
});
