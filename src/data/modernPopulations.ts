/**
 * Modern population dataset, organised as macroRegion -> subRegion -> population.
 *
 * SCOPE. Every entry here is a population that exists as a reference group in
 * published genetic literature: HGDP, the 1000 Genomes panels, the Simons
 * Genome Diversity Project, the Estonian Biocentre collection, or a named
 * study population. Groups are ethnic, linguistic, national or tribal.
 *
 * DELIBERATELY NOT INCLUDED: per-caste, per-jati and per-sect ancestry figures.
 * Published models cover only a small fraction of such communities, so the rest
 * would be invented numbers wearing the dress of measurement. Where a community
 * IS a long-standing published reference population and endogamy is the
 * documented reason it is studied (Druze, Samaritans, Parsis, Kalash), it is
 * included and labelled as such.
 *
 * Ancestry shares are rounded from qpAdm-style published models and must sum to
 * 100. `confidence` records how firm the underlying literature is.
 */
import type { AncestryVector, Confidence, MacroRegion, ModernPopulation } from '../types/genetics.ts';

interface Extra {
  note?: string;
  refs?: string[];
  confidence?: Confidence;
  sources?: string[];
  language?: string;
  drift?: number;
}

let region: MacroRegion = 'Europe';
let sub = '';
const rows: ModernPopulation[] = [];

const R = (r: MacroRegion) => {
  region = r;
};
const S = (s: string) => {
  sub = s;
};
/** Add one population. */
const p = (id: string, name: string, mix: AncestryVector, drift = 0.005, x: Extra = {}) => {
  rows.push({
    id: 'mod_' + id,
    kind: 'modern',
    name,
    era: 'Modern',
    macroRegion: region,
    subRegion: sub,
    mix,
    drift: x.drift ?? drift,
    confidence: x.confidence ?? 'medium',
    note: x.note,
    refs: x.refs,
    sources: x.sources,
    language: x.language,
  });
};

