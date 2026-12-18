/**
 * Physical features that shaped where people could and could not move.
 *
 * These are *annotations*, not terrain data. The app ships no elevation raster,
 * so rather than draw a relief map that would imply a precision it does not
 * have, each feature is a named centre line with a width band: enough to see
 * that the Himalaya sits between the Indian and East Asian clines, labelled so
 * nobody mistakes it for a survey. Coordinates trace the axis of each range or
 * river to within roughly a degree, which is the resolution the point is made
 * at.
 *
 * Nothing here feeds the genetics. It is a backdrop for reading the clines.
 */

export type LonLatPath = Array<[number, number]>;

export interface Barrier {
  name: string;
  kind: 'range' | 'desert' | 'water';
  /** Half-width of the drawn band, in degrees. */
  width: number;
  path: LonLatPath;
}

export const BARRIERS: Barrier[] = [
  {
    name: 'Himalaya & Karakoram',
    kind: 'range',
    width: 2.6,
    path: [[72, 35.5], [76, 34.5], [79, 32], [83, 29.5], [88, 27.8], [92, 27.8], [95.5, 28.5]],
  },
  {
    name: 'Tibetan Plateau',
    kind: 'range',
    width: 5.5,
    path: [[80, 33], [86, 33.5], [92, 33], [98, 32]],
  },
  {
    name: 'Hindu Kush',
    kind: 'range',
    width: 1.8,
    path: [[67.5, 35], [70, 35.6], [72.5, 36.2]],
  },
  {
    name: 'Zagros',
    kind: 'range',
    width: 2.0,
    path: [[45.5, 37], [47, 34.5], [50, 31.5], [53, 29], [56, 27.5]],
  },
  {
    name: 'Caucasus',
    kind: 'range',
    width: 1.5,
    path: [[40, 43.5], [44, 42.8], [47.5, 41.8]],
  },
  {
    name: 'Alps',
    kind: 'range',
    width: 1.6,
    path: [[6, 45.5], [9, 46.5], [12.5, 47], [15.5, 47]],
  },
  {
    name: 'Urals',
    kind: 'range',
    width: 1.8,
    path: [[59, 68], [59.5, 62], [58.5, 56], [59, 52]],
  },
  {
    name: 'Sahara',
    kind: 'desert',
    width: 7.5,
    path: [[-10, 24], [0, 23], [12, 22], [24, 21], [33, 22]],
  },
  {
    name: 'Arabian Desert',
    kind: 'desert',
    width: 5.0,
    path: [[40, 23], [46, 21], [52, 21]],
  },
  {
    name: 'Taklamakan & Gobi',
    kind: 'desert',
    width: 4.5,
    path: [[80, 39], [88, 40.5], [97, 42], [105, 43]],
  },
  {
    name: 'Thar',
    kind: 'desert',
    width: 2.5,
    path: [[70, 27.5], [73, 27]],
  },
];

export interface River {
  name: string;
  path: LonLatPath;
}

/** Major corridors: rivers people followed rather than crossed. */
export const RIVERS: River[] = [
  { name: 'Nile', path: [[31, 31], [31, 27], [32.5, 24], [32.5, 19], [32, 15], [31.5, 12]] },
  { name: 'Indus', path: [[73, 34], [72, 31], [71, 28], [69, 25], [67.5, 24]] },
  { name: 'Ganges', path: [[78, 30], [81, 26.5], [85, 25.5], [88, 24], [90, 22.5]] },
  { name: 'Danube', path: [[8.5, 48], [14, 48.5], [19, 47.5], [23, 44], [28, 45]] },
  { name: 'Volga', path: [[37, 57], [45, 55], [47.5, 50], [48, 46.5]] },
  { name: 'Yangtze', path: [[100, 30], [107, 29], [113, 30.5], [118, 32], [121.5, 31.5]] },
  { name: 'Yellow River', path: [[100, 35], [106, 37], [110, 38.5], [115, 37], [119, 37.5]] },
  { name: 'Tigris & Euphrates', path: [[39, 37], [42, 34], [45, 32], [47.5, 30.5]] },
  { name: 'Niger', path: [[-10, 11.5], [-6, 13.5], [-2, 16], [3, 14], [6, 10], [6.5, 5]] },
  { name: 'Amazon', path: [[-73, -5], [-65, -4], [-57, -3], [-50, -1]] },
];
