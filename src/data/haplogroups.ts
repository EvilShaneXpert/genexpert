/**
 * Uniparental haplogroups, and a founder-effect reading.
 *
 * SCOPE, AND THE TWO KINDS OF ENTRY HERE. Y-DNA and mtDNA frequencies are
 * survey results: they exist for a population only where somebody sampled that
 * group and published the counts. Many groups in this atlas have been surveyed
 * directly; many have not, because they are a district, a dialect group or a
 * small community that no haplogroup study has broken out on its own.
 *
 * Both appear below, and they are NOT the same kind of claim:
 *
 *   'surveyed' -- published counts for this group. The figures are its own,
 *   rounded, since they move a few points between studies.
 *
 *   'regional' -- no study has surveyed this group by itself, so the figures
 *   are the pattern of the surrounding region, which this group is very likely
 *   to resemble but has not been shown to match. The UI says so on every one of
 *   these, because a regional pattern presented as a local result is exactly
 *   the kind of invented precision this dataset refuses elsewhere.
 *
 * Nothing here is a guess at a group known to differ from its region. Where a
 * community is endogamous enough that the regional pattern would be misleading
 * and no survey exists, it is marked regional and the note says what is unknown.
 *
 * WHAT THESE DO AND DO NOT SHOW. A haplogroup traces one line out of the
 * thousands of ancestors a person has at that depth -- father's father's
 * father, or mother's mother's mother. It can disagree sharply with the
 * autosomal ancestry shown elsewhere in this app, and when it does, neither is
 * wrong: they answer different questions. Hungarians speak a Uralic language
 * and carry almost none of the Y lineage that tracks Uralic speech elsewhere;
 * Parsis carry Iranian male lines and South Asian female ones. Those mismatches
 * are the interesting part, so the notes point them out.
 */

/** [name, approximate percent]; percent omitted where only presence is solid. */
type Entry = [string, number?];

interface Raw {
  y: Entry[];
  mt: Entry[];
  note?: string;
  refs?: string[];
  c: 'surveyed' | 'regional';
}

export interface Haplogroup {
  name: string;
  percent?: number;
}

export interface HaplogroupProfile {
  y: Haplogroup[];
  mt: Haplogroup[];
  note?: string;
  refs?: string[];
  confidence: 'surveyed' | 'regional';
}