// ============================================================ EUROPE
R('Europe');
S('Uralic & Sámi');
p('SAMI', 'Sámi', { STP: 33, NEA: 30, ANF: 16, WHG: 16, ANE: 5 }, 0.035, {
  confidence: 'high', language: 'Uralic',
  note: 'The highest Siberian-related ancestry in Europe, alongside a northern European base. A long history of small population size leaves a strong drift signal.',
  refs: ['Lamnidis et al. 2018'],
});
p('FINSW', 'Finnish (southwest)', { STP: 44, ANF: 24, WHG: 18, NEA: 9, ANE: 5 }, 0.01, {
  confidence: 'high', language: 'Uralic',
  note: 'Finland has unusually strong internal structure. Southwestern Finns sit closer to Swedes and carry less Siberian ancestry than the northeast.',
  refs: ['Kerminen et al. 2017', 'Lamnidis et al. 2018'],
});
p('FINNE', 'Finnish (northeast/Kuusamo)', { STP: 40, ANF: 21, WHG: 19, NEA: 14, ANE: 6 }, 0.022, {
  confidence: 'high', language: 'Uralic',
  note: 'Late internal settlement and small founding groups make northeastern Finland one of Europe’s best-known founder populations, used heavily in disease genetics.',
  refs: ['Kerminen et al. 2017'],
});
p('KAREL', 'Karelian', { STP: 42, ANF: 24, WHG: 19, NEA: 15 }, 0.014, { language: 'Uralic' });
p('ESTON', 'Estonian', { STP: 46, ANF: 23, WHG: 23, NEA: 5, ANE: 3 }, 0.006, {
  confidence: 'high', language: 'Uralic',
  refs: ['Saag et al. 2017'],
  note: 'Despite speaking a Uralic language, Estonians are genetically close to their Baltic-speaking neighbours, with only a small Siberian component.',
});
p('KHANT', 'Khanty', { NEA: 50, STP: 25, WHG: 10, ANE: 10, ANF: 5 }, 0.025, {
  language: 'Uralic', note: 'Ob-Ugric speakers of western Siberia, and one of the closest living proxies for the Siberian ancestry found in Uralic-speaking Europeans.',
});
S('Baltic & Northern Europe');
p('LITHU', 'Lithuanian', { STP: 47, WHG: 30, ANF: 21, NEA: 2 }, 0.008, {
  confidence: 'high',
  note: 'Together with Latvians, the highest Western Hunter-Gatherer ancestry of any living population. Baltic forager lineages persisted unusually late.',
  refs: ['Mittnik et al. 2018'],
});
p('LATVI', 'Latvian', { STP: 48, WHG: 29, ANF: 21, NEA: 2 }, 0.008, { confidence: 'high' });
p('SWEDE', 'Swedish', { STP: 49, ANF: 33, WHG: 18 }, 0.004, { confidence: 'high' });
p('NORWE', 'Norwegian', { STP: 50, ANF: 32, WHG: 18 }, 0.004, { confidence: 'high' });
p('DANIS', 'Danish', { STP: 48, ANF: 35, WHG: 17 }, 0.004, { confidence: 'high' });
p('ICELA', 'Icelandic', { STP: 49, ANF: 34, WHG: 17 }, 0.014, {
  confidence: 'high',
  note: 'Founded around 870 CE by Norse settlers and a large number of Gaelic women. A small founding group plus centuries of isolation make Iceland a textbook founder population.',
  refs: ['Ebenesersdóttir et al. 2018'],
});
S('British Isles');
p('ENGLI', 'English', { STP: 47, ANF: 38, WHG: 15 }, 0.004, {
  confidence: 'high',
  note: 'A Bell Beaker base, with later Anglo-Saxon migration contributing roughly a quarter to a half of ancestry in eastern England, and smaller Norse and Norman inputs.',
  refs: ['Olalde et al. 2018', 'Gretzinger et al. 2022'],
});
p('SCOTT', 'Scottish', { STP: 50, ANF: 34, WHG: 16 }, 0.005, { confidence: 'high' });
p('WELSH', 'Welsh', { STP: 50, ANF: 34, WHG: 16 }, 0.006, {
  confidence: 'high',
  note: 'Among the least affected by post-Roman migration into Britain, and the closest living group to Bronze Age British samples.',
});
p('IRISH', 'Irish', { STP: 52, ANF: 33, WHG: 15 }, 0.006, { confidence: 'high' });
S('Western Europe');
p('DUTCH', 'Dutch', { STP: 46, ANF: 38, WHG: 16 }, 0.004, { confidence: 'high' });
p('GERMN', 'German (northern)', { STP: 47, ANF: 38, WHG: 15 }, 0.004, { confidence: 'high' });
p('GERMB', 'German (Bavarian)', { STP: 42, ANF: 44, WHG: 14 }, 0.004, { confidence: 'medium' });
p('AUSTR', 'Austrian', { STP: 42, ANF: 44, WHG: 14 }, 0.004);
p('SWISS', 'Swiss', { STP: 40, ANF: 46, WHG: 14 }, 0.004);
p('FRANC', 'French (northern)', { STP: 42, ANF: 45, WHG: 12, NAT: 1 }, 0.003, { confidence: 'high' });
p('GASCO', 'French (Gascon/southwest)', { STP: 33, ANF: 54, WHG: 12, NAT: 1 }, 0.006, {
  note: 'A gradient towards the Basque country: steppe ancestry falls and Neolithic farmer ancestry rises as you move southwest.',
});
p('BRETO', 'Breton', { STP: 45, ANF: 41, WHG: 14 }, 0.006, { language: 'Celtic' });
p('BASQU', 'Basque', { ANF: 60, STP: 28, WHG: 12 }, 0.012, {
  confidence: 'high',
  note: 'Not a pre-Indo-European time capsule, despite the language: Basques carry Bronze Age steppe ancestry like other Iberians. What sets them apart is much less later Roman-era and Mediterranean gene flow.',
  refs: ['Olalde et al. 2019'],
});
S('Iberia');
p('CASTI', 'Spanish (Castilian)', { ANF: 57, STP: 28, WHG: 10, NAT: 3, IRN: 1, WAF: 1 }, 0.004, { confidence: 'high' });
p('CATAL', 'Catalan', { ANF: 56, STP: 29, WHG: 11, NAT: 3, IRN: 1 }, 0.004);
p('ANDAL', 'Spanish (Andalusian)', { ANF: 56, STP: 24, WHG: 9, NAT: 6, WAF: 3, IRN: 2 }, 0.004, {
  note: 'Carries a modest North African and Levantine signal from the Islamic period, strongest in the south and west of the peninsula.',
  refs: ['Bycroft et al. 2019'],
});
p('PORTU', 'Portuguese', { ANF: 55, STP: 28, WHG: 10, NAT: 4, WAF: 2, IRN: 1 }, 0.004, { confidence: 'high' });
S('Italy & Malta');
p('LOMBA', 'North Italian (Lombard/Bergamo)', { ANF: 55, STP: 27, WHG: 9, IRN: 6, NAT: 3 }, 0.004, { confidence: 'high' });
p('TUSCA', 'Tuscan', { ANF: 55, STP: 24, WHG: 8, IRN: 9, NAT: 4 }, 0.004, {
  confidence: 'high',
  note: 'Iron Age Etruscans were genetically European; the extra Near Eastern ancestry in modern Tuscans arrived largely during the Roman Imperial period.',
  refs: ['Posth et al. 2021', 'Antonio et al. 2019'],
});
p('CAMPA', 'South Italian (Campanian/Calabrian)', { ANF: 52, STP: 16, IRN: 15, NAT: 10, WHG: 5, CHG: 2 }, 0.005, { confidence: 'high' });
p('SICIL', 'Sicilian', { ANF: 50, STP: 14, IRN: 16, NAT: 12, WHG: 4, CHG: 2, WAF: 2 }, 0.005, {
  confidence: 'high',
  note: 'Layer upon layer of Mediterranean settlement: Greek, Punic, Roman, Arab and Norman. The result is the most eastern-Mediterranean-shifted population in Italy.',
});
p('SARDI', 'Sardinian', { ANF: 80, WHG: 10, STP: 4, IRN: 4, NAT: 2 }, 0.015, {
  confidence: 'high',
  note: 'The closest living population to Europe’s first farmers. Island isolation preserved Neolithic ancestry and added strong drift; Ötzi the Iceman plots next to modern Sardinians.',
  refs: ['Chiang et al. 2018', 'Marcus et al. 2020'],
});
p('MALTA', 'Maltese', { ANF: 45, NAT: 20, IRN: 17, STP: 10, WHG: 3, CHG: 2, WAF: 3 }, 0.008, {
  note: 'Genetically closest to Sicilians and eastern Mediterranean groups, matching a Semitic language layered over a Sicilian population base.',
});
S('Central & Eastern Europe');
p('CZECH', 'Czech', { STP: 47, ANF: 38, WHG: 15 }, 0.004);
p('POLIS', 'Polish', { STP: 50, ANF: 32, WHG: 16, NEA: 2 }, 0.004, { confidence: 'high' });
p('BELAR', 'Belarusian', { STP: 50, ANF: 31, WHG: 17, NEA: 2 }, 0.005);
p('UKRAI', 'Ukrainian', { STP: 48, ANF: 34, WHG: 16, NEA: 2 }, 0.004, { confidence: 'high' });
p('RUSSC', 'Russian (central)', { STP: 48, ANF: 30, WHG: 16, NEA: 6 }, 0.005, { confidence: 'high' });
p('RUSSN', 'Russian (north/Kargopol)', { STP: 44, ANF: 26, WHG: 17, NEA: 13 }, 0.009, {
  confidence: 'high',
  note: 'Northern Russians carry a clear Uralic-related Siberian component absorbed from the Finnic-speaking peoples who lived there before Slavic settlement.',
  refs: ['Khrunin et al. 2013'],
});
p('RUSSS', 'Russian (southern/Cossack)', { STP: 48, ANF: 34, WHG: 14, CHG: 2, NEA: 2 }, 0.005);
p('HUNGA', 'Hungarian', { STP: 45, ANF: 38, WHG: 14, NEA: 3 }, 0.004, {
  confidence: 'high', language: 'Uralic',
  note: 'Modern Hungarians are genetically central European. The Conquest-era elite carried substantial Asian ancestry, but it is barely detectable in the present-day population.',
  refs: ['Maroti et al. 2022'],
});
S('Southeast Europe');
p('ROMAN', 'Romanian', { STP: 35, ANF: 44, WHG: 11, IRN: 6, CHG: 2, NAT: 2 }, 0.004);
p('BULGA', 'Bulgarian', { STP: 34, ANF: 44, WHG: 10, IRN: 7, CHG: 3, NAT: 2 }, 0.004);
p('ALBAN', 'Albanian', { ANF: 48, STP: 30, IRN: 10, CHG: 5, WHG: 5, NAT: 2 }, 0.008);
p('SERBI', 'Serbian/Croatian', { STP: 40, ANF: 42, WHG: 11, IRN: 5, CHG: 2 }, 0.004);
p('GREEM', 'Greek (mainland)', { ANF: 50, STP: 20, IRN: 13, CHG: 7, NAT: 6, WHG: 4 }, 0.004, { confidence: 'high' });
p('GREEC', 'Greek (Cretan)', { ANF: 55, STP: 13, IRN: 14, CHG: 7, NAT: 7, WHG: 4 }, 0.008, {
  note: 'Minoan-era samples already resembled modern Cretans; later Mycenaean steppe ancestry arrived in smaller quantity than on the mainland.',
  refs: ['Lazaridis et al. 2017'],
});
p('GREEP', 'Greek (Pontic)', { ANF: 48, CHG: 15, IRN: 14, STP: 12, NAT: 7, WHG: 4 }, 0.009, {
  note: 'Greek-speaking communities of the Black Sea coast, shifted towards Anatolian and Caucasus populations.',
});

