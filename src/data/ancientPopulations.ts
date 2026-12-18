/**
 * Ancient DNA reference populations.
 * Each is a published, sequenced group (or, for Basal Eurasian and AASI, a
 * lineage reconstructed statistically). Ancestry shares are rounded from the
 * cited studies.
 */
import type { AncientPopulation } from '../types/genetics.ts';

export const ANCIENT_POPULATIONS: AncientPopulation[] = [
  // ------------------------------------------------- Paleolithic & Mesolithic
  {
    id: 'anc_BEU', kind: 'ancient', name: 'Basal Eurasian', era: 'Paleolithic',
    macroRegion: 'West Asia & Caucasus', age: 'ghost lineage, >45,000 BP',
    mix: { BEU: 100 }, drift: 0, confidence: 'medium',
    note: 'A lineage inferred only from statistics: it split from all other non-Africans before they mixed with Neanderthals, and later made up 25–50% of the first Near Eastern farmers. No genome has ever been sequenced.',
    refs: ['Lazaridis et al. 2014', 'Lazaridis et al. 2016'],
  },
  {
    id: 'anc_ANE', kind: 'ancient', name: 'Ancient North Eurasians (Mal’ta)', era: 'Paleolithic',
    macroRegion: 'Central Asia & Siberia', age: 'c. 24,000 BP',
    mix: { ANE: 100 }, drift: 0, confidence: 'high',
    note: 'Known from the Mal’ta boy near Lake Baikal. ANE ancestry reached Europe through Eastern Hunter-Gatherers and the steppe, and the Americas through the First Peoples.',
    refs: ['Raghavan et al. 2014'],
  },
  {
    id: 'anc_WHG', kind: 'ancient', name: 'Western Hunter-Gatherers (WHG)', era: 'Paleolithic',
    macroRegion: 'Europe', age: 'c. 14,000–7,000 BP',
    mix: { WHG: 100 }, drift: 0, confidence: 'high',
    note: 'Post-glacial foragers of western and central Europe (Villabruna, Loschbour, La Braña). Several carried alleles for dark skin with light eyes. They were largely absorbed by incoming farmers after 6000 BCE.',
    refs: ['Lazaridis et al. 2014', 'Fu et al. 2016'],
  },
  {
    id: 'anc_EHG', kind: 'ancient', name: 'Eastern Hunter-Gatherers (EHG)', era: 'Paleolithic',
    macroRegion: 'Europe', age: 'c. 10,000–6,000 BP',
    mix: { EHG: 100 }, drift: 0, sources: ['anc_WHG', 'anc_ANE'], confidence: 'high',
    note: 'Foragers of the Russian forest zone (Karelia, Samara), forming a cline between WHG and ANE. They became the northern half of steppe ancestry.',
    refs: ['Haak et al. 2015'],
  },
  {
    id: 'anc_CHG', kind: 'ancient', name: 'Caucasus Hunter-Gatherers (CHG)', era: 'Paleolithic',
    macroRegion: 'West Asia & Caucasus', age: 'c. 13,000–9,000 BP',
    mix: { CHG: 100 }, drift: 0, sources: ['anc_BEU'], confidence: 'high',
    note: 'Foragers of Georgia (Satsurblia, Kotias), closely related to Iran_N. They became the southern half of Yamnaya ancestry.',
    refs: ['Jones et al. 2015'],
  },
  {
    id: 'anc_NAT', kind: 'ancient', name: 'Natufians', era: 'Paleolithic',
    macroRegion: 'West Asia & Caucasus', age: 'c. 15,000–11,500 BP',
    mix: { NAT: 100 }, drift: 0, sources: ['anc_BEU'], confidence: 'high',
    note: 'Sedentary foragers of the Levant who built the first permanent villages before farming. They carry high Basal Eurasian ancestry and unusually little Neanderthal DNA.',
    refs: ['Lazaridis et al. 2016'],
  },
  {
    id: 'anc_TAF', kind: 'ancient', name: 'Iberomaurusians (Taforalt)', era: 'Paleolithic',
    macroRegion: 'North Africa', age: 'c. 15,000 BP',
    mix: { NAT: 63, WAF: 37 }, drift: 0.01, sources: ['anc_NAT'], confidence: 'high',
    note: 'Foragers of Morocco: about two-thirds Natufian-related and one-third sub-Saharan ancestry. Evidence of back-migration into Africa long before farming.',
    refs: ['van de Loosdrecht et al. 2018'],
  },
  {
    id: 'anc_AASI', kind: 'ancient', name: 'Ancient Ancestral South Indians (AASI)', era: 'Paleolithic',
    macroRegion: 'South Asia', age: 'lineage, >40,000 BP',
    mix: { AASI: 100 }, drift: 0, confidence: 'medium',
    note: 'South Asia’s first hunter-gatherers, distantly related to the Andamanese Onge. No unmixed genome exists; the lineage is reconstructed from modern South Asians and Indus Periphery individuals.',
    refs: ['Narasimhan et al. 2019'],
  },
  {
    id: 'anc_JOM', kind: 'ancient', name: 'Jōmon (Ikawazu)', era: 'Paleolithic',
    macroRegion: 'East & Southeast Asia', age: 'c. 16,000–2,300 BP',
    mix: { JOM: 100 }, drift: 0.02, confidence: 'high',
    note: 'Foragers of the Japanese archipelago, from a lineage that split from other East Asians very early (estimates range 20,000–38,000 years ago). They survive as a minority component in modern Japanese and a larger one in Ainu and Ryukyuan people.',
    refs: ['Kanzawa-Kiriyama et al. 2019', 'Cooke et al. 2021'],
  },
  {
    id: 'anc_USR', kind: 'ancient', name: 'Ancient Beringians (USR1)', era: 'Paleolithic',
    macroRegion: 'Americas', age: 'c. 11,500 BP',
    mix: { NEA: 58, ANE: 42 }, drift: 0.02, sources: ['anc_ANE', 'anc_ANA'], confidence: 'high',
    note: 'An infant from Upward Sun River, Alaska, from a population that split from other First Peoples around 20,000 years ago in Beringia.',
    refs: ['Moreno-Mayar et al. 2018'],
  },
  // ------------------------------------------------------------------ Neolithic
  {
    id: 'anc_ANF', kind: 'ancient', name: 'Anatolian Neolithic Farmers (ANF)', era: 'Neolithic',
    macroRegion: 'West Asia & Caucasus', age: 'c. 8,500 BP',
    mix: { ANF: 100 }, drift: 0, sources: ['anc_BEU'], confidence: 'high',
    note: 'The first farmers of Anatolia (Barıcın, Çatalhöyük). Their descendants carried farming into Europe along the Danube and the Mediterranean coast.',
    refs: ['Mathieson et al. 2015', 'Lazaridis et al. 2016'],
  },
  {
    id: 'anc_IRN', kind: 'ancient', name: 'Iran Neolithic (Ganj Dareh)', era: 'Neolithic',
    macroRegion: 'West Asia & Caucasus', age: 'c. 10,000 BP',
    mix: { IRN: 100 }, drift: 0, sources: ['anc_BEU'], confidence: 'high',
    note: 'Early goat herders of the Zagros mountains, carrying the highest Basal Eurasian share of any sampled group. Related populations spread east to the Indus and north onto the steppe.',
    refs: ['Lazaridis et al. 2016', 'Broushaki et al. 2016'],
  },
  {
    id: 'anc_LVN', kind: 'ancient', name: 'Levant Neolithic (PPNB)', era: 'Neolithic',
    macroRegion: 'West Asia & Caucasus', age: 'c. 9,000 BP',
    mix: { NAT: 65, ANF: 35 }, drift: 0.005, sources: ['anc_NAT', 'anc_ANF'], confidence: 'high',
    note: 'Pre-Pottery Neolithic farmers of the southern Levant: mostly Natufian-derived, with gene flow from Anatolian farmers. A key ancestor of modern Levantines and Arabians.',
    refs: ['Lazaridis et al. 2016'],
  },
  {
    id: 'anc_EEF', kind: 'ancient', name: 'Early European Farmers (LBK/Cardial)', era: 'Neolithic',
    macroRegion: 'Europe', age: 'c. 7,500–5,000 BP',
    mix: { ANF: 93, WHG: 7 }, drift: 0.005, sources: ['anc_ANF', 'anc_WHG'], confidence: 'high',
    note: 'Farmers who spread across Europe after 6000 BCE, overwhelmingly of Anatolian origin, taking on a little local forager ancestry that grew over the following millennia.',
    refs: ['Haak et al. 2015', 'Mathieson et al. 2018'],
  },
  {
    id: 'anc_ANA', kind: 'ancient', name: 'Ancient Northeast Asians (Devil’s Gate)', era: 'Neolithic',
    macroRegion: 'Central Asia & Siberia', age: 'c. 7,700 BP',
    mix: { NEA: 100 }, drift: 0.01, confidence: 'high',
    note: 'Foragers of the Amur river basin, a northern East Asian lineage feeding into Siberians, Mongolic and Tungusic speakers, and the ancestors of Native Americans.',
    refs: ['Siska et al. 2017', 'Wang et al. 2021'],
  },
  {
    id: 'anc_YRN', kind: 'ancient', name: 'Yellow River Neolithic', era: 'Neolithic',
    macroRegion: 'East & Southeast Asia', age: 'c. 6,000–4,000 BP',
    mix: { NEA: 96, SEA: 4 }, drift: 0.006, sources: ['anc_ANA'], confidence: 'high',
    note: 'Millet farmers of the Yangshao and Longshan cultures along the Yellow River, and the main ancestral source of northern Han Chinese, Koreans and Tibetans.',
    refs: ['Ning et al. 2020', 'Wang et al. 2021'],
  },
  {
    id: 'anc_MOT', kind: 'ancient', name: 'Mota (ancient Ethiopian)', era: 'Neolithic',
    macroRegion: 'Sub-Saharan Africa', age: 'c. 4,500 BP',
    mix: { EAF: 100 }, drift: 0.01, confidence: 'high',
    note: 'A forager from the Ethiopian highlands who lived before Eurasian back-migration reached East Africa, and the reference for unmixed East African forager ancestry.',
    refs: ['Llorente et al. 2015'],
  },
  {
    id: 'anc_LAP', kind: 'ancient', name: 'Lapita (Vanuatu/Tonga)', era: 'Neolithic',
    macroRegion: 'Oceania', age: 'c. 3,000 BP',
    mix: { SEA: 100 }, drift: 0.012, confidence: 'high',
    note: 'The first settlers of Remote Oceania: Austronesian seafarers of almost entirely Taiwan-related ancestry. Papuan ancestry arrived in later waves.',
    refs: ['Skoglund et al. 2016', 'Lipson et al. 2018'],
  },
  // ----------------------------------------------------------------- Bronze Age
  {
    id: 'anc_YAM', kind: 'ancient', name: 'Yamnaya (Steppe_EMBA)', era: 'Bronze Age',
    macroRegion: 'Central Asia & Siberia', age: 'c. 5,300–4,600 BP',
    mix: { STP: 100 }, drift: 0.008, sources: ['anc_EHG', 'anc_CHG'], confidence: 'high',
    note: 'Wagon-driving herders of the Pontic–Caspian steppe, formed from roughly half EHG and half CHG/Iran-related ancestry. Widely held to be speakers of Proto-Indo-European.',
    refs: ['Haak et al. 2015', 'Allentoft et al. 2015'],
  },
  {
    id: 'anc_CWC', kind: 'ancient', name: 'Corded Ware', era: 'Bronze Age',
    macroRegion: 'Europe', age: 'c. 4,900–4,350 BP',
    mix: { STP: 75, ANF: 23, WHG: 2 }, drift: 0.005, sources: ['anc_YAM', 'anc_EEF'], confidence: 'high',
    note: 'Formed when steppe migrants mixed with the farmers of northern and central Europe: about three-quarters Yamnaya-like. A main source of steppe ancestry in northern Europe.',
    refs: ['Haak et al. 2015'],
  },
  {
    id: 'anc_BBC', kind: 'ancient', name: 'Bell Beaker', era: 'Bronze Age',
    macroRegion: 'Europe', age: 'c. 4,700–3,800 BP',
    mix: { STP: 55, ANF: 35, WHG: 10 }, drift: 0.005, sources: ['anc_CWC', 'anc_EEF'], confidence: 'high',
    note: 'Beaker-using groups who carried steppe ancestry into western Europe. In Britain they replaced about 90% of the Neolithic gene pool within a few centuries after 2500 BCE.',
    refs: ['Olalde et al. 2018'],
  },
  {
    id: 'anc_SIN', kind: 'ancient', name: 'Sintashta (Steppe_MLBA)', era: 'Bronze Age',
    macroRegion: 'Central Asia & Siberia', age: 'c. 4,100–3,800 BP',
    mix: { STP: 75, ANF: 21, WHG: 4 }, drift: 0.005, sources: ['anc_CWC', 'anc_YAM'], confidence: 'high',
    note: 'Fortified chariot-building settlements east of the Urals. Their Andronovo successors carried Steppe_MLBA ancestry into Central and South Asia.',
    refs: ['Narasimhan et al. 2019', 'Allentoft et al. 2015'],
  },
  {
    id: 'anc_IVC', kind: 'ancient', name: 'Indus Periphery (IVC)', era: 'Bronze Age',
    macroRegion: 'South Asia', age: 'c. 5,000–4,000 BP',
    mix: { IRN: 60, AASI: 40 }, drift: 0.005, sources: ['anc_IRN', 'anc_AASI'], confidence: 'high',
    note: 'Individuals linked to the Indus Valley Civilisation, found as outliers at Gonur and Shahr-i-Sokhta plus the Rakhigarhi genome: an early Iranian-related lineage mixed with AASI, and no steppe ancestry at all.',
    refs: ['Narasimhan et al. 2019', 'Shinde et al. 2019'],
  },
  {
    id: 'anc_BMAC', kind: 'ancient', name: 'BMAC (Bactria-Margiana)', era: 'Bronze Age',
    macroRegion: 'Central Asia & Siberia', age: 'c. 4,300–3,700 BP',
    mix: { IRN: 60, ANF: 21, AASI: 11, CHG: 8 }, drift: 0.006,
    sources: ['anc_IRN', 'anc_ANF'], confidence: 'high',
    note: 'The urban oasis civilisation of Turkmenistan and Uzbekistan. It contributed little ancestry to later South Asians, which argues against it being the route of Indo-Iranian languages.',
    refs: ['Narasimhan et al. 2019'],
  },
  // ------------------------------------------------- African & Southeast Asian
  // Added to close the largest gaps in source coverage. Ancient DNA survives
  // badly in the tropics, so these four are most of what exists for these
  // regions; West African and New Guinea ancient genomes still do not.
  {
    id: 'anc_BBA', kind: 'ancient', name: 'Ballito Bay A (Stone Age forager)', era: 'Neolithic',
    macroRegion: 'Sub-Saharan Africa', age: 'c. 2,000 BP',
    mix: { KHO: 100 }, drift: 0.011, confidence: 'high',
    note: 'A forager boy from the KwaZulu-Natal coast who lived before Bantu-speaking farmers and East African pastoralists reached southern Africa, so he carries Khoe-San ancestry without either. He is the reference for what southern African forager ancestry looked like unmixed.',
    refs: ['Schlebusch et al. 2017'],
  },
  {
    id: 'anc_SHU', kind: 'ancient', name: 'Shum Laka (Cameroon foragers)', era: 'Neolithic',
    macroRegion: 'Sub-Saharan Africa', age: 'c. 8,000–3,000 BP',
    mix: { CAF: 65, WAF: 35 }, drift: 0.015, confidence: 'medium',
    note: 'Four children buried in a Cameroonian rock shelter, in the region where Bantu languages began. The surprise is that they are NOT ancestral to modern West Africans: most of their ancestry belongs to a deep lineage related to Central African hunter-gatherers, so the Bantu expansion cannot be traced back to them.',
    refs: ['Lipson et al. 2020'],
  },
  {
    id: 'anc_HOA', kind: 'ancient', name: 'Hoabinhian foragers', era: 'Neolithic',
    macroRegion: 'East & Southeast Asia', age: 'c. 7,900–4,400 BP',
    mix: { SEA: 60, AASI: 40 }, drift: 0.03, confidence: 'medium',
    note: 'Hunter-gatherers from Laos and Malaysia carrying a deeply diverged East Eurasian lineage, closer to the Onge and to Malaysian Semang than to any farming population. They are what mainland Southeast Asia looked like before rice farmers arrived.',
    refs: ['McColl et al. 2018'],
  },
  {
    id: 'anc_MNB', kind: 'ancient', name: 'Man Bac (Vietnam Neolithic)', era: 'Neolithic',
    macroRegion: 'East & Southeast Asia', age: 'c. 4,000 BP',
    mix: { SEA: 75, NEA: 15, AASI: 10 }, drift: 0.012,
    sources: ['anc_HOA', 'anc_YRN'], confidence: 'high',
    note: 'A Neolithic cemetery in northern Vietnam recording the arrival of rice farming: mostly southern-Chinese-related farmer ancestry mixed with the resident Hoabinhian lineage. This two-way mix is the template for most mainland Southeast Asians today.',
    refs: ['McColl et al. 2018', 'Lipson et al. 2018'],
  },
];