const H: Record<string, Raw> = {
  // --- Europe --------------------------------------------------------------
  mod_IRISH: { y: [['R1b-M269', 81], ['I2', 6], ['R1a', 2]], mt: [['H', 43], ['J', 11], ['U5', 10]], c: 'surveyed' },
  mod_WELSH: { y: [['R1b-M269', 83], ['I1', 6], ['I2', 4]], mt: [['H', 45], ['U5', 9]], c: 'surveyed' },
  mod_SCOTT: { y: [['R1b-M269', 72], ['I1', 9], ['R1a', 8]], mt: [['H', 44], ['U5', 10], ['J', 10]], c: 'surveyed' },
  mod_ENGLI: { y: [['R1b-M269', 67], ['I1', 14], ['R1a', 5], ['I2', 5]], mt: [['H', 46], ['J', 11], ['U5', 9], ['T', 9]], c: 'surveyed' },
  mod_BASQU: {
    y: [['R1b-DF27', 87], ['I2', 5]], mt: [['H', 45], ['U5b', 12], ['J', 8]],
    note: 'One of the highest R1b frequencies anywhere, with elevated H1 and H3 on the maternal side. Basque is a pre-Indo-European isolate, but the Y-chromosome profile is steppe-derived like the rest of western Europe: the language survived a male lineage turnover that it did not prevent.',
    refs: ['Behar 2012', 'Olalde 2019'], c: 'surveyed',
  },
  mod_SARDI: {
    y: [['I2a1a-M26', 37], ['R1b', 22], ['G2a', 12], ['J', 10], ['E1b1b', 10]],
    mt: [['H', 38], ['K', 10], ['U5', 8], ['J', 8], ['T2', 7]],
    note: 'G2a and I2a1a-M26 are the Neolithic farmer signature, largely replaced elsewhere in Europe by steppe-derived R1b and R1a. Sardinia kept it.',
    refs: ['Chiang 2018'], c: 'surveyed',
  },
  mod_FINSW: { y: [['N1a1-Tat', 59], ['I1', 28], ['R1a', 5]], mt: [['H', 36], ['U5b', 20], ['W', 7], ['Z', 2]], note: 'A well-documented founder effect: a narrow set of lineages, and the enrichment of rare recessive alleles known as the Finnish disease heritage.', refs: ['Lappalainen 2008'], c: 'surveyed' },
  mod_FINNE: { y: [['N1a1-Tat', 64], ['I1', 22]], mt: [['H', 34], ['U5b', 22], ['W', 8]], note: 'Eastern and northern Finland is more strongly bottlenecked than the southwest, with lower diversity on both uniparental systems.', c: 'surveyed' },
  mod_SAMI: {
    y: [['N1a1-Tat', 47], ['I1', 31], ['R1a', 15]], mt: [['U5b1b1', 48], ['V', 42]],
    note: 'Around 90% of Sami maternal lines fall into just two haplogroups. That is among the most extreme maternal founder effects recorded in any human population.',
    refs: ['Tambets 2004'], c: 'surveyed',
  },
  mod_ESTON: { y: [['N1a1', 34], ['R1a', 32], ['I1', 15]], mt: [['H', 44], ['U5', 11]], c: 'surveyed' },
  mod_LITHU: { y: [['R1a', 38], ['N1a1', 37], ['I1', 6]], mt: [['H', 44], ['U5', 11]], c: 'surveyed' },
  mod_LATVI: { y: [['R1a', 40], ['N1a1', 38], ['I1', 6]], mt: [['H', 45], ['U5', 11]], c: 'surveyed' },
  mod_POLIS: { y: [['R1a-M458', 57], ['R1b', 13], ['I2', 9], ['I1', 8]], mt: [['H', 44], ['U5', 10]], c: 'surveyed' },
  mod_CZECH: { y: [['R1a', 34], ['R1b', 22], ['I1', 11], ['I2', 9]], mt: [['H', 44], ['U5', 10]], c: 'surveyed' },
  mod_ICELA: { y: [['R1b', 42], ['I1', 29], ['R1a', 24]], mt: [['H', 41], ['U5', 13], ['J', 11], ['T', 9]], note: 'Norse male settlers and a large share of Gaelic female settlers, then a thousand years of isolation and repeated population crashes. Genealogies here run back to settlement, so the founder effect is documented on paper as well as in the genome.', refs: ['Helgason 2000', 'Ebenesersdottir 2018'], c: 'surveyed' },
  mod_NORWE: { y: [['I1', 36], ['R1b', 28], ['R1a', 24]], mt: [['H', 45], ['U5', 10]], c: 'surveyed' },
  mod_SWEDE: { y: [['I1', 37], ['R1b', 26], ['R1a', 16], ['N1a1', 9]], mt: [['H', 45], ['U5', 10]], c: 'surveyed' },
  mod_DANIS: { y: [['I1', 34], ['R1b', 33], ['R1a', 15]], mt: [['H', 46], ['U5', 10]], c: 'surveyed' },
  mod_GERMN: { y: [['R1b', 40], ['I1', 20], ['R1a', 16], ['I2', 8]], mt: [['H', 45], ['U5', 10], ['J', 9]], c: 'surveyed' },
  mod_GERMB: { y: [['R1b', 43], ['I1', 16], ['R1a', 14], ['G2', 6]], mt: [['H', 45], ['U5', 9], ['J', 9]], c: 'regional' },
  mod_AUSTR: { y: [['R1b', 32], ['R1a', 19], ['I1', 13], ['I2', 10]], mt: [['H', 44], ['U5', 9]], c: 'regional' },
  mod_SWISS: { y: [['R1b', 50], ['I1', 10], ['G2', 8], ['J2', 8]], mt: [['H', 45], ['U5', 9], ['K', 8]], c: 'regional' },
  mod_DUTCH: { y: [['R1b', 54], ['I1', 16], ['R1a', 4]], mt: [['H', 45], ['U5', 10]], c: 'surveyed' },
  mod_FRANC: { y: [['R1b', 58], ['I1', 8], ['E1b1b', 7], ['G2', 6]], mt: [['H', 45], ['U5', 9], ['J', 9]], c: 'surveyed' },
  mod_GASCO: { y: [['R1b-DF27', 72], ['I2', 6], ['E1b1b', 6]], mt: [['H', 45], ['U5', 9]], c: 'regional' },
  mod_BRETO: { y: [['R1b', 76], ['I1', 7]], mt: [['H', 46], ['U5', 10]], c: 'regional' },
  mod_CASTI: { y: [['R1b', 68], ['E1b1b', 10], ['J', 8], ['I2', 5]], mt: [['H', 44], ['J', 8], ['U5', 8]], c: 'surveyed' },
  mod_CATAL: { y: [['R1b', 65], ['E1b1b', 9], ['J2', 9], ['I2', 5]], mt: [['H', 44], ['U5', 8], ['K', 7]], c: 'regional' },
  mod_ANDAL: { y: [['R1b', 62], ['E1b1b', 13], ['J', 10]], mt: [['H', 43], ['U5', 7], ['L', 4]], c: 'regional' },
  mod_PORTU: { y: [['R1b', 60], ['E1b1b', 13], ['J', 9]], mt: [['H', 44], ['U5', 8], ['L', 6]], note: 'A small but consistent share of sub-Saharan L maternal lineages, from the Atlantic slave trade and earlier North African contact.', c: 'surveyed' },
  mod_LOMBA: { y: [['R1b', 55], ['J2', 12], ['G2', 8], ['E1b1b', 8]], mt: [['H', 42], ['U5', 8], ['K', 8]], c: 'surveyed' },
  mod_TUSCA: { y: [['R1b', 45], ['J2', 18], ['E1b1b', 10], ['G2', 9]], mt: [['H', 40], ['J', 9], ['K', 7], ['U5', 7]], c: 'surveyed' },
  mod_CAMPA: { y: [['R1b', 25], ['J2', 22], ['E1b1b', 18], ['G2', 8], ['I2', 7]], mt: [['H', 38], ['J', 9], ['T2', 9], ['K', 7]], c: 'surveyed' },
  mod_SICIL: { y: [['J2', 24], ['R1b', 24], ['E1b1b', 19], ['G2', 7]], mt: [['H', 37], ['J', 10], ['T', 9]], c: 'surveyed' },
  mod_MALTA: { y: [['J2', 22], ['R1b', 21], ['E1b1b', 19], ['J1', 8]], mt: [['H', 36], ['J', 10], ['T', 9], ['U', 10]], c: 'regional' },
  mod_BELAR: { y: [['R1a', 50], ['I2a', 17], ['N1a1', 10], ['R1b', 9]], mt: [['H', 42], ['U5', 11]], c: 'surveyed' },
  mod_UKRAI: { y: [['R1a', 44], ['I2a-Din', 21], ['R1b', 8]], mt: [['H', 42], ['U5', 10]], c: 'surveyed' },
  mod_RUSSC: { y: [['R1a', 47], ['N1a1', 20], ['I2a', 11]], mt: [['H', 41], ['U5', 11], ['J', 8]], c: 'surveyed' },
  mod_RUSSN: { y: [['N1a1', 35], ['R1a', 34], ['I1', 7]], mt: [['H', 38], ['U5', 13], ['W', 6]], note: 'Northern Russians carry a markedly higher N1a1 share than central ones, from the Finno-Ugric populations assimilated across the north.', c: 'surveyed' },
  mod_RUSSS: { y: [['R1a', 43], ['I2a-Din', 17], ['N1a1', 12]], mt: [['H', 42], ['U5', 10]], c: 'regional' },
  mod_HUNGA: {
    y: [['R1a', 26], ['R1b', 20], ['I2a-Din', 19], ['E-V13', 9], ['I1', 8]], mt: [['H', 43], ['U5', 9]],
    note: 'Hungarian is Uralic, but the N1a1 lineage that tracks Uralic speech from Finland to Siberia sits near 1% here. The conquering Magyars left a language and very little of their male line: a clean case of language shift without population replacement.',
    refs: ['Post 2019'], c: 'surveyed',
  },
  mod_ROMAN: { y: [['I2a-Din', 28], ['R1a', 18], ['R1b', 16], ['E-V13', 13], ['J2', 12]], mt: [['H', 42], ['U5', 9]], c: 'surveyed' },
  mod_BULGA: { y: [['I2a-Din', 20], ['E-V13', 19], ['R1a', 18], ['J2', 11], ['R1b', 11]], mt: [['H', 41], ['J', 9]], c: 'surveyed' },
  mod_SERBI: { y: [['I2a-Din', 33], ['E-V13', 18], ['R1a', 16], ['J2', 7]], mt: [['H', 42], ['U5', 9]], c: 'surveyed' },
  mod_ALBAN: { y: [['E-V13', 24], ['R1b', 18], ['J2b', 17], ['I2a', 14], ['R1a', 9]], mt: [['H', 42], ['J', 8]], c: 'surveyed' },
  mod_GREEM: { y: [['J2', 20], ['E-V13', 19], ['R1b', 16], ['I2', 10], ['G2', 6]], mt: [['H', 40], ['J', 9], ['T', 8], ['K', 7]], c: 'surveyed' },
  mod_GREEC: { y: [['J2', 24], ['E-V13', 15], ['R1b', 14], ['G2', 9]], mt: [['H', 40], ['K', 9], ['T', 8]], c: 'regional' },
  mod_GREEP: { y: [['J2', 23], ['R1b', 16], ['G2', 12], ['E-V13', 11]], mt: [['H', 38], ['U', 13]], c: 'regional' },
  mod_KAREL: { y: [['N1a1', 45], ['R1a', 25], ['I1', 12]], mt: [['H', 38], ['U5', 14]], c: 'regional' },
  mod_KHANT: { y: [['N1a1', 60], ['N1a2', 15], ['Q', 10]], mt: [['U4', 20], ['U5', 12], ['C', 10], ['D', 8]], c: 'regional' },

  // --- West Asia & Caucasus -------------------------------------------------
  mod_LEBAN: { y: [['J2', 27], ['J1', 20], ['E1b1b', 17], ['R1b', 7], ['G', 6]], mt: [['H', 25], ['U', 12], ['R0a', 10], ['J', 9]], c: 'surveyed' },
  mod_DRUZE: { y: [['J1', 25], ['J2', 24], ['L', 8], ['R1a', 7], ['E1b1b', 7]], mt: [['H', 22], ['X', 11], ['K', 9]], note: 'Closed to converts since the eleventh century. The community carries an unusually high share of X maternal lineages, and lineages that elsewhere thinned out or disappeared.', refs: ['Shlush 2008'], c: 'surveyed' },
  mod_SAMAR: {
    y: [['J1', 60], ['E1b1b', 30]], mt: [['Few lineages, mixed']],
    note: 'Fewer than a thousand people. Every Samaritan male line traces to four patrilineages, and the community has run the tightest documented bottleneck of any surviving population, with correspondingly high rates of recessive disease.',
    refs: ['Shen 2004', 'Oefner 2013'], c: 'surveyed',
  },
  mod_PALES: { y: [['J1', 38], ['E1b1b', 20], ['J2', 17], ['R1b', 6]], mt: [['H', 21], ['U', 12], ['J', 10], ['R0a', 9]], c: 'surveyed' },
  mod_JORDA: { y: [['J1', 36], ['E1b1b', 20], ['J2', 15]], mt: [['H', 20], ['U', 11], ['R0a', 11]], c: 'regional' },
  mod_SYRIA: { y: [['J1', 33], ['J2', 21], ['E1b1b', 14], ['R1b', 9]], mt: [['H', 23], ['U', 12], ['J', 9]], c: 'regional' },
  mod_NAJDI: { y: [['J1-P58', 65], ['E1b1b', 8], ['J2', 7]], mt: [['R0a', 20], ['H', 12], ['L', 10]], c: 'surveyed' },
  mod_BEDOA: { y: [['J1-P58', 70], ['E1b1b', 7]], mt: [['R0a', 18], ['L', 14], ['H', 10]], c: 'surveyed' },
  mod_BEDOB: { y: [['J1-P58', 67]], mt: [['R0a', 17], ['L', 12]], c: 'regional' },
  mod_YEMEH: { y: [['J1-P58', 72], ['E1b1b', 9]], mt: [['L', 25], ['R0a', 17], ['H', 9]], note: 'Male lines are overwhelmingly Arabian while a quarter of maternal lines are sub-Saharan L: a strongly sex-biased history of contact across the Red Sea.', c: 'surveyed' },
  mod_YEMEM: { y: [['J1-P58', 70]], mt: [['L', 22], ['R0a', 16]], c: 'regional' },
  mod_IRAQI: { y: [['J1', 33], ['J2', 25], ['E1b1b', 10], ['R1b', 7]], mt: [['H', 20], ['U', 13], ['J', 10]], c: 'regional' },
  mod_ASSYR: { y: [['J1', 29], ['J2', 25], ['R1b', 11], ['T', 7]], mt: [['H', 20], ['U', 13]], note: 'An endogamous community whose lineage frequencies stay distinct from the surrounding Arab and Kurdish populations despite sharing the same region for millennia.', c: 'regional' },
  mod_MANDA: { y: [['J1', 30], ['J2', 25], ['E1b1b', 10]], mt: [['H', 19], ['U', 14]], note: 'A very small endogamous religious community; its lineage profile is dominated by drift as much as by origin.', c: 'regional' },
  mod_YAZID: { y: [['J2', 26], ['J1', 15], ['R1b', 14], ['G', 10]], mt: [['H', 20], ['U', 14]], c: 'regional' },
  mod_PERSI: { y: [['J2', 23], ['R1a', 16], ['J1', 10], ['G', 10], ['R1b', 8], ['L', 7]], mt: [['H', 17], ['U', 16], ['J', 9], ['M', 8]], c: 'surveyed' },
  mod_MAZAN: { y: [['J2', 22], ['R1a', 14], ['G', 12], ['J1', 10]], mt: [['H', 18], ['U', 16], ['M', 8]], c: 'regional' },
  mod_GILAK: { y: [['J2', 23], ['R1a', 13], ['G', 13], ['J1', 9]], mt: [['H', 18], ['U', 16], ['M', 8]], c: 'regional' },
  mod_LURIS: { y: [['J2', 24], ['R1a', 13], ['G', 11], ['J1', 11]], mt: [['H', 18], ['U', 15]], c: 'regional' },
  mod_KURDK: { y: [['J2', 28], ['R1b', 17], ['J1', 12], ['G', 12], ['R1a', 7]], mt: [['H', 20], ['U', 15]], c: 'surveyed' },
  mod_KURDS: { y: [['J2', 26], ['R1b', 15], ['J1', 14], ['G', 10]], mt: [['H', 20], ['U', 14]], c: 'regional' },
  mod_AZERI: { y: [['J2', 25], ['R1b', 12], ['J1', 11], ['G', 10], ['R1a', 7]], mt: [['H', 21], ['U', 15]], c: 'regional' },
  mod_PARSI: {
    y: [['J2', 30], ['R1a', 15], ['G', 12], ['L', 9]], mt: [['M', 45], ['U', 12], ['R', 10]],
    note: 'Male lines are Iranian; around 60% of maternal lines are South Asian. A small group of men migrated, married locally, and kept their religion and patrilineal identity. The autosomal ancestry sits between the two, and neither uniparental system shows that on its own.',
    refs: ['Chaubey 2017'], c: 'surveyed',
  },
  mod_TURKW: {
    y: [['J2', 24], ['R1b', 16], ['E1b1b', 11], ['G', 11], ['J1', 9], ['R1a', 7]],
    mt: [['H', 25], ['U', 15], ['J', 9], ['K', 7]],
    note: 'Turkish is a Turkic language, but Central Asian male lineages run at roughly a tenth of the total. Anatolia was linguistically Turkified without being demographically replaced.',
    refs: ['Cinnioglu 2004'], c: 'surveyed',
  },
  mod_TURKE: { y: [['J2', 22], ['R1b', 19], ['G', 13], ['J1', 11]], mt: [['H', 24], ['U', 15]], c: 'regional' },
  mod_ARMEN: { y: [['R1b-Z2103', 30], ['J2', 22], ['G2', 11], ['J1', 11], ['E1b1b', 6]], mt: [['H', 25], ['U', 15], ['K', 8]], c: 'surveyed' },
  mod_GEORG: { y: [['G2a', 30], ['J2', 27], ['J1', 10], ['R1b', 10]], mt: [['H', 26], ['U', 14], ['X', 6]], c: 'surveyed' },
  mod_ABKHA: { y: [['G2a', 30], ['J2', 25], ['R1a', 8]], mt: [['H', 25], ['U', 13]], c: 'regional' },
  mod_CHECH: { y: [['J2a', 57], ['J1', 21], ['G2', 6]], mt: [['H', 24], ['U', 14]], note: 'One of the highest J2a frequencies recorded anywhere, and a sharp illustration of how structured the Caucasus is: neighbouring valleys differ more than countries do elsewhere.', c: 'surveyed' },
  mod_CIRCA: { y: [['G2a', 60], ['J2', 12]], mt: [['H', 25], ['U', 13]], c: 'surveyed' },
  mod_AVARD: { y: [['J1', 60], ['J2', 10]], mt: [['H', 22], ['U', 15]], c: 'surveyed' },
  mod_LEZGI: { y: [['J1', 44], ['J2', 14], ['R1b', 10]], mt: [['H', 23], ['U', 14]], c: 'surveyed' },

  // --- Africa ---------------------------------------------------------------
  mod_RIFFI: { y: [['E-M81', 75], ['J1', 8], ['E-M78', 6]], mt: [['H', 25], ['U6', 12], ['L', 12], ['M1', 6]], c: 'surveyed' },
  mod_SOUSS: { y: [['E-M81', 80], ['J1', 6]], mt: [['H', 22], ['L', 18], ['U6', 13]], c: 'surveyed' },
  mod_MOZAB: { y: [['E-M81', 87]], mt: [['L', 20], ['H', 18], ['U6', 18]], note: 'A long-isolated Amazigh oasis community with one of the highest single-haplogroup frequencies on the continent.', c: 'surveyed' },
  mod_TUNIS: { y: [['E-M81', 60], ['J1', 15], ['E-M78', 8]], mt: [['H', 25], ['L', 15], ['U6', 8]], c: 'surveyed' },
  mod_LIBYA: { y: [['E-M81', 45], ['J1', 20], ['E-M78', 10]], mt: [['H', 22], ['L', 20], ['U6', 7]], c: 'regional' },
  mod_TUARE: { y: [['E-M81', 80]], mt: [['L', 45], ['H1', 25], ['V', 10]], note: 'Male lines are almost entirely Amazigh while nearly half of maternal lines are sub-Saharan: the Tuareg carried their patrilineal identity south across the Sahara.', c: 'surveyed' },
  mod_EGYPT: { y: [['J1', 20], ['E-M78', 19], ['E-M81', 10], ['J2', 9], ['E-M123', 6]], mt: [['L', 25], ['H', 15], ['R0a', 9], ['M1', 6]], c: 'surveyed' },
  mod_COPTS: { y: [['J1', 20], ['E-M78', 20], ['J2', 10]], mt: [['L', 20], ['H', 15], ['M1', 7]], c: 'regional' },
  mod_SUDAN: { y: [['J1', 35], ['A3b2', 15], ['E-M78', 12], ['B', 10]], mt: [['L', 75], ['M1', 6], ['R0a', 5]], c: 'regional' },
  mod_YORUB: { y: [['E1b1a-M2', 88], ['B', 6]], mt: [['L1b', 20], ['L2a', 20], ['L3e', 18]], c: 'surveyed' },
  mod_IGBOO: { y: [['E1b1a-M2', 89], ['B', 5]], mt: [['L2a', 22], ['L3', 20], ['L1b', 18]], c: 'surveyed' },
  mod_ESANN: { y: [['E1b1a-M2', 88]], mt: [['L2a', 22], ['L1b', 17]], c: 'regional' },
  mod_MANDI: { y: [['E1b1a-M2', 85], ['A', 5]], mt: [['L2a', 25], ['L3', 20], ['L1b', 15]], c: 'surveyed' },
  mod_MENDE: { y: [['E1b1a-M2', 86]], mt: [['L2a', 24], ['L3', 20], ['L1b', 14]], c: 'surveyed' },
  mod_AKANN: { y: [['E1b1a-M2', 85]], mt: [['L2', 22], ['L1b', 20], ['L3', 20]], c: 'regional' },
  mod_HAUSA: { y: [['E1b1a-M2', 60], ['R1b-V88', 15], ['E-M78', 8]], mt: [['L3', 30], ['L2', 25], ['L1', 12]], c: 'regional' },
  mod_FULAN: { y: [['E1b1a-M2', 50], ['R1b-V88', 25], ['E-M78', 8]], mt: [['L3', 30], ['L2', 22], ['H', 6], ['U5', 4]], note: 'R1b-V88 is a West Eurasian branch of R1b that reached the Sahel thousands of years ago and is now found almost nowhere else. A trace of Eurasian maternal lineages accompanies it.', c: 'surveyed' },
  mod_CAMBA: { y: [['E1b1a-M2', 80], ['B', 8]], mt: [['L2a', 25], ['L3', 20], ['L1c', 15]], c: 'surveyed' },
  mod_MBUTI: { y: [['B2b', 60], ['E1b1a', 20]], mt: [['L1c', 45], ['L0a', 25], ['L2a', 12]], note: 'B2b and L1c are among the deepest-branching lineages outside the Khoe-San, consistent with a very old separation from neighbouring farming populations.', c: 'surveyed' },
  mod_BIAKA: { y: [['B2b', 65], ['E1b1a', 18]], mt: [['L1c', 55], ['L0a', 12]], c: 'surveyed' },
  mod_ZULUU: { y: [['E1b1a-M2', 80], ['A', 6], ['B', 5]], mt: [['L2a', 25], ['L3e', 20], ['L0d', 8]], c: 'surveyed' },
  mod_XHOSA: { y: [['E1b1a-M2', 76], ['A', 8], ['B', 6]], mt: [['L2a', 22], ['L3e', 18], ['L0d', 16]], note: 'The elevated L0d share, and the click consonants in the language, both record the absorption of Khoe-San women into an incoming Bantu-speaking population.', c: 'surveyed' },
  mod_SOTHO: { y: [['E1b1a-M2', 78], ['A', 7]], mt: [['L2a', 24], ['L0d', 10]], c: 'regional' },
  mod_TSWAN: { y: [['E1b1a-M2', 76], ['A', 8]], mt: [['L2a', 23], ['L0d', 11]], c: 'regional' },
  mod_HERER: { y: [['E1b1a-M2', 80]], mt: [['L3', 25], ['L2a', 20], ['L0d', 7]], c: 'regional' },
  mod_JUHOA: {
    y: [['A2', 40], ['A3b', 25], ['B2b', 25]], mt: [['L0d', 70], ['L0k', 20]],
    note: 'L0 is the first branch to split from every other human maternal lineage, and L0d is its deepest sub-branch. These are the oldest surviving lineages known in our species.',
    refs: ['Barbieri 2014'], c: 'surveyed',
  },
  mod_NAMAA: { y: [['E1b1a', 30], ['A2', 25], ['A3b', 15], ['B2b', 10]], mt: [['L0d', 60], ['L0k', 10], ['L2', 10]], c: 'surveyed' },
  mod_HADZA: { y: [['B2b', 50], ['E1b1a', 25], ['A3b', 10]], mt: [['L2', 25], ['L3', 25], ['L0d', 15], ['L4', 15]], note: 'The Hadza language has clicks, but the Hadza are not close to the Khoe-San on any genetic measure. The clicks are an old areal feature, not evidence of recent shared ancestry.', c: 'surveyed' },
  mod_SANDA: { y: [['E1b1a', 35], ['B2b', 25], ['A3b', 10]], mt: [['L2', 25], ['L3', 25], ['L0', 12]], c: 'regional' },
  mod_SOMAL: { y: [['E-V32', 75], ['T', 10], ['J1', 7]], mt: [['L3', 25], ['L0a', 15], ['M1', 12], ['N1a', 8]], note: 'E-V32 reaches three-quarters of male lines, one of the sharpest patrilineal concentrations in Africa, while maternal lines stay diverse. A small number of men contributed disproportionately.', c: 'surveyed' },
  mod_OROMO: { y: [['E-V32', 35], ['E-M78', 20], ['J1', 12], ['A3b2', 7]], mt: [['L3', 28], ['L0a', 15], ['M1', 8]], c: 'surveyed' },
  mod_AMHAR: { y: [['E-M78', 35], ['J1', 30], ['A3b2', 8], ['E-V32', 7]], mt: [['L3', 25], ['L0a', 14], ['M1', 10], ['N1a', 7]], c: 'surveyed' },
  mod_TIGRA: { y: [['E-M78', 33], ['J1', 32], ['A3b2', 7]], mt: [['L3', 25], ['L0a', 13], ['M1', 10]], c: 'regional' },
  mod_AFARR: { y: [['E-V32', 40], ['E-M78', 18], ['J1', 15]], mt: [['L3', 28], ['L0a', 12], ['M1', 10]], c: 'regional' },
  mod_DINKA: { y: [['A3b2', 60], ['B2a', 20], ['E1b1a', 10]], mt: [['L3', 30], ['L0a', 20], ['L2a', 20], ['L5', 6]], note: 'A3b2 is largely confined to Nilotic-speaking populations and is one of the deepest branches of the Y tree outside the Khoe-San lineages.', c: 'surveyed' },
  mod_NUERR: { y: [['A3b2', 58], ['B2a', 22]], mt: [['L3', 30], ['L0a', 19], ['L2a', 18]], c: 'regional' },
  mod_MAASA: { y: [['E1b1a', 35], ['A3b2', 25], ['B2a', 15], ['E-M78', 12]], mt: [['L3', 30], ['L0a', 18], ['L2a', 18]], c: 'surveyed' },
  mod_KIKUY: { y: [['E1b1a-M2', 75], ['A3b2', 6]], mt: [['L3', 28], ['L2a', 22], ['L0a', 18]], c: 'surveyed' },
  mod_LUHYA: { y: [['E1b1a-M2', 74], ['B', 7]], mt: [['L3', 27], ['L2a', 23], ['L0a', 17]], c: 'surveyed' },

  // --- South Asia -----------------------------------------------------------
  mod_PUNJA: { y: [['R1a-Z93', 40], ['L', 12], ['R2', 10], ['J2', 10], ['H', 9]], mt: [['M', 55], ['U2', 9], ['R5', 6], ['U7', 5]], note: 'A split history: the Y side carries a large steppe-derived R1a share, while over half of maternal lines belong to M, which is indigenous to South Asia and tens of thousands of years older there.', c: 'surveyed' },
  mod_SINDH: { y: [['R1a', 28], ['L', 18], ['R2', 12], ['J2', 10], ['H', 10]], mt: [['M', 58], ['U2', 8], ['R5', 6]], c: 'regional' },
  mod_KASHM: { y: [['R1a', 35], ['J2', 12], ['L', 12], ['R2', 9]], mt: [['M', 50], ['U', 14], ['U7', 7]], c: 'regional' },
  mod_PASHT: { y: [['R1a-Z2125', 47], ['L', 10], ['G', 8], ['J2', 8], ['Q', 5]], mt: [['M', 40], ['U', 18], ['H', 8]], c: 'surveyed' },
  mod_BALOC: { y: [['L', 20], ['R1a', 20], ['J2', 14], ['R2', 10], ['E', 6]], mt: [['M', 45], ['U', 17], ['H', 8]], c: 'regional' },
  mod_BRAHU: { y: [['L', 22], ['R1a', 20], ['J2', 14], ['R2', 10]], mt: [['M', 48], ['U', 16]], c: 'regional' },
  mod_MAKRA: { y: [['L', 18], ['R1a', 15], ['J2', 12], ['E1b1a', 10]], mt: [['M', 40], ['L', 20], ['U', 14]], note: 'A fifth of maternal lines are sub-Saharan L, from the Indian Ocean slave trade along the Makran coast.', c: 'surveyed' },
  mod_KALAS: {
    y: [['L1a', 25], ['R1a', 18], ['G', 18], ['H', 10], ['J2', 9]], mt: [['M', 25], ['U4', 15], ['U2', 12], ['R0', 10]],
    note: 'A few thousand people in isolated Hindu Kush valleys. Lineage frequencies are unlike any neighbour and diversity is very low on both systems: one of the most strongly bottlenecked populations in Eurasia.',
    refs: ['Ayub 2015'], c: 'surveyed',
  },
  mod_BURUS: { y: [['R1a', 25], ['R2', 14], ['L', 12], ['J2', 10], ['H', 8]], mt: [['M', 35], ['U', 18], ['R', 12]], c: 'regional' },
  mod_BALTI: { y: [['R1a', 20], ['L', 14], ['O', 12], ['D', 10], ['J2', 8]], mt: [['M', 40], ['D', 10], ['U', 12]], c: 'regional' },
  mod_HINDI: { y: [['R1a', 30], ['H', 22], ['R2', 11], ['J2', 8], ['L', 8]], mt: [['M', 62], ['R5', 7], ['U2', 7]], c: 'surveyed' },
  mod_GUJAR: { y: [['H', 22], ['R1a', 22], ['J2', 12], ['L', 10], ['R2', 9]], mt: [['M', 60], ['U2', 7], ['R5', 6]], c: 'surveyed' },
  mod_MARAT: { y: [['H', 25], ['R1a', 20], ['L', 12], ['J2', 10]], mt: [['M', 63], ['R5', 7]], c: 'regional' },
  mod_RAJAS: { y: [['R1a', 28], ['H', 22], ['J2', 11], ['R2', 10]], mt: [['M', 60], ['U2', 8]], c: 'regional' },
  mod_BENGA: { y: [['R1a', 18], ['H', 18], ['O2a-M95', 12], ['R2', 10], ['J2', 8]], mt: [['M', 65], ['R', 10]], c: 'surveyed' },
  mod_ODIAA: { y: [['H', 25], ['O2a-M95', 14], ['R1a', 14], ['R2', 10]], mt: [['M', 68], ['R5', 6]], c: 'regional' },
  mod_ASSAM: { y: [['O2a-M95', 25], ['R1a', 14], ['H', 14], ['O1b', 10]], mt: [['M', 65], ['B', 6]], c: 'regional' },
  mod_NEPAL: { y: [['R1a', 25], ['H', 18], ['O2a', 12], ['J2', 8]], mt: [['M', 55], ['A', 7], ['D', 6]], c: 'regional' },
  mod_NEWAR: { y: [['O2a', 25], ['R1a', 15], ['H', 12], ['D', 8]], mt: [['M', 55], ['A', 9], ['D', 8]], c: 'regional' },
  mod_SINHA: { y: [['R1a', 23], ['H', 20], ['L', 16], ['R2', 10], ['J2', 8]], mt: [['M', 65], ['R', 9]], c: 'surveyed' },
  mod_TELUG: { y: [['H', 27], ['L', 16], ['R1a', 15], ['R2', 10], ['J2', 8]], mt: [['M', 68], ['R5', 7], ['U2', 5]], c: 'surveyed' },
  mod_TAMIL: { y: [['H', 28], ['L', 17], ['R1a', 13], ['R2', 10]], mt: [['M', 70], ['R5', 7]], c: 'surveyed' },
  mod_KANNA: { y: [['H', 27], ['L', 16], ['R1a', 14], ['J2', 8]], mt: [['M', 68], ['R5', 6]], c: 'regional' },
  mod_MALAY: { y: [['H', 25], ['L', 18], ['R1a', 12], ['J2', 9]], mt: [['M', 68], ['R', 8]], c: 'regional' },
  mod_IRULA: { y: [['H', 45], ['L', 12], ['R1a', 5]], mt: [['M', 85], ['R', 6]], note: 'Very high H and M with low diversity on both systems: a small tribal population with long endogamy.', c: 'regional' },
  mod_PANIY: { y: [['H', 48], ['L', 10]], mt: [['M', 88]], c: 'regional' },
  mod_CHENC: { y: [['H', 45], ['L', 12]], mt: [['M', 85]], c: 'regional' },
  mod_SANTH: { y: [['O2a-M95', 60], ['H', 15], ['R1a', 5]], mt: [['M', 80], ['R', 6]], note: 'O2a-M95 arrived with Austroasiatic-speaking groups from Southeast Asia, but maternal lines are overwhelmingly indigenous Indian M: incoming men, local women.', refs: ['Chaubey 2011'], c: 'surveyed' },
  mod_KHASI: { y: [['O2a-M95', 65], ['O1b', 8]], mt: [['M', 70], ['B', 8], ['R', 7]], c: 'surveyed' },
  mod_NAGAA: { y: [['O2a-M95', 40], ['O1b', 20], ['O2', 15]], mt: [['M', 70], ['B', 8], ['A', 6]], c: 'regional' },
  mod_MIZOO: { y: [['O2a-M95', 38], ['O1b', 22], ['O2', 16]], mt: [['M', 68], ['B', 9]], c: 'regional' },
  mod_ONGEA: {
    y: [['D-M174', 100]], mt: [['M31', 55], ['M32', 45]],
    note: 'Both uniparental systems are unique to the Andamans. The Onge carry a D branch and M sub-branches found in no other population, the signature of roughly 25,000 years of isolation on the islands.',
    refs: ['Thangaraj 2005'], c: 'surveyed',
  },

  // --- Central & North Asia -------------------------------------------------
  mod_TAJIK: { y: [['R1a', 30], ['J2', 18], ['L', 10], ['G', 8], ['R1b', 7]], mt: [['U', 20], ['M', 20], ['H', 17], ['D', 7]], c: 'surveyed' },
  mod_PAMIR: { y: [['R1a', 35], ['J2', 15], ['L', 10]], mt: [['U', 20], ['M', 18], ['H', 16]], c: 'regional' },
  mod_UZBEK: { y: [['R1a', 25], ['C2', 13], ['J2', 12], ['R1b', 9], ['O', 5]], mt: [['U', 16], ['H', 15], ['M', 14], ['D', 12]], c: 'surveyed' },
  mod_TURKM: { y: [['Q', 35], ['R1a', 17], ['J2', 12], ['R1b', 7]], mt: [['H', 15], ['U', 15], ['D', 10]], c: 'regional' },
  mod_KAZAK: { y: [['C2-M217', 65], ['O', 9], ['R1a', 7], ['N', 5]], mt: [['D', 20], ['C', 14], ['H', 10], ['A', 8]], note: 'C2 dominance across the Kazakh tribes reflects the Mongol-era expansions, which left a very narrow male legacy over an enormous area.', c: 'surveyed' },
  mod_KYRGY: { y: [['R1a-Z93', 63], ['C2', 12]], mt: [['D', 18], ['C', 12], ['H', 12], ['U', 9]], note: 'Among the highest R1a frequencies recorded anywhere, from a founder effect rather than from closeness to the South Asian or eastern European populations that also carry it.', c: 'surveyed' },
  mod_HAZAR: { y: [['C2-M217', 35], ['R1a', 10], ['J2', 9], ['L', 7]], mt: [['M', 20], ['D', 15], ['U', 12], ['H', 8]], note: 'A clear Mongol patrilineal signal on a largely Iranian-speaking and partly South Asian maternal background.', c: 'surveyed' },
  mod_UYGHU: { y: [['R1a', 25], ['O', 12], ['C2', 10], ['J2', 10], ['R1b', 10], ['N', 6]], mt: [['M', 15], ['D', 15], ['H', 12], ['U', 10], ['B', 7]], note: 'About evenly split between western and eastern lineages on both systems, which is unusual: most admixed populations are lopsided one way or the other.', c: 'surveyed' },
  mod_MONGO: { y: [['C2-M217', 52], ['O2', 15], ['N', 10], ['R1a', 5]], mt: [['D4', 25], ['C', 12], ['A', 9], ['G', 8]], c: 'surveyed' },
  mod_BURYA: { y: [['C2-M217', 70], ['N', 15]], mt: [['D', 25], ['C', 12], ['G', 10], ['A', 8]], c: 'surveyed' },
  mod_ALTAI: { y: [['R1a', 45], ['Q', 15], ['C2', 12], ['N', 10]], mt: [['D', 18], ['C', 12], ['U', 12], ['H', 9]], c: 'surveyed' },
  mod_TUVAN: { y: [['N', 25], ['C2', 20], ['Q', 18], ['R1a', 12]], mt: [['D', 22], ['C', 14], ['A', 9], ['G', 8]], c: 'regional' },
  mod_YAKUT: {
    y: [['N1a1', 88], ['C2', 8]], mt: [['D', 35], ['C', 20], ['A', 8]],
    note: 'Nearly nine in ten Yakut men carry one Y haplogroup, and much of that traces to a single founding lineage a few centuries old. One of the most extreme male founder effects documented anywhere.',
    refs: ['Zlojutro 2009'], c: 'surveyed',
  },
  mod_EVENK: { y: [['C2-M217', 60], ['N1a1', 20]], mt: [['C', 25], ['D', 25], ['G', 10], ['A', 7]], c: 'surveyed' },
  mod_CHUKC: { y: [['C2', 40], ['Q', 35], ['N', 10]], mt: [['A', 25], ['C', 20], ['D', 20], ['G', 20]], c: 'surveyed' },
  mod_NGANA: { y: [['N1a1', 92]], mt: [['C', 30], ['D', 30], ['A', 10]], note: 'Almost total fixation of a single Y haplogroup in a population of a few hundred: the clearest case of drift at the extreme in northern Eurasia.', c: 'surveyed' },

  // --- East Asia ------------------------------------------------------------
  mod_HANNO: { y: [['O2-M122', 58], ['O1b', 12], ['C2', 10], ['N', 6], ['Q', 4]], mt: [['D4', 25], ['B4', 12], ['F', 10], ['A', 8], ['M7', 7]], c: 'surveyed' },
  mod_HANSO: { y: [['O2-M122', 55], ['O1b', 20], ['O1a', 8], ['C2', 5]], mt: [['B4', 16], ['D4', 15], ['M7', 14], ['F', 14]], c: 'surveyed' },
  mod_HAKKA: { y: [['O2-M122', 57], ['O1b', 18], ['O1a', 7]], mt: [['D4', 16], ['B4', 15], ['M7', 14], ['F', 13]], c: 'regional' },
  mod_HOKKI: { y: [['O2-M122', 54], ['O1b', 19], ['O1a', 10]], mt: [['B4', 17], ['M7', 15], ['F', 14]], c: 'regional' },
  mod_KOREA: { y: [['O2-M122', 44], ['O1b2', 30], ['C2', 12], ['N', 4], ['D1', 3]], mt: [['D4', 25], ['B4', 10], ['A', 8], ['M7', 7], ['G', 7]], c: 'surveyed' },
  mod_JAPAN: {
    y: [['D1a2a-M55', 35], ['O1b2', 32], ['O2', 20], ['C1a1', 5]],
    mt: [['D4', 34], ['B4', 10], ['M7a', 7], ['G', 7], ['N9b', 2]],
    note: 'D1a2a, M7a and N9b are the Jomon inheritance; O1b2 and most of D4 arrived with Yayoi migration from the continent. Japan carries both, in proportions that vary by region.',
    refs: ['Hammer 2006'], c: 'surveyed',
  },
  mod_RYUKY: { y: [['D1a2a-M55', 56], ['O1b2', 20], ['O2', 15]], mt: [['M7a', 26], ['D4', 25], ['B4', 10]], note: 'A higher Jomon share than mainland Japan on both systems, as Yayoi migration reached the Ryukyus later and more thinly.', c: 'surveyed' },
  mod_AINUU: {
    y: [['D1a2a-M55', 88], ['C2', 10]], mt: [['Y1', 20], ['M7a', 16], ['D4', 15], ['N9b', 10], ['G1', 8]],
    note: 'The highest D1a2a frequency anywhere, and the only population where Y1 and N9b are common. The Ainu are the closest living population to the Jomon on every measure.',
    refs: ['Tajima 2004'], c: 'surveyed',
  },
  mod_TIBET: { y: [['D1a1', 40], ['O2a', 35], ['N', 5]], mt: [['M', 20], ['M9a1a1c1b', 20], ['D4', 15], ['A', 12]], note: 'M9a1a1c1b is effectively confined to the Tibetan plateau. The EPAS1 high-altitude variant came from Denisovans, but that is autosomal and is carried by neither uniparental lineage.', c: 'surveyed' },
  mod_SHERP: { y: [['D1a1', 35], ['O2a', 30]], mt: [['A4', 20], ['M9a1a1c1b', 18], ['D4', 15]], c: 'surveyed' },
  mod_MIAOH: { y: [['O2a1', 40], ['O1b', 25], ['O1a', 8]], mt: [['B4', 18], ['M7', 16], ['F', 14]], c: 'regional' },
  mod_SHEEE: { y: [['O1b', 35], ['O2', 35], ['O1a', 10]], mt: [['B4', 17], ['M7', 15], ['F', 13]], c: 'regional' },

  // --- Southeast Asia -------------------------------------------------------
  mod_KINHV: { y: [['O1b1a-M95', 40], ['O2-M122', 30], ['O1a', 6]], mt: [['B4', 16], ['F1', 16], ['M7b', 12], ['R9', 8]], c: 'surveyed' },
  mod_THAIC: { y: [['O1b1a-M95', 45], ['O2', 25], ['O1a', 6]], mt: [['F1', 16], ['B5a', 14], ['M7', 12], ['B4', 10]], c: 'surveyed' },
  mod_THAII: { y: [['O1b1a-M95', 48], ['O2', 22]], mt: [['B5a', 15], ['F1', 15], ['M7', 12]], c: 'regional' },
  mod_KHMER: { y: [['O1b1a-M95', 45], ['O2', 22], ['O1a', 5]], mt: [['F1', 15], ['B5a', 14], ['M7', 13]], c: 'surveyed' },
  mod_BURMA: { y: [['O2-M122', 35], ['O1b', 18], ['D', 8], ['R1a', 5]], mt: [['M', 40], ['F1', 12], ['B4', 10]], c: 'regional' },
  mod_MALAYS: { y: [['O1b-M95', 35], ['O2', 25], ['O1a', 12], ['K', 6]], mt: [['B4', 14], ['F1', 14], ['M7', 12], ['N', 8]], c: 'surveyed' },
  mod_JAVAN: { y: [['O1a', 25], ['O1b', 25], ['O2', 20], ['C', 6]], mt: [['B4', 16], ['F1', 13], ['M7', 12], ['Y', 6]], c: 'surveyed' },
  mod_BATAK: { y: [['O1a', 28], ['O1b', 22], ['O2', 20]], mt: [['B4', 18], ['F1', 13], ['M7', 11]], c: 'regional' },
  mod_DAYAK: { y: [['O1a', 30], ['O1b', 25], ['O2', 18]], mt: [['B4', 18], ['F1', 14], ['M7', 10]], c: 'regional' },
  mod_TAGAL: { y: [['O1a-M119', 35], ['O2', 25], ['O1b', 15], ['K', 5]], mt: [['B4a1a', 20], ['E', 14], ['F1', 12], ['M7', 10]], c: 'surveyed' },
  mod_VISAY: { y: [['O1a-M119', 34], ['O2', 24], ['O1b', 16]], mt: [['B4a1a', 20], ['E', 15], ['M7', 10]], c: 'regional' },
  mod_IGORO: { y: [['O1a-M119', 50], ['O2', 20]], mt: [['B4a1a', 25], ['E', 15], ['M7', 8]], c: 'regional' },
  mod_AETAA: { y: [['K2b', 35], ['O1a', 20], ['O2', 15], ['C', 10]], mt: [['M', 40], ['B4', 12], ['E', 10]], note: 'Philippine Negrito groups carry deep K2b male lineages alongside Austronesian ones absorbed later. Their ancestry is distinct from both the Andamanese and the Papuans despite superficial similarities.', c: 'regional' },
  mod_AMIIN: { y: [['O1a-M119', 88], ['O2', 8]], mt: [['B4a1a', 25], ['F', 15], ['E', 12], ['M7', 10]], note: 'Taiwanese Indigenous groups sit at the root of the Austronesian expansion. B4a1a here is the ancestor of the Polynesian motif carried across the Pacific.', refs: ['Trejaut 2005'], c: 'surveyed' },
  mod_ATAYA: { y: [['O1a-M119', 85], ['O2', 10]], mt: [['B4a1a', 22], ['F', 16], ['E', 10]], c: 'surveyed' },

  // --- Oceania --------------------------------------------------------------
  mod_PAPUA: {
    y: [['M-P256', 45], ['S-M230', 30], ['C2', 10], ['K2b', 8]], mt: [['Q', 35], ['P', 30], ['M27', 10], ['M28', 10]],
    note: 'M and S on the Y side, P and Q on the maternal, are found essentially only in New Guinea and nearby islands. They have been diverging there since Sahul was settled around 50,000 years ago.',
    refs: ['Kayser 2003'], c: 'surveyed',
  },
  mod_NASIO: { y: [['M-P256', 40], ['S-M230', 30], ['C2', 10]], mt: [['Q', 40], ['P', 25], ['M28', 12]], c: 'surveyed' },
  mod_VANUA: { y: [['O1a', 25], ['M-P256', 25], ['C2a1', 20], ['S', 10]], mt: [['B4a1a1', 55], ['P', 15], ['Q', 12]], note: 'Male lines are largely Papuan while most maternal lines are Austronesian: Lapita voyagers brought women into, and took men from, populations already in the region.', refs: ['Lipson 2018'], c: 'surveyed' },
  mod_AUSTA: {
    y: [['C1b2b-M347', 55], ['K2b1-M526', 30]], mt: [['S', 25], ['O', 20], ['P', 20], ['M42a', 15]],
    note: 'Every one of these lineages is confined to Australia. They have been separate from everyone else since the first settlement of Sahul, and are among the deepest branches outside Africa.',
    refs: ['Nagle 2016'], c: 'surveyed',
  },
  mod_FIJII: { y: [['C2a1', 30], ['M-P256', 25], ['O1a', 20], ['S', 10]], mt: [['B4a1a1', 60], ['Q', 15], ['P', 10]], c: 'surveyed' },
  mod_SAMOA: {
    y: [['C2a1-P33', 50], ['O1a', 25], ['M', 10]], mt: [['B4a1a1a', 93]],
    note: 'The Polynesian motif: over nine in ten maternal lines are a single sub-branch of B4a1a1. A handful of women founded the population that settled the eastern Pacific, and the signature is the same from Samoa to Rapa Nui.',
    refs: ['Kayser 2006'], c: 'surveyed',
  },
  mod_TONGA: { y: [['C2a1-P33', 50], ['O1a', 25], ['M', 10]], mt: [['B4a1a1a', 94]], c: 'surveyed' },
  mod_MAORI: { y: [['C2a1-P33', 45], ['O1a', 25], ['M', 10]], mt: [['B4a1a1a', 90]], c: 'surveyed' },

  // --- Americas -------------------------------------------------------------
  mod_INUIT: { y: [['Q-M3', 60], ['Q-NWT', 20], ['C2b', 10]], mt: [['A2a', 55], ['A2b', 25], ['D4b1', 10]], note: 'A2a and A2b mark the Thule expansion of around 1,000 years ago, which replaced the earlier Dorset population rather than mixing with it.', c: 'surveyed' },
  mod_YUPIK: { y: [['Q-M3', 60], ['C2b', 12]], mt: [['A2a', 50], ['A2b', 20], ['D2', 12]], c: 'surveyed' },
  mod_ATHAB: { y: [['Q-M3', 70], ['C2b', 15]], mt: [['A2', 45], ['D2a', 15], ['B2', 10], ['C1', 10]], c: 'surveyed' },
  mod_CREEE: { y: [['Q-M3', 75], ['C2b', 10]], mt: [['A2', 40], ['C1', 25], ['X2a', 12], ['B2', 10]], note: 'X2a is confined to North America and is one of the five founding maternal lineages of the Americas. Its closest relatives are in West Eurasia, which caused decades of argument before ancient DNA settled it as part of the original Beringian founding population.', c: 'surveyed' },
  mod_PIMAA: { y: [['Q-M3', 90]], mt: [['B2', 45], ['C1', 30], ['A2', 15]], c: 'surveyed' },
  mod_NAHUA: { y: [['Q-M3', 88]], mt: [['A2', 50], ['B2', 22], ['C1', 18], ['D1', 8]], c: 'surveyed' },
  mod_ZAPOT: { y: [['Q-M3', 90]], mt: [['A2', 52], ['B2', 20], ['C1', 18]], c: 'regional' },
  mod_MAYAA: { y: [['Q-M3', 90]], mt: [['A2', 51], ['B2', 20], ['C1', 19], ['D1', 8]], c: 'surveyed' },
  mod_QUECH: { y: [['Q-M3', 95]], mt: [['B2', 40], ['C1', 25], ['A2', 20], ['D1', 13]], c: 'surveyed' },
  mod_AYMAR: { y: [['Q-M3', 95]], mt: [['B2', 42], ['C1', 25], ['A2', 18], ['D1', 13]], c: 'surveyed' },
  mod_MAPUC: { y: [['Q-M3', 88]], mt: [['C1', 35], ['D1', 30], ['B2', 20], ['A2', 10]], c: 'surveyed' },
  mod_KARIT: { y: [['Q-M3', 100]], mt: [['C1', 50], ['D1', 50]], note: 'A single Y haplogroup and two maternal ones in the whole population. Amazonian groups like the Karitiana and Surui went through severe bottlenecks and carry the lowest genetic diversity recorded in any human population.', c: 'surveyed' },
  mod_SURUI: { y: [['Q-M3', 100]], mt: [['D1', 60], ['C1', 40]], c: 'surveyed' },
};