// ============================================== WEST ASIA & CAUCASUS
R('West Asia & Caucasus');
S('Levant');
p('LEBAN', 'Lebanese', { NAT: 40, ANF: 22, IRN: 20, CHG: 8, STP: 5, WAF: 3, EAF: 2 }, 0.004, {
  confidence: 'high',
  note: 'Bronze Age Canaanites from Sidon already carried the Levant_N plus Iran/Caucasus mixture seen today; modern Lebanese inherit most of their ancestry directly from them.',
  refs: ['Haber et al. 2017'],
});
p('SYRIA', 'Syrian', { NAT: 38, ANF: 24, IRN: 22, CHG: 8, STP: 4, WAF: 2, EAF: 2 }, 0.004);
p('PALES', 'Palestinian', { NAT: 45, ANF: 20, IRN: 17, CHG: 5, STP: 3, EAF: 6, WAF: 4 }, 0.005, { confidence: 'high' });
p('JORDA', 'Jordanian', { NAT: 46, ANF: 19, IRN: 17, CHG: 5, STP: 3, EAF: 6, WAF: 4 }, 0.005);
p('DRUZE', 'Druze', { NAT: 35, ANF: 30, IRN: 20, CHG: 9, STP: 5, WAF: 1 }, 0.013, {
  confidence: 'high',
  note: 'An endogamous community closed to converts since the 11th century. That isolation preserves an older Levantine profile and produces marked drift, which is why the Druze are a standard HGDP reference population.',
  refs: ['Behar et al. 2010'],
});
p('SAMAR', 'Samaritan', { NAT: 42, ANF: 28, IRN: 20, CHG: 7, STP: 3 }, 0.055, {
  confidence: 'high',
  note: 'One of the smallest surviving distinct populations on Earth, down to roughly 150 people in the early 20th century. The extreme bottleneck gives them the highest drift of any West Asian group.',
  refs: ['Oefner et al. 2013'],
});
S('Arabian Peninsula');
p('BEDOA', 'Bedouin A (Negev)', { NAT: 55, IRN: 15, EAF: 10, WAF: 9, ANF: 8, CHG: 3 }, 0.022, {
  confidence: 'high',
  note: 'HGDP sampled two Bedouin groups that differ noticeably. Group A carries more African ancestry and more drift, reflecting small, highly endogamous lineages.',
});
p('BEDOB', 'Bedouin B', { NAT: 60, IRN: 17, ANF: 10, EAF: 5, WAF: 4, CHG: 4 }, 0.016, { confidence: 'high' });
p('NAJDI', 'Saudi (Najdi)', { NAT: 57, IRN: 18, EAF: 8, ANF: 7, WAF: 6, CHG: 4 }, 0.009, {
  note: 'Among the highest Natufian-related ancestry of any living population, with the African share rising towards the Red Sea coast.',
});
p('YEMEH', 'Yemeni (highlander)', { NAT: 52, EAF: 18, IRN: 17, WAF: 5, ANF: 5, CHG: 3 }, 0.012);
p('YEMEM', 'Yemeni (Mahra)', { NAT: 48, EAF: 25, IRN: 15, WAF: 7, ANF: 3, CHG: 2 }, 0.018, {
  note: 'Speakers of Mehri, a Modern South Arabian language unrelated to Arabic, in the far east of Yemen.',
});
S('Mesopotamia & Iran');
p('IRAQI', 'Iraqi Arab', { IRN: 35, ANF: 25, NAT: 22, CHG: 10, STP: 4, EAF: 2, WAF: 2 }, 0.004);
p('ASSYR', 'Assyrian', { IRN: 38, ANF: 28, CHG: 14, NAT: 14, STP: 4, WAF: 1, EAF: 1 }, 0.014, {
  confidence: 'high',
  note: 'A Christian, Aramaic-speaking and long endogamous population of northern Iraq. Their isolation preserves a pre-Islamic Mesopotamian profile with little Arabian gene flow.',
});
p('MANDA', 'Mandaean', { IRN: 40, ANF: 25, NAT: 15, CHG: 13, STP: 4, WAF: 2, EAF: 1 }, 0.028, {
  note: 'A very small Gnostic community of southern Iraq and Iran, strongly bottlenecked.',
});
p('YAZID', 'Yazidi', { IRN: 40, ANF: 24, CHG: 17, STP: 8, NAT: 8, NEA: 2, WAF: 1 }, 0.016, {
  note: 'Kurdish-speaking and endogamous, sitting close to Kurds but with reduced variation from a long history of marriage within the community.',
});
p('PERSI', 'Persian', { IRN: 48, ANF: 15, CHG: 10, NAT: 10, STP: 10, NEA: 4, AASI: 3 }, 0.004, { confidence: 'high' });
p('MAZAN', 'Mazandarani', { IRN: 50, CHG: 15, ANF: 12, STP: 12, NEA: 6, NAT: 5 }, 0.009, {
  note: 'Caspian-coast Iranians. Along with Gilaki, they are often modelled as unusually direct descendants of the region’s Neolithic population.',
});
p('GILAK', 'Gilaki', { IRN: 50, CHG: 16, ANF: 12, STP: 11, NEA: 6, NAT: 5 }, 0.009);
p('LURIS', 'Lur', { IRN: 50, ANF: 18, CHG: 14, STP: 8, NAT: 8, NEA: 2 }, 0.008);
p('KURDK', 'Kurdish (Kurmanji)', { IRN: 42, ANF: 22, CHG: 18, STP: 8, NAT: 8, NEA: 2 }, 0.006, { confidence: 'high' });
p('KURDS', 'Kurdish (Sorani)', { IRN: 44, ANF: 20, CHG: 18, STP: 8, NAT: 8, NEA: 2 }, 0.006);
p('AZERI', 'Azeri', { IRN: 38, ANF: 22, CHG: 17, NEA: 10, STP: 8, NAT: 5 }, 0.005, {
  note: 'Mostly the local Iranian and Caucasus gene pool, with roughly 10% East Asian-related ancestry picked up during the Turkic language shift.',
});
p('PARSI', 'Parsi', { IRN: 45, AASI: 20, ANF: 13, CHG: 9, STP: 8, NAT: 5 }, 0.025, {
  confidence: 'medium',
  note: 'Zoroastrians who left Iran for Gujarat over a thousand years ago. Ancient DNA shows a largely Iranian male line mixed with local South Asian maternal ancestry, then strict endogamy.',
  refs: ['Chaubey et al. 2017'],
});
S('Anatolia & Caucasus');
p('TURKW', 'Turkish (western)', { ANF: 44, IRN: 14, CHG: 14, STP: 12, NEA: 8, NAT: 8 }, 0.003, {
  confidence: 'high',
  note: 'Overwhelmingly the long-standing Anatolian gene pool. Central Asian ancestry from the Seljuk and later Turkic migrations is real but modest, usually 5–15%.',
});
p('TURKE', 'Turkish (eastern/Trabzon)', { ANF: 42, CHG: 20, IRN: 15, STP: 10, NEA: 7, NAT: 6 }, 0.005);
p('ARMEN', 'Armenian', { CHG: 40, ANF: 38, IRN: 10, STP: 7, NAT: 5 }, 0.007, {
  confidence: 'high',
  note: 'Admixture appears to have largely stopped after about 1200 BCE, leaving Armenians close to Bronze Age Anatolian and Caucasus populations.',
  refs: ['Haber et al. 2016'],
});
p('GEORG', 'Georgian', { CHG: 45, ANF: 33, STP: 12, IRN: 5, NAT: 3, NEA: 2 }, 0.007, { confidence: 'high' });
p('ABKHA', 'Abkhazian', { CHG: 46, ANF: 28, STP: 18, IRN: 4, NEA: 4 }, 0.012);
p('CHECH', 'Chechen', { CHG: 48, ANF: 22, STP: 22, IRN: 3, NEA: 5 }, 0.015, { confidence: 'high' });
p('CIRCA', 'Circassian', { CHG: 46, ANF: 25, STP: 21, IRN: 3, NEA: 5 }, 0.013);
p('AVARD', 'Avar (Dagestan)', { CHG: 52, ANF: 22, STP: 18, IRN: 4, NEA: 4 }, 0.017, {
  note: 'The Caucasus mountains hold exceptional linguistic and genetic diversity: neighbouring valleys can differ as much as distant countries elsewhere.',
});
p('LEZGI', 'Lezgin', { CHG: 50, ANF: 23, STP: 18, IRN: 5, NEA: 4 }, 0.014, { confidence: 'high' });

