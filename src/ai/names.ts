/**
 * Turns the words people use for a group ("finns", "north Indian", "Morocco") into an atlas entry.
 *
 * It only ever answers with an entry whose name or alias it recognised, and says so when the match
 * was partial, because quietly answering about a different group is worse than finding nothing.
 */
import { BY_ID, ENTITIES } from '../data/index.ts';
import type { GraphEntity } from '../types/genetics.ts';

/**
 * Other words for an entry. The first id is the main one. Modern ids drop their `mod_` prefix.
 *
 * Left out on purpose, so the helper says "not in the atlas" instead of guessing: nationalities that
 * are mostly mixed or settler populations here (Mexican, Brazilian, American, Australian), and
 * caste, clan or religious names.
 */
const ALIASES: Record<string, string> = {
  // Europe
  'finn, finland, finnish': 'FINSW FINNE', 'saami, lapp, lapland': 'SAMI', karelia: 'KAREL',
  estonia: 'ESTON', lithuania: 'LITHU', latvia: 'LATVI', 'swede, sweden': 'SWEDE', norway: 'NORWE',
  'dane, denmark': 'DANIS', 'iceland, icelander': 'ICELA', england: 'ENGLI',
  'british, briton, britain, great britain, uk, united kingdom': 'ENGLI SCOTT WELSH',
  'scot, scotland': 'SCOTT', wales: 'WELSH', ireland: 'IRISH', 'celt, celtic': 'IRISH SCOTT WELSH BRETO',
  'netherlands, holland': 'DUTCH', 'german, germany': 'GERMN GERMB', 'bavarian, bavaria': 'GERMB',
  austria: 'AUSTR', switzerland: 'SWISS', 'french, france': 'FRANC GASCO', 'gascon, gascony': 'GASCO',
  brittany: 'BRETO', 'basque country, euskadi': 'BASQU', 'spanish, spaniard, spain': 'CASTI ANDAL CATAL',
  castile: 'CASTI', catalonia: 'CATAL', andalusia: 'ANDAL', portugal: 'PORTU',
  'italian, italy': 'TUSCA LOMBA CAMPA SICIL SARDI', 'northern italian, north italy': 'LOMBA',
  'southern italian, south italy': 'CAMPA', tuscany: 'TUSCA', lombardy: 'LOMBA', sicily: 'SICIL',
  sardinia: 'SARDI', malta: 'MALTA', 'czechia, czech republic': 'CZECH', 'pole, poland': 'POLIS',
  belarus: 'BELAR', ukraine: 'UKRAI', 'russian, russia': 'RUSSC RUSSN RUSSS', hungary: 'HUNGA', magyar: 'HUNGA',
  romania: 'ROMAN', bulgaria: 'BULGA', albania: 'ALBAN', 'serb, serbia, croat, croatia': 'SERBI',
  'greek, greece': 'GREEM GREEC GREEP', crete: 'GREEC', 'scandinavian, scandinavia, nordic': 'SWEDE NORWE DANIS',
  'slav, slavic, eastern european': 't2_Europe_Central_Eastern_Europe', 'balkan': 't2_Europe_Southeast_Europe',
  'european': 't1_Europe', 'western european': 't2_Europe_Western_Europe', iberian: 't2_Europe_Iberia',
  // West Asia and North Africa
  lebanon: 'LEBAN', syria: 'SYRIA', palestine: 'PALES', jordan: 'JORDA', bedouin: 'BEDOB BEDOA',
  'saudi, saudi arabia, arabian': 'NAJDI', arab: 'NAJDI SYRIA IRAQI EGYPT', 'yemen, yemeni, yemenite': 'YEMEH YEMEM',
  'iraq, iraqi': 'IRAQI', mandean: 'MANDA', 'yezidi, ezidi': 'YAZID', 'iran, iranian': 'PERSI MAZAN GILAK LURIS', luri: 'LURIS',
  'kurd, kurdish, kurdistan': 'KURDK KURDS', 'azerbaijan, azerbaijani': 'AZERI', zoroastrian: 'PARSI',
  'turk, turkish, turkey': 'TURKW TURKE', armenia: 'ARMEN', georgia: 'GEORG', caucasus: 't2_West_Asia_Caucasus_Anatolia_Caucasus', 'abkhaz, abkhazia': 'ABKHA',
  chechnya: 'CHECH', 'adyghe, adygei': 'CIRCA', levantine: 't2_West_Asia_Caucasus_Levant',
  'middle east, middle eastern, near east, near eastern, west asian': 't1_West_Asia_Caucasus',
  egypt: 'EGYPT COPTS', coptic: 'COPTS', 'sudan, sudanese': 'SUDAN', libya: 'LIBYA', tunisia: 'TUNIS',
  'berber, amazigh, moroccan, morocco': 'SOUSS RIFFI', 'algeria, algerian': 'MOZAB', touareg: 'TUARE',
  'north african': 't1_North_Africa',
  // South and Central Asia
  'pakistan, pakistani': 'PUNJA SINDH PASHT BALOC BRAHU MAKRA KALAS BURUS BALTI', punjab: 'PUNJA', sindh: 'SINDH', kashmir: 'KASHM',
  'pathan, pashto': 'PASHT', 'afghan, afghanistan': 'PASHT HAZAR TAJIK', 'balochi, baluch, balochistan': 'BALOC',
  'kalasha': 'KALAS', hunza: 'BURUS', 'india, indian':
    'HINDI GUJAR MARAT RAJAS BENGA ODIAA ASSAM KASHM TELUG TAMIL KANNA MALAY IRULA PANIY CHENC SANTH NAGAA MIZOO KHASI',
  'north india, north indian': 't2_South_Asia_North_West_India',
  'south india, south indian, dravidian': 't2_South_Asia_South_India_Dravidian_', 'south asian': 't1_South_Asia',
  gujarat: 'GUJAR', maharashtra: 'MARAT', rajasthan: 'RAJAS', 'bengal, bangladesh, bangladeshi': 'BENGA',
  'odisha, oriya': 'ODIAA', assam: 'ASSAM', 'nepal, nepalese': 'NEPAL', 'sri lanka, sri lankan, sinhala': 'SINHA',
  'telangana, andhra': 'TELUG', 'tamil nadu': 'TAMIL', 'kannada, karnataka': 'KANNA', 'kerala': 'MALAY',
  'santal, santali': 'SANTH', 'andaman islands': 'ONGEA', 'nagaland': 'NAGAA', mizoram: 'MIZOO',
  'tajik, tajikistan': 'TAJIK PAMIR', uzbekistan: 'UZBEK', turkmenistan: 'TURKM', kazakhstan: 'KAZAK',
  'kyrgyzstan, kirghiz': 'KYRGY', 'uighur, uygur': 'UYGHU', 'mongol, mongolia': 'MONGO', altai: 'ALTAI', tuva: 'TUVAN',
  'siberian': 't2_Central_Asia_Siberia_Siberia_Mongolia', 'central asian': 't2_Central_Asia_Siberia_Central_Asia',
  // East and Southeast Asia
  'han, chinese, han chinese': 'HANNO HANSO', tibet: 'TIBET', korea: 'KOREA', japan: 'JAPAN RYUKY AINUU', okinawa: 'RYUKY',
  'vietnam, viet': 'KINHV', 'thai, thailand': 'THAIC THAII', 'laotian': 'THAII', cambodia: 'KHMER',
  'burma, myanmar, bamar': 'BURMA', 'malaysia, malaysian': 'MALAYS', 'indonesia, indonesian': 'JAVAN BATAK DAYAK',
  java: 'JAVAN', borneo: 'DAYAK', 'filipino, filipina, philippines': 'TAGAL VISAY',
  'taiwan, taiwanese, taiwanese indigenous': 'AMIIN ATAYA', 'east asia, east asian': 't1_East_Southeast_Asia',
  'southeast asia, southeast asian':
    't2_East_Southeast_Asia_Mainland_Southeast_Asia t2_East_Southeast_Asia_Island_Southeast_Asia',
  // Sub-Saharan Africa
  'nigeria, nigerian': 'YORUB IGBOO HAUSA ESANN', ibo: 'IGBOO', 'gambia, gambian, mandingo, malinke': 'MANDI',
  'sierra leone': 'MENDE', 'ghana, ghanaian, ashanti, asante': 'AKANN', 'fula, fulbe': 'FULAN',
  'cameroon, cameroonian': 'CAMBA', bantu: 'CAMBA ZULUU LUHYA', pygmy: 'MBUTI BIAKA', botswana: 'TSWAN',
  'bushman, bushmen, khoisan, khoe san': 'JUHOA NAMAA', khoikhoi: 'NAMAA', 'kenya, kenyan': 'KIKUY LUHYA MAASA',
  masai: 'MAASA', 'south sudan, south sudanese, nilotic': 'DINKA NUERR', 'tanzania, tanzanian': 'HADZA SANDA',
  'ethiopia, ethiopian, habesha': 'AMHAR OROMO TIGRA', 'tigrinya, tigrayan, eritrea, eritrean': 'TIGRA',
  somalia: 'SOMAL', 'african, africa, sub saharan african': 't1_Sub_Saharan_Africa',
  'west african': 't2_Sub_Saharan_Africa_West_Africa', 'east african': 't2_Sub_Saharan_Africa_East_Africa_Horn',
  // Americas and Oceania
  'greenland, greenlander': 'INUIT',
  'native american, amerindian, american indian, indigenous american, first nations': 't1_Americas', aztec: 'NAHUA',
  mayan: 'MAYAA', 'inca, incan': 'QUECH', 'papuan, new guinea, papua new guinea': 'PAPUA', bougainville: 'NASIO',
  vanuatu: 'VANUA', 'aboriginal, aborigine, indigenous australian': 'AUSTA', fiji: 'FIJII', samoa: 'SAMOA',
  tonga: 'TONGA', 'polynesia, polynesian': 'SAMOA TONGA MAORI', 'melanesia, melanesian': 'NASIO VANUA PAPUA',
  // Ancient
  'yamna, steppe, steppe herder, steppe pastoralist': 'anc_YAM', 'beaker': 'anc_BBC', andronovo: 'anc_SIN',
  'indus, indus valley, indus valley civilization, indus valley civilisation, harappan': 'anc_IVC',
  'early european farmer, european farmer, neolithic farmer, eef': 'anc_EEF', 'anatolian farmer, anatolian neolithic': 'anc_ANF',
  'natufian': 'anc_NAT', 'levant farmer, levant neolithic farmer': 'anc_LVN', 'iranian farmer, iran farmer, zagros farmer': 'anc_IRN',
  'hunter gatherer': 'anc_WHG anc_EHG anc_CHG', 'western hunter gatherer': 'anc_WHG', 'eastern hunter gatherer': 'anc_EHG',
  'caucasus hunter gatherer': 'anc_CHG', 'jomon': 'anc_JOM', 'ancestral south indian': 'anc_AASI', beringian: 'anc_USR',
};