const expand = (e: Entry[]): Haplogroup[] => e.map(([name, percent]) => ({ name, percent }));

export function haplogroupsOf(id: string): HaplogroupProfile | null {
  const raw = H[id];
  if (!raw) return null;
  return { y: expand(raw.y), mt: expand(raw.mt), note: raw.note, refs: raw.refs, confidence: raw.c };
}

export const HAPLOGROUP_COVERAGE = Object.keys(H).length;

/** How many entries are real surveys rather than the regional pattern. */
export const HAPLOGROUP_SURVEYED = Object.values(H).filter((r) => r.c === 'surveyed').length;

// ------------------------------------------------------- founder-effect bands

export interface Bottleneck {
  /** 0..1: where this population's drift sits against every modern one. */
  percentile: number;
  band: 'minimal' | 'moderate' | 'marked' | 'strong' | 'extreme';
  label: string;
  blurb: string;
}

/**
 * Bands are cut on the drift distribution of the modern populations here, not
 * on an external standard: roughly the 30th, 70th, 88th and 96th percentiles.
 * Drift is already a measure of how much of a population's distinctiveness
 * comes from chance rather than from ancestry, which is what a founder effect
 * is, so no separate endogamy figure is invented for this.
 */
const BANDS: Array<[number, Bottleneck['band'], string, string]> = [
  [0.006, 'minimal', 'Large, continuously mixed', 'Drift is low: a big population that kept exchanging migrants with its neighbours, so little has been lost to chance.'],
  [0.015, 'moderate', 'Ordinary structure', 'Drift is typical for a settled regional population. Some local structure, no sign of a narrow founding group.'],
  [0.035, 'marked', 'Noticeably isolated', 'Drift is well above average. Either long-standing endogamy or a period of small population size has left a distinct signature.'],
  [0.07, 'strong', 'Strong founder effect', 'A small number of ancestors account for an outsized share of this population. Expect reduced diversity and elevated rates of recessive conditions.'],
  [Infinity, 'extreme', 'Extreme bottleneck', 'Among the most strongly drifted populations known: very few founders, long isolation, or both. The ancestry model is less reliable here, because drift this strong distorts every distance it enters.'],
];

export function bottleneckOf(drift: number, allDrift: readonly number[]): Bottleneck {
  const below = allDrift.filter((d) => d < drift).length;
  const percentile = allDrift.length ? below / allDrift.length : 0;
  for (const [limit, band, label, blurb] of BANDS)
    if (drift < limit) return { percentile, band, label, blurb };
  const [, band, label, blurb] = BANDS[BANDS.length - 1];
  return { percentile, band, label, blurb };
}