// ============================================================ NORTH AFRICA
R('North Africa');
S('Nile Valley');
p('EGYPT', 'Egyptian', { NAT: 45, ANF: 20, IRN: 12, EAF: 10, WAF: 10, CHG: 3 }, 0.005, {
  confidence: 'high',
  note: 'Ancient Egyptians from Abusir el-Meleq carried little sub-Saharan ancestry; most of the present-day African share arrived after the Roman period through Nile and Red Sea contact.',
  refs: ['Schuenemann et al. 2017'],
});
p('COPTS', 'Copt', { NAT: 48, ANF: 22, IRN: 13, EAF: 8, WAF: 6, CHG: 3 }, 0.011, {
  note: 'Egypt’s Christian community, with somewhat less sub-Saharan and Arabian ancestry than Egyptian Muslims, consistent with lower admixture after the Arab conquest.',
});
p('SUDAN', 'Sudanese Arab', { EAF: 40, NAT: 28, WAF: 20, IRN: 8, ANF: 4 }, 0.01);
S('Maghreb & Sahara');
p('LIBYA', 'Libyan', { NAT: 45, ANF: 24, WAF: 16, IRN: 5, WHG: 4, EAF: 3, STP: 3 }, 0.007);
p('TUNIS', 'Tunisian', { NAT: 42, ANF: 28, WAF: 15, IRN: 5, WHG: 4, EAF: 3, STP: 3 }, 0.007);
p('RIFFI', 'Moroccan Amazigh (Riffian)', { NAT: 47, ANF: 24, WAF: 15, WHG: 5, IRN: 4, STP: 3, EAF: 2 }, 0.011, {
  confidence: 'high',
  note: 'Built from Iberomaurusian foragers like those at Taforalt, Neolithic farmers arriving from Iberia and the Levant, and later trans-Saharan gene flow.',
  refs: ['Fregel et al. 2018'],
});
p('SOUSS', 'Moroccan Amazigh (Soussi)', { NAT: 44, WAF: 23, ANF: 22, WHG: 4, IRN: 3, EAF: 2, STP: 2 }, 0.012);
p('MOZAB', 'Mozabite', { NAT: 50, ANF: 22, WAF: 18, WHG: 4, IRN: 4, EAF: 2 }, 0.03, {
  confidence: 'high',
  note: 'An Ibadi Amazigh community of the Algerian Sahara, isolated in the M’zab valley and heavily drifted.',
});
p('TUARE', 'Tuareg', { WAF: 55, NAT: 28, ANF: 10, EAF: 4, IRN: 3 }, 0.026, {
  note: 'Saharan nomads whose ancestry is majority sub-Saharan with a substantial North African layer, in proportions that vary sharply between confederations.',
});