/** Qualifiers in brackets that say which branch of a group this is, not what it is called. */
const QUALIFIER = new Set(
  'north northern south southern east eastern west western northeast northwest southwest central mainland plain'.split(' '),
);
const FILLER = new Set(
  'the a an of and in from people person population populations group ethnic modern living dna ancestry genetic average'.split(' '),
);

/** Lower case, no accents or punctuation, no plural s, so "Sámi", "sami" and "the Samis" agree. */
export const norm = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’ʼ|]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w.length > 3 ? w.replace(/s$/, '') : w))
    .join(' ');

const KEYS = new Map<string, string[]>();
const add = (words: string, id: string) => {
  const key = norm(words);
  if (!key || QUALIFIER.has(key)) return;
  const ids = KEYS.get(key) ?? [];
  if (!ids.includes(id)) KEYS.set(key, [...ids, id]);
};
for (const [words, ids] of Object.entries(ALIASES))
  for (const w of words.split(', ')) for (const id of ids.split(' ')) add(w, BY_ID.has(id) ? id : 'mod_' + id);
for (const e of ENTITIES) {
  const [base, inner = ''] = e.name.split(/[()]/);
  for (const part of [e.name, base, ...base.split(/[/&]/), ...inner.split(/[/,]/)]) add(part, e.id);
}

