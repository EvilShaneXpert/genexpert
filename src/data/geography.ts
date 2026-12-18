/**
 * Where each population lives, and a schematic world outline to draw it on.
 *
 * Locations are approximate homelands -- the historical centre of the group,
 * not where its members live today, and for an ancient genome the excavation
 * site. Two lineages here are ghosts: Basal Eurasian and AASI are inferred from
 * their traces in later people and were never sampled anywhere, so they have no
 * location and the map says so rather than guessing one.
 *
 * The map draws these over Natural Earth coastlines, which ship inside the
 * bundle, so the view needs no network and no API key.
 */

/** [latitude, longitude]. */
export type LatLon = [number, number];

export const LOCATIONS: Record<string, LatLon> = {
  // --- ancient sites -------------------------------------------------------
  anc_ANE: [52.8, 103.5],   // Mal'ta, Lake Baikal
  anc_WHG: [49.8, 6.1],     // Loschbour, Luxembourg
  anc_EHG: [57.0, 44.0],    // Karelia / Samara
  anc_CHG: [42.4, 42.4],    // Satsurblia, Georgia
  anc_NAT: [32.7, 35.1],    // Mount Carmel, Levant
  anc_TAF: [34.8, -2.4],    // Taforalt, Morocco
  anc_JOM: [34.6, 137.1],   // Ikawazu, Aichi
  anc_USR: [64.1, -149.5],  // Upward Sun River, Alaska
  anc_ANF: [40.2, 29.5],    // Barcin, northwest Anatolia
  anc_IRN: [34.3, 47.5],    // Ganj Dareh, Zagros
  anc_LVN: [32.0, 35.9],    // 'Ain Ghazal, Jordan
  anc_EEF: [50.0, 12.0],    // LBK, central Europe
  anc_ANA: [44.5, 135.5],   // Devil's Gate, Primorye
  anc_YRN: [35.5, 113.0],   // middle Yellow River
  anc_MOT: [6.5, 36.0],     // Mota cave, Ethiopia
  anc_LAP: [-17.7, 168.3],  // Teouma, Efate
  anc_YAM: [47.5, 42.0],    // Pontic-Caspian steppe
  anc_CWC: [52.0, 15.0],
  anc_BBC: [48.5, 7.0],
  anc_SIN: [52.5, 60.2],    // southern Urals
  anc_IVC: [29.3, 76.1],    // Rakhigarhi
  anc_BMAC: [38.2, 62.0],   // Gonur Depe
  anc_BBA: [-29.5, 31.2],   // Ballito Bay
  anc_SHU: [5.9, 10.1],     // Shum Laka
  anc_HOA: [20.2, 103.2],   // Pha Faen, Laos
  anc_MNB: [20.2, 105.9],   // Man Bac, Ninh Binh

  // --- Europe --------------------------------------------------------------
  mod_SAMI: [68.5, 23.0], mod_FINSW: [60.5, 23.0], mod_FINNE: [65.9, 29.2],
  mod_KAREL: [62.0, 33.5], mod_ESTON: [58.7, 25.5], mod_KHANT: [62.0, 68.0],
  mod_LITHU: [55.3, 24.0], mod_LATVI: [56.9, 24.6], mod_SWEDE: [59.3, 15.0],
  mod_NORWE: [60.8, 9.5], mod_DANIS: [55.8, 10.0], mod_ICELA: [64.9, -19.0],
  mod_ENGLI: [52.4, -1.5], mod_SCOTT: [56.8, -4.2], mod_WELSH: [52.3, -3.7],
  mod_IRISH: [53.3, -8.0], mod_DUTCH: [52.2, 5.5], mod_GERMN: [53.0, 10.0],
  mod_GERMB: [48.8, 11.5], mod_AUSTR: [47.6, 14.3], mod_SWISS: [46.9, 8.1],
  mod_FRANC: [48.9, 2.4], mod_GASCO: [43.8, 0.3], mod_BRETO: [48.2, -3.2],
  mod_BASQU: [43.1, -2.3], mod_CASTI: [40.6, -4.0], mod_CATAL: [41.7, 1.8],
  mod_ANDAL: [37.4, -4.8], mod_PORTU: [39.6, -8.3], mod_LOMBA: [45.7, 9.7],
  mod_TUSCA: [43.5, 11.2], mod_CAMPA: [40.6, 15.0], mod_SICIL: [37.6, 14.1],
  mod_SARDI: [40.1, 9.1], mod_MALTA: [35.9, 14.4], mod_CZECH: [49.8, 15.3],
  mod_POLIS: [52.1, 19.4], mod_BELAR: [53.7, 27.9], mod_UKRAI: [49.4, 31.2],
  mod_RUSSC: [55.6, 38.5], mod_RUSSN: [61.5, 38.9], mod_RUSSS: [48.5, 42.0],
  mod_HUNGA: [47.1, 19.4], mod_ROMAN: [45.9, 25.0], mod_BULGA: [42.7, 25.3],
  mod_ALBAN: [41.1, 20.0], mod_SERBI: [44.3, 19.6], mod_GREEM: [39.1, 22.3],
  mod_GREEC: [35.2, 24.9], mod_GREEP: [40.9, 39.7],

  // --- West Asia -----------------------------------------------------------
  mod_LEBAN: [33.9, 35.6], mod_SYRIA: [34.9, 38.0], mod_PALES: [31.9, 35.2],
  mod_JORDA: [31.3, 36.3], mod_DRUZE: [32.9, 35.9], mod_SAMAR: [32.2, 35.3],
  mod_BEDOA: [30.8, 34.9], mod_BEDOB: [27.5, 42.0], mod_NAJDI: [24.7, 46.7],
  mod_YEMEH: [15.4, 44.2], mod_YEMEM: [16.0, 52.2], mod_IRAQI: [32.5, 44.4],
  mod_ASSYR: [36.8, 43.1], mod_MANDA: [31.0, 47.0], mod_YAZID: [36.8, 42.4],
  mod_PERSI: [32.6, 52.6], mod_MAZAN: [36.5, 52.7], mod_GILAK: [37.3, 49.8],
  mod_LURIS: [33.3, 48.4], mod_KURDK: [37.3, 42.5], mod_KURDS: [35.6, 45.4],
  mod_AZERI: [40.1, 47.8], mod_PARSI: [19.1, 72.9], mod_TURKW: [39.4, 30.0],
  mod_TURKE: [40.5, 39.5], mod_ARMEN: [40.2, 44.9], mod_GEORG: [41.9, 44.0],
  mod_ABKHA: [43.1, 41.0], mod_CHECH: [43.3, 45.7], mod_CIRCA: [44.2, 40.2],
  mod_AVARD: [42.5, 46.6], mod_LEZGI: [41.6, 47.9],

  // --- Africa --------------------------------------------------------------
  mod_EGYPT: [27.0, 31.0], mod_COPTS: [27.2, 31.2], mod_SUDAN: [15.6, 32.5],
  mod_LIBYA: [29.5, 16.5], mod_TUNIS: [35.5, 9.8], mod_RIFFI: [35.0, -3.9],
  mod_SOUSS: [30.4, -8.9], mod_MOZAB: [32.5, 3.7], mod_TUARE: [19.5, 3.0],
  mod_YORUB: [7.8, 4.0], mod_IGBOO: [6.0, 7.3], mod_ESANN: [6.6, 6.2],
  mod_MANDI: [13.0, -14.5], mod_MENDE: [8.0, -11.5], mod_AKANN: [6.7, -1.6],
  mod_HAUSA: [11.8, 8.5], mod_FULAN: [13.5, 2.0], mod_CAMBA: [4.0, 11.5],
  mod_MBUTI: [1.6, 28.8], mod_BIAKA: [3.3, 17.5], mod_ZULUU: [-28.5, 30.9],
  mod_XHOSA: [-32.3, 27.4], mod_SOTHO: [-29.5, 28.2], mod_TSWAN: [-24.0, 25.5],
  mod_HERER: [-21.0, 17.0], mod_JUHOA: [-19.8, 20.8], mod_NAMAA: [-26.5, 17.5],
  mod_KIKUY: [-0.7, 37.0], mod_LUHYA: [0.5, 34.5], mod_MAASA: [-2.5, 36.5],
  mod_DINKA: [8.0, 29.5], mod_NUERR: [9.0, 32.0], mod_HADZA: [-3.8, 35.1],
  mod_SANDA: [-4.6, 35.2], mod_AMHAR: [11.6, 38.3], mod_TIGRA: [14.1, 38.7],
  mod_OROMO: [8.0, 39.5], mod_SOMAL: [5.0, 46.0], mod_AFARR: [11.8, 41.0],

  // --- South & Central Asia ------------------------------------------------
  mod_PUNJA: [31.5, 74.3], mod_SINDH: [25.8, 68.5], mod_KASHM: [34.1, 74.8],
  mod_PASHT: [33.6, 70.0], mod_BALOC: [28.5, 66.0], mod_BRAHU: [29.0, 67.0],
  mod_MAKRA: [25.4, 62.5], mod_KALAS: [35.7, 71.7], mod_BURUS: [36.3, 74.6],
  mod_BALTI: [35.3, 75.6], mod_HINDI: [26.5, 81.5], mod_GUJAR: [22.5, 71.8],
  mod_MARAT: [19.3, 75.0], mod_RAJAS: [26.5, 73.8], mod_BENGA: [23.5, 89.0],
  mod_ODIAA: [20.3, 85.0], mod_ASSAM: [26.2, 92.5], mod_NEPAL: [28.2, 84.0],
  mod_NEWAR: [27.7, 85.3], mod_SINHA: [7.3, 80.7], mod_TELUG: [16.5, 79.5],
  mod_TAMIL: [11.0, 78.5], mod_KANNA: [14.5, 76.0], mod_MALAY: [10.3, 76.4],
  mod_IRULA: [11.4, 76.7], mod_PANIY: [11.7, 76.1], mod_CHENC: [16.2, 79.0],
  mod_SANTH: [23.8, 86.5], mod_ONGEA: [10.7, 92.5], mod_NAGAA: [25.9, 94.3],
  mod_MIZOO: [23.4, 92.9], mod_KHASI: [25.5, 91.6], mod_TAJIK: [38.6, 69.0],
  mod_PAMIR: [37.5, 72.5], mod_UZBEK: [41.0, 64.5], mod_TURKM: [39.0, 59.0],
  mod_KAZAK: [48.0, 68.0], mod_KYRGY: [41.5, 74.5], mod_HAZAR: [34.5, 67.0],
  mod_UYGHU: [41.0, 82.0],

  // --- North & East Asia ---------------------------------------------------
  mod_MONGO: [46.9, 104.0], mod_BURYA: [52.5, 108.0], mod_ALTAI: [50.8, 86.5],
  mod_TUVAN: [51.7, 94.5], mod_YAKUT: [62.0, 129.7], mod_EVENK: [60.0, 108.0],
  mod_CHUKC: [66.0, 175.0], mod_NGANA: [71.5, 95.0], mod_HANNO: [36.5, 116.0],
  mod_HANSO: [23.1, 113.3], mod_HAKKA: [24.3, 115.5], mod_HOKKI: [24.9, 118.6],
  mod_TIBET: [30.0, 90.0], mod_SHERP: [27.8, 86.7], mod_MIAOH: [26.5, 108.0],
  mod_SHEEE: [26.8, 119.3], mod_KOREA: [36.6, 127.9], mod_JAPAN: [35.6, 137.5],
  mod_RYUKY: [26.3, 127.8], mod_AINUU: [43.5, 142.5],

  // --- Southeast Asia & Oceania --------------------------------------------
  mod_KINHV: [21.0, 105.8], mod_THAIC: [14.5, 100.6], mod_THAII: [16.4, 102.8],
  mod_KHMER: [12.5, 104.9], mod_BURMA: [21.0, 96.1], mod_MALAYS: [3.5, 102.0],
  mod_JAVAN: [-7.3, 110.5], mod_BATAK: [2.6, 98.9], mod_DAYAK: [0.0, 113.5],
  mod_TAGAL: [14.6, 121.0], mod_VISAY: [10.7, 123.0], mod_IGORO: [16.9, 120.9],
  mod_AETAA: [15.4, 120.3], mod_AMIIN: [23.5, 121.4], mod_ATAYA: [24.3, 121.2],
  mod_PAPUA: [-5.5, 143.5], mod_NASIO: [-6.2, 155.4], mod_VANUA: [-16.5, 168.0],
  mod_AUSTA: [-23.0, 133.0], mod_FIJII: [-17.8, 178.0], mod_SAMOA: [-13.8, -172.1],
  mod_TONGA: [-21.2, -175.2], mod_MAORI: [-38.5, 176.0],

  // --- Americas ------------------------------------------------------------
  mod_INUIT: [68.0, -75.0], mod_YUPIK: [61.0, -162.0], mod_ATHAB: [62.0, -135.0],
  mod_CREEE: [52.0, -85.0], mod_PIMAA: [32.0, -111.5], mod_NAHUA: [19.5, -98.5],
  mod_ZAPOT: [16.8, -96.5], mod_MAYAA: [19.5, -89.0], mod_QUECH: [-13.5, -72.0],
  mod_AYMAR: [-16.5, -68.5], mod_MAPUC: [-38.5, -72.0], mod_KARIT: [-10.0, -63.0],
  mod_SURUI: [-11.0, -61.5],
};

/** Lineages inferred from their traces in later people, never sampled. */
export const NO_LOCATION: Record<string, string> = {
  anc_BEU: 'Basal Eurasian is a ghost lineage: inferred from its traces in later people, never sampled anywhere.',
  anc_AASI: 'AASI is a ghost lineage: no ancient genome of it has been recovered, so it has no excavation site.',
};

export function locationOf(id: string): LatLon | null {
  return LOCATIONS[id] ?? null;
}