// ============================================================ SOUTH ASIA
R('South Asia');
S('Northwest & Hindu Kush');
p('PUNJA', 'Punjabi (Lahore)', { IRN: 48, AASI: 24, STP: 24, ANF: 4 }, 0.005, {
  confidence: 'high', language: 'Indo-Aryan',
  note: 'The 1000 Genomes PJL panel. Northwestern South Asians sit at the high-steppe end of the main Indian ancestry cline.',
  refs: ['Narasimhan et al. 2019'],
});
p('SINDH', 'Sindhi', { IRN: 55, AASI: 22, STP: 18, NAT: 3, EAF: 2 }, 0.006, { confidence: 'high', language: 'Indo-Aryan' });
p('KASHM', 'Kashmiri', { IRN: 52, STP: 28, AASI: 17, NEA: 3 }, 0.01, { language: 'Indo-Aryan' });
p('PASHT', 'Pashtun', { IRN: 55, STP: 25, AASI: 10, ANF: 5, NEA: 5 }, 0.006, {
  confidence: 'high', language: 'Iranian',
  note: 'The HGDP Pathan sample. High steppe ancestry over an Iranian-related base, matching an eastern Iranian language.',
});
p('BALOC', 'Baloch', { IRN: 68, STP: 14, AASI: 8, NAT: 4, EAF: 3, ANF: 3 }, 0.008, { confidence: 'high', language: 'Iranian' });
p('BRAHU', 'Brahui', { IRN: 67, STP: 13, AASI: 10, NAT: 4, EAF: 3, ANF: 3 }, 0.009, {
  confidence: 'high', language: 'Dravidian',
  note: 'Dravidian-speaking but genetically almost identical to their Balochi neighbours, which argues for a language shift rather than a separate migration.',
});
p('MAKRA', 'Makrani', { IRN: 55, EAF: 20, STP: 10, AASI: 8, NAT: 4, ANF: 3 }, 0.009, {
  confidence: 'high',
  note: 'Coastal Balochistan, with substantial East African ancestry from the Indian Ocean slave trade.',
});
p('KALAS', 'Kalash', { IRN: 55, STP: 30, AASI: 15 }, 0.055, {
  confidence: 'high',
  note: 'A small non-Muslim community in the Hindu Kush valleys. Extreme drift from long isolation makes them look like an outlier in every analysis, though their ancestry sources are ordinary for the region.',
});
p('BURUS', 'Burusho', { IRN: 55, STP: 20, NEA: 13, AASI: 12 }, 0.026, {
  confidence: 'high',
  note: 'Speakers of Burushaski, a language isolate in Hunza, with East Asian-related ancestry from Tibetan-side neighbours.',
});
p('BALTI', 'Balti', { NEA: 45, IRN: 28, STP: 15, AASI: 12 }, 0.02, { language: 'Tibetic' });
S('North & West India');
p('HINDI', 'Hindi belt (Uttar Pradesh/Bihar)', { IRN: 43, AASI: 40, STP: 15, SEA: 2 }, 0.005, { language: 'Indo-Aryan' });
p('GUJAR', 'Gujarati', { IRN: 48, AASI: 37, STP: 13, ANF: 2 }, 0.006, {
  confidence: 'high', language: 'Indo-Aryan', note: 'The 1000 Genomes GIH panel.',
});
p('MARAT', 'Marathi', { IRN: 45, AASI: 42, STP: 12, SEA: 1 }, 0.006, { language: 'Indo-Aryan' });
p('RAJAS', 'Rajasthani', { IRN: 46, AASI: 38, STP: 14, ANF: 2 }, 0.006, { language: 'Indo-Aryan' });
S('East India & Himalaya');
p('BENGA', 'Bengali', { AASI: 45, IRN: 32, SEA: 13, STP: 10 }, 0.006, {
  confidence: 'high', language: 'Indo-Aryan',
  note: 'The 1000 Genomes BEB panel. Roughly 10–15% East Asian-related ancestry from contact with Tibeto-Burman and Austroasiatic speakers.',
});
p('ODIAA', 'Odia', { AASI: 50, IRN: 35, STP: 9, SEA: 6 }, 0.007, { language: 'Indo-Aryan' });
p('ASSAM', 'Assamese', { AASI: 38, IRN: 28, NEA: 22, STP: 8, SEA: 4 }, 0.008, { language: 'Indo-Aryan' });
p('NEPAL', 'Nepali (Khas/Pahari)', { IRN: 40, AASI: 33, STP: 14, NEA: 13 }, 0.008, { language: 'Indo-Aryan' });
p('NEWAR', 'Newar', { NEA: 45, AASI: 28, IRN: 22, STP: 5 }, 0.014, { language: 'Tibeto-Burman' });
p('SINHA', 'Sinhalese', { AASI: 48, IRN: 38, STP: 8, SEA: 6 }, 0.008, { language: 'Indo-Aryan' });
S('South India (Dravidian)');
p('TELUG', 'Telugu', { AASI: 52, IRN: 38, STP: 8, SEA: 2 }, 0.007, {
  confidence: 'high', language: 'Dravidian',
  note: 'The 1000 Genomes ITU panel. Published models find real differences in steppe ancestry between communities within Telugu speakers, but per-community figures are only available for a handful of them, so this entry is the panel average.',
});
p('TAMIL', 'Tamil', { AASI: 55, IRN: 38, STP: 5, SEA: 2 }, 0.007, {
  confidence: 'high', language: 'Dravidian', note: 'The 1000 Genomes STU panel (Sri Lankan Tamil).',
});
p('KANNA', 'Kannadiga', { AASI: 52, IRN: 39, STP: 8, SEA: 1 }, 0.007, { language: 'Dravidian' });
p('MALAY', 'Malayali', { AASI: 53, IRN: 40, STP: 6, SEA: 1 }, 0.008, { language: 'Dravidian' });
S('Tribal & Austroasiatic');
p('IRULA', 'Irula', { AASI: 70, IRN: 28, STP: 2 }, 0.022, {
  confidence: 'high',
  note: 'A forest-dwelling group of the Nilgiris, and one of the standard references for the AASI end of the South Asian cline.',
  refs: ['Narasimhan et al. 2019'],
});
p('PANIY', 'Paniya', { AASI: 72, IRN: 26, STP: 2 }, 0.026, { confidence: 'high' });
p('CHENC', 'Chenchu', { AASI: 65, IRN: 32, STP: 3 }, 0.021, { confidence: 'high' });
p('SANTH', 'Santhal (Munda)', { AASI: 62, SEA: 25, IRN: 13 }, 0.016, {
  confidence: 'high', language: 'Austroasiatic',
  note: 'Austroasiatic speakers carry the highest AASI share of any large group, plus Southeast Asian ancestry that arrived with the Austroasiatic expansion roughly 4,000 years ago.',
});
p('ONGEA', 'Onge (Andamanese)', { AASI: 100 }, 0.085, {
  confidence: 'high',
  note: 'Andaman islanders, the closest living relatives of the AASI lineage. Tiny population size gives them extreme drift, so their FST to everyone is inflated.',
});
p('NAGAA', 'Naga', { NEA: 72, SEA: 20, AASI: 8 }, 0.021, { language: 'Tibeto-Burman' });
p('MIZOO', 'Mizo', { NEA: 70, SEA: 23, AASI: 7 }, 0.019, { language: 'Tibeto-Burman' });
p('KHASI', 'Khasi', { SEA: 55, NEA: 30, AASI: 15 }, 0.016, { language: 'Austroasiatic' });