export interface Match {
  entity: GraphEntity;
  /** Other entries the same words could mean. */
  others: GraphEntity[];
  /** False when only some of the words were recognised, so the caller can say so. */
  exact: boolean;
}

export function findGroup(query: string): Match | null {
  const words = norm(query).split(' ').filter((w) => w && !FILLER.has(w));
  // The longest run of words that names something wins.
  for (let len = words.length; len > 0; len--) {
    for (let i = 0; i + len <= words.length; i++) {
      const key = words.slice(i, i + len).join(' ');
      const ids = KEYS.get(key);
      if (!ids) continue;
      const entities = ids.map((id) => BY_ID.get(id)!);
      // The words left over pick the branch: "northern german" means German (northern), not (Bavarian).
      const rest = [...words.slice(0, i), ...words.slice(i + len)];
      const own = (e: GraphEntity) => rest.filter((w) => norm(e.name).split(' ').includes(w)).length;
      const score = (e: GraphEntity) => own(e) + (norm(e.name) === key ? 10 : 0);
      const [entity, ...others] = entities.sort((a, b) => score(b) - score(a));
      return { entity, others, exact: own(entity) === rest.length };
    }
  }
  return null;
}

/** Names that look like a misspelling of the query, for "did you mean". */
export function similar(query: string): string[] {
  const q = norm(query);
  const close = (w: string) => q.length > 3 && w.startsWith(q.slice(0, 3)) && Math.abs(w.length - q.length) < 3;
  return ENTITIES.filter((e) => norm(e.name).split(' ').some(close)).map((e) => e.name).slice(0, 4);
}