// ================================================ CENTRAL ASIA & SIBERIA
R('Central Asia & Siberia');
S('Central Asia');
p('TAJIK', 'Tajik (plains)', { IRN: 45, STP: 30, NEA: 13, ANF: 7, AASI: 5 }, 0.006, { confidence: 'high', language: 'Iranian' });
p('PAMIR', 'Tajik (Pamiri)', { IRN: 48, STP: 32, NEA: 9, ANF: 8, AASI: 3 }, 0.013, {
  language: 'Iranian', note: 'High-valley communities of the Pamirs, with less East Asian ancestry than lowland Tajiks and more drift.',
});
p('UZBEK', 'Uzbek', { NEA: 40, IRN: 30, STP: 25, ANF: 5 }, 0.005, { language: 'Turkic' });
p('TURKM', 'Turkmen', { IRN: 40, STP: 30, NEA: 24, ANF: 6 }, 0.01, { language: 'Turkic' });
p('KAZAK', 'Kazakh', { NEA: 60, STP: 28, IRN: 9, ANE: 3 }, 0.008, {
  confidence: 'high', language: 'Turkic',
  note: 'Roughly 60% East Asian-related ancestry from the Turkic and Mongol expansions, layered over the earlier Iranian-speaking steppe peoples (Scythians and Saka).',
});
p('KYRGY', 'Kyrgyz', { NEA: 65, STP: 25, IRN: 8, ANE: 2 }, 0.011, { language: 'Turkic' });
p('HAZAR', 'Hazara', { NEA: 55, IRN: 25, STP: 15, AASI: 5 }, 0.011, {
  confidence: 'high',
  note: 'Persian-speaking but carrying heavy Mongol-era East Asian ancestry, matching their own traditions of descent from Mongol garrisons.',
});
p('UYGHU', 'Uyghur', { NEA: 45, STP: 28, IRN: 20, ANF: 4, SEA: 3 }, 0.006, {
  confidence: 'high', language: 'Turkic',
  note: 'Close to an even split between West and East Eurasian ancestry, one of the clearest admixture clines anywhere.',
});
S('Siberia & Mongolia');
p('MONGO', 'Mongolian', { NEA: 88, STP: 6, ANE: 4, IRN: 2 }, 0.006, { confidence: 'high', language: 'Mongolic' });
p('BURYA', 'Buryat', { NEA: 93, ANE: 5, STP: 2 }, 0.02, { confidence: 'high', language: 'Mongolic' });
p('ALTAI', 'Altaian', { NEA: 70, STP: 18, ANE: 7, IRN: 5 }, 0.014, { language: 'Turkic' });
p('TUVAN', 'Tuvan', { NEA: 85, ANE: 8, STP: 7 }, 0.018, { language: 'Turkic' });
p('YAKUT', 'Yakut (Sakha)', { NEA: 88, ANE: 7, STP: 5 }, 0.03, { confidence: 'high', language: 'Turkic' });
p('EVENK', 'Evenk', { NEA: 92, ANE: 8 }, 0.035, { confidence: 'high', language: 'Tungusic' });
p('CHUKC', 'Chukchi', { NEA: 85, ANE: 15 }, 0.04, {
  confidence: 'high',
  note: 'Share alleles with Native Americans through back-migration across Beringia, so they sit between Siberians and the First Peoples.',
});
p('NGANA', 'Nganasan', { NEA: 85, ANE: 15 }, 0.06, {
  confidence: 'high',
  note: 'Taimyr reindeer hunters, the standard reference for the Siberian ancestry found in Uralic-speaking populations. Very small population size gives them extreme drift.',
});

// ========================================== EAST & SOUTHEAST ASIA
R('East & Southeast Asia');
S('China');
p('HANNO', 'Northern Han', { NEA: 72, SEA: 28 }, 0.003, {
  confidence: 'high',
  note: 'Mostly Yellow River millet-farmer ancestry. Han Chinese form a smooth north-south cline rather than discrete groups.',
  refs: ['Chiang et al. 2018', 'Wang et al. 2021'],
});
p('HANSO', 'Southern Han (Cantonese)', { SEA: 55, NEA: 45 }, 0.003, { confidence: 'high' });
p('HAKKA', 'Hakka', { NEA: 52, SEA: 48 }, 0.006, {
  note: 'Hakka tradition holds that they migrated south from the Central Plain, and their genetics sit slightly north of their Cantonese neighbours.',
});
p('HOKKI', 'Hokkien (Fujianese)', { SEA: 58, NEA: 42 }, 0.005);
p('TIBET', 'Tibetan', { NEA: 88, SEA: 6, ANE: 3, AASI: 3 }, 0.02, {
  confidence: 'high',
  note: 'Mostly northern East Asian farmer ancestry plus a deep local forager lineage. The high-altitude EPAS1 variant was inherited from Denisovans.',
  refs: ['Huerta-Sánchez et al. 2014'],
});
p('SHERP', 'Sherpa', { NEA: 93, SEA: 5, ANE: 2 }, 0.035, { confidence: 'high' });
p('MIAOH', 'Hmong (Miao)', { NEA: 55, SEA: 45 }, 0.015, { language: 'Hmong-Mien' });
p('SHEEE', 'She', { SEA: 60, NEA: 40 }, 0.015, { language: 'Hmong-Mien' });
S('Japan & Korea');
p('KOREA', 'Korean', { NEA: 82, SEA: 18 }, 0.005, { confidence: 'high' });
p('JAPAN', 'Japanese (mainland)', { NEA: 73, SEA: 15, JOM: 12 }, 0.008, {
  confidence: 'high',
  note: 'A tripartite model: Jōmon foragers, Yayoi-era farmers from the Korean peninsula, and a further Kofun-era continental layer.',
  refs: ['Cooke et al. 2021'],
});
p('RYUKY', 'Ryukyuan (Okinawan)', { NEA: 60, JOM: 28, SEA: 12 }, 0.016, {
  confidence: 'high',
  note: 'Roughly twice the Jōmon ancestry of mainland Japanese, since continental migration reached the southern islands less strongly.',
});
p('AINUU', 'Ainu', { JOM: 70, NEA: 25, SEA: 5 }, 0.042, {
  confidence: 'low',
  note: 'The highest Jōmon ancestry of any living population. Published samples are few and old, so this model is far less firm than the others here.',
});
S('Mainland Southeast Asia');
p('KINHV', 'Vietnamese (Kinh)', { SEA: 80, NEA: 20 }, 0.005, { confidence: 'high', language: 'Austroasiatic' });
p('THAIC', 'Thai (central)', { SEA: 80, NEA: 17, AASI: 3 }, 0.005, { language: 'Tai-Kadai' });
p('THAII', 'Thai (Isan/Lao)', { SEA: 84, NEA: 13, AASI: 3 }, 0.006, { language: 'Tai-Kadai' });
p('KHMER', 'Khmer (Cambodian)', { SEA: 84, NEA: 8, AASI: 5, IRN: 3 }, 0.007, {
  confidence: 'high', language: 'Austroasiatic',
  note: 'A few percent South Asian ancestry, matching the Indian cultural sphere of the Funan and Angkor periods.',
});
p('BURMA', 'Burmese', { SEA: 60, NEA: 30, AASI: 10 }, 0.007, { language: 'Tibeto-Burman' });
S('Island Southeast Asia');
p('MALAYS', 'Malay', { SEA: 88, NEA: 6, PAP: 3, AASI: 3 }, 0.006, { language: 'Austronesian' });
p('JAVAN', 'Javanese', { SEA: 90, NEA: 5, PAP: 3, AASI: 2 }, 0.006, { confidence: 'high', language: 'Austronesian' });
p('BATAK', 'Batak', { SEA: 88, PAP: 6, NEA: 4, AASI: 2 }, 0.009, { language: 'Austronesian' });
p('DAYAK', 'Dayak', { SEA: 94, NEA: 3, PAP: 3 }, 0.02, { language: 'Austronesian' });
p('TAGAL', 'Filipino (Tagalog)', { SEA: 93, NEA: 5, PAP: 2 }, 0.006, { confidence: 'high', language: 'Austronesian' });
p('VISAY', 'Filipino (Visayan)', { SEA: 93, NEA: 4, PAP: 3 }, 0.006, { language: 'Austronesian' });
p('IGORO', 'Igorot', { SEA: 97, NEA: 2, PAP: 1 }, 0.021, {
  language: 'Austronesian', note: 'Highland Luzon groups, among the least admixed Austronesian populations.',
});
p('AETAA', 'Aeta', { PAP: 55, SEA: 43, NEA: 2 }, 0.042, {
  confidence: 'high',
  note: 'Philippine Negritos, descended from an early Australasian-related settlement of the islands, later heavily mixed with Austronesian farmers. They carry the most Denisovan ancestry yet reported.',
  refs: ['Larena et al. 2021'],
});
p('AMIIN', 'Taiwanese Indigenous (Ami)', { SEA: 100 }, 0.021, {
  confidence: 'high',
  note: 'Close to the source of the Austronesian expansion, which ultimately reached Madagascar, Hawai‘i and New Zealand.',
});
p('ATAYA', 'Taiwanese Indigenous (Atayal)', { SEA: 100 }, 0.042, { confidence: 'high' });

// ================================================== SUB-SAHARAN AFRICA
R('Sub-Saharan Africa');
S('West Africa');
p('YORUB', 'Yoruba', { WAF: 100 }, 0.003, { confidence: 'high', note: 'The 1000 Genomes YRI panel, among the most sequenced populations in the world.' });
p('IGBOO', 'Igbo', { WAF: 100 }, 0.004, { confidence: 'high' });
p('ESANN', 'Esan', { WAF: 100 }, 0.004, { confidence: 'high' });
p('MANDI', 'Mandinka', { WAF: 98, EAF: 2 }, 0.005, { confidence: 'high' });
p('MENDE', 'Mende', { WAF: 100 }, 0.005, { confidence: 'high' });
p('AKANN', 'Akan', { WAF: 100 }, 0.005);
p('HAUSA', 'Hausa', { WAF: 88, NAT: 6, EAF: 5, IRN: 1 }, 0.006);
p('FULAN', 'Fulani', { WAF: 72, NAT: 12, EAF: 8, ANF: 6, IRN: 2 }, 0.01, {
  confidence: 'high',
  note: 'Sahelian herders carrying 10–20% North African-related ancestry, together with the lactase-persistence variant found in Eurasia.',
});
S('Central & Southern Africa');
p('CAMBA', 'Cameroon Bantu', { WAF: 94, CAF: 6 }, 0.006, { confidence: 'high' });
p('MBUTI', 'Mbuti', { CAF: 90, WAF: 10 }, 0.021, {
  confidence: 'high',
  note: 'Rainforest foragers of the Congo basin from a lineage that split from other Africans more than 120,000 years ago. Short stature evolved separately in eastern and western forager groups.',
});
p('BIAKA', 'Biaka', { CAF: 70, WAF: 30 }, 0.013, { confidence: 'high' });
p('ZULUU', 'Zulu', { WAF: 85, KHO: 12, EAF: 3 }, 0.006, {
  confidence: 'high',
  note: 'Bantu-speaking farmers who absorbed Khoe-San ancestry, and with it the click consonants of the Nguni languages.',
});
p('XHOSA', 'Xhosa', { WAF: 80, KHO: 17, EAF: 3 }, 0.007, { confidence: 'high' });
p('SOTHO', 'Sotho', { WAF: 86, KHO: 11, EAF: 3 }, 0.007);
p('TSWAN', 'Tswana', { WAF: 85, KHO: 12, EAF: 3 }, 0.007);
p('HERER', 'Herero', { WAF: 88, KHO: 9, EAF: 3 }, 0.013);
p('JUHOA', 'San (Ju|’hoansi)', { KHO: 95, WAF: 4, EAF: 1 }, 0.013, {
  confidence: 'high',
  note: 'The deepest split among living humans, more than 200,000 years ago. Two southern African forager groups can differ from each other more than Europeans differ from East Asians.',
});
p('NAMAA', 'Khoe (Nama)', { KHO: 78, EAF: 14, WAF: 7, NAT: 1 }, 0.016, {
  note: 'Khoe herders, carrying East African pastoralist ancestry that arrived with livestock about 2,000 years ago.',
});
S('East Africa & Horn');
p('KIKUY', 'Kikuyu', { WAF: 68, EAF: 28, NAT: 3, IRN: 1 }, 0.006);
p('LUHYA', 'Luhya', { WAF: 72, EAF: 25, NAT: 2, IRN: 1 }, 0.005, { confidence: 'high' });
p('MAASA', 'Maasai', { EAF: 58, WAF: 30, NAT: 8, IRN: 3, ANF: 1 }, 0.01, { confidence: 'high' });
p('DINKA', 'Dinka', { EAF: 65, WAF: 35 }, 0.021, { confidence: 'high', language: 'Nilotic' });
p('NUERR', 'Nuer', { EAF: 66, WAF: 34 }, 0.021, { language: 'Nilotic' });
p('HADZA', 'Hadza', { EAF: 82, WAF: 10, KHO: 8 }, 0.031, {
  confidence: 'high',
  note: 'Click-language foragers of Tanzania. Despite the clicks they are not closely related to southern African San; their very small population size inflates every distance.',
});
p('SANDA', 'Sandawe', { EAF: 65, KHO: 22, WAF: 13 }, 0.021, { confidence: 'high' });
p('AMHAR', 'Amhara', { EAF: 52, NAT: 25, IRN: 12, ANF: 8, WAF: 3 }, 0.006, {
  confidence: 'high',
  note: 'Roughly 40–50% West Eurasian ancestry from Levantine and Arabian back-migration about 3,000 years ago, over a Mota-like East African base.',
});
p('TIGRA', 'Tigray', { EAF: 50, NAT: 27, IRN: 12, ANF: 8, WAF: 3 }, 0.007);
p('OROMO', 'Oromo', { EAF: 58, NAT: 22, IRN: 10, ANF: 6, WAF: 4 }, 0.006, { confidence: 'high' });
p('SOMAL', 'Somali', { EAF: 60, NAT: 23, IRN: 9, ANF: 5, WAF: 3 }, 0.01, { confidence: 'high' });
p('AFARR', 'Afar', { EAF: 62, NAT: 21, IRN: 9, ANF: 5, WAF: 3 }, 0.013);

// ============================================================ AMERICAS
R('Americas');
S('Arctic & Subarctic');
p('INUIT', 'Inuit', { NEA: 75, ANE: 25 }, 0.06, {
  confidence: 'high',
  note: 'Descendants of the Thule expansion out of Alaska about 1,000 years ago, which replaced the earlier Dorset population.',
  refs: ['Raghavan et al. 2014b'],
});
p('YUPIK', 'Yupik', { NEA: 74, ANE: 26 }, 0.055, { confidence: 'high' });
p('ATHAB', 'Athabaskan (Dene)', { NEA: 68, ANE: 32 }, 0.05, {
  note: 'Carry a Siberian-related layer absent from populations further south, from a second migration across Beringia.',
});
p('CREEE', 'Cree (Algonquian)', { NEA: 64, ANE: 36 }, 0.05);
S('North & Mesoamerica');
p('PIMAA', 'Pima', { NEA: 63, ANE: 37 }, 0.09, {
  confidence: 'high',
  note: 'An HGDP population with one of the highest drift levels anywhere, from a long history of small, isolated communities in the Sonoran desert.',
});
p('NAHUA', 'Nahua', { NEA: 63, ANE: 37 }, 0.05, {
  note: 'Indigenous ancestry across the Americas sits at a fairly constant mix of about 60–65% Northern East Asian and 35–40% ANE. What separates these groups is mostly drift rather than different ancestry sources.',
});
p('ZAPOT', 'Zapotec', { NEA: 63, ANE: 37 }, 0.055);
p('MAYAA', 'Maya', { NEA: 63, ANE: 37 }, 0.06, {
  confidence: 'high', note: 'An HGDP population from the Yucatán. Figures shown are pre-colonial ancestry; most present-day Maya speakers also carry European and African ancestry.',
});
S('South America');
p('QUECH', 'Quechua', { NEA: 62, ANE: 38 }, 0.07, {
  confidence: 'high',
  note: 'Highland Andean populations show strong continuity with local people from about 9,000 years ago. Their altitude adaptations differ from the Tibetan ones.',
});
p('AYMAR', 'Aymara', { NEA: 62, ANE: 38 }, 0.07, { confidence: 'high' });
p('MAPUC', 'Mapuche', { NEA: 62, ANE: 38 }, 0.065);
p('KARIT', 'Karitiana', { NEA: 61, ANE: 37, PAP: 2 }, 0.15, {
  confidence: 'high',
  note: 'An Amazonian group with extreme drift from a very small population size, and a faint Australasian-related signal nicknamed "Population Y" whose origin is still debated.',
  refs: ['Skoglund et al. 2015'],
});
p('SURUI', 'Suruí', { NEA: 61, ANE: 37, PAP: 2 }, 0.16, { confidence: 'high' });

// ============================================================ OCEANIA
R('Oceania');
S('Near Oceania');
p('PAPUA', 'Papuan Highlander', { PAP: 100 }, 0.021, {
  confidence: 'high',
  note: 'Descended from people who reached Sahul about 50,000 years ago and remained largely isolated. They carry around 4% Denisovan DNA, the most of any population.',
});
p('NASIO', 'Bougainville (Nasioi)', { PAP: 82, SEA: 18 }, 0.026, { confidence: 'high' });
p('VANUA', 'Ni-Vanuatu', { PAP: 80, SEA: 20 }, 0.02, {
  confidence: 'high',
  note: 'The first Lapita settlers were almost entirely Austronesian; Papuan ancestry arrived later and now dominates, a near-complete population turnover.',
  refs: ['Lipson et al. 2018'],
});
p('AUSTA', 'Aboriginal Australian', { PAP: 100 }, 0.031, {
  confidence: 'high',
  note: 'Shares deep Sahul ancestry with Papuans; the two split roughly 37,000 years ago. Among the oldest continuous cultures on Earth.',
});
S('Remote Oceania');
p('FIJII', 'Fijian', { PAP: 60, SEA: 40 }, 0.016, { confidence: 'high' });
p('SAMOA', 'Samoan', { SEA: 75, PAP: 25 }, 0.03, { confidence: 'high' });
p('TONGA', 'Tongan', { SEA: 76, PAP: 24 }, 0.03, { confidence: 'high' });
p('MAORI', 'Māori', { SEA: 75, PAP: 25 }, 0.04, {
  confidence: 'medium',
  note: 'The last major Polynesian settlement, around 1280 CE. Shown here as pre-colonial ancestry.',
});

export const MODERN_POPULATIONS: ModernPopulation[] = rows;
