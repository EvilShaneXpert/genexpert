/**
 * Guided tours.
 *
 * Each step names a population already in the atlas and tells the app which
 * view to show; the narrative is the part that has to be right. These follow
 * the mainstream reading of the ancient-DNA literature of the last decade, and
 * where a question is genuinely open the text says so rather than picking a
 * side. Dates are approximate and given as such.
 *
 * A step's `focus` drives the camera and the inspector, so every id here must
 * exist -- there is a test for that.
 */
import type { ViewMode } from '../store/useAtlas.ts';

export interface TourStep {
  title: string;
  /** Population to centre on and open. */
  focus: string;
  /** Which view tells this part of the story best. */
  view: ViewMode;
  body: string;
  /** Turn these ancestry layers on while the step is showing. */
  layers?: string[];
}

export interface Tour {
  id: string;
  name: string;
  blurb: string;
  steps: TourStep[];
}

export const TOURS: Tour[] = [
  {
    id: 'steppe',
    name: 'The Steppe Expansion',
    blurb: 'How a herding people from the Pontic-Caspian reshaped Europe and South Asia.',
    steps: [
      {
        title: 'Before the steppe',
        focus: 'anc_EEF',
        view: 'map',
        layers: ['ANF'],
        body: 'Around 7,000 BCE farmers spread out of Anatolia into Europe, largely replacing the hunter-gatherers already there. For three thousand years this is what European ancestry looks like: Anatolian farmer, with a hunter-gatherer minority that grows again over time.',
      },
      {
        title: 'The Yamnaya',
        focus: 'anc_YAM',
        view: 'map',
        layers: ['Steppe_EMBA'],
        body: 'On the grasslands north of the Black and Caspian seas, a herding population forms around 3,300 BCE from Eastern European hunter-gatherers and a Caucasus-related source. They have wheeled vehicles and domesticated horses, and they bury their dead under mounds.',
      },
      {
        title: 'Into Europe',
        focus: 'anc_CWC',
        view: 'map',
        layers: ['Steppe_EMBA'],
        body: 'From about 2,900 BCE the Corded Ware culture appears across northern Europe carrying massive steppe ancestry. In parts of Britain the turnover is extreme: Bell Beaker arrivals replace most of the ancestry of the people who built Stonehenge within a few centuries.',
      },
      {
        title: 'The modern cline',
        focus: 'mod_NORWE',
        view: 'pca',
        layers: ['Steppe_EMBA'],
        body: 'Every living European is a mixture of these three: Anatolian farmer, local hunter-gatherer, and steppe. The proportions run on a gradient — steppe ancestry is highest in the north and east, lowest in Sardinia, which is why Sardinians sit apart on the plot.',
      },
      {
        title: 'The eastern branch',
        focus: 'anc_SIN',
        view: 'map',
        layers: ['Steppe_EMBA'],
        body: 'A related population moved east instead. Sintashta, around 2,100 BCE, gives us the earliest known chariots — and a genetic profile that reappears, diluted, all the way into South Asia.',
      },
    ],
  },
  {
    id: 'southasia',
    name: 'The Making of South Asia',
    blurb: 'Three ancestries, one of which was never sampled directly.',
    steps: [
      {
        title: 'A ghost lineage',
        focus: 'mod_ONGEA',
        view: 'pca',
        layers: ['AASI'],
        body: 'The oldest layer in South Asia is called Ancient Ancestral South Indians. No AASI genome has ever been recovered — the lineage is inferred from the ancestry living people carry. The Andamanese are its closest living relatives, which is why they anchor this end of the plot.',
      },
      {
        title: 'Farmers from the west',
        focus: 'anc_IRN',
        view: 'map',
        layers: ['Iran_N'],
        body: 'A population related to the early farmers of the Zagros mountains moved east. Mixed with AASI, they form the people of the Indus Valley Civilisation — and that mixture is the base layer of almost everyone in South Asia today.',
      },
      {
        title: 'The Indus periphery',
        focus: 'anc_IVC',
        view: 'map',
        body: 'Individuals found at sites outside the Indus heartland carry that Iranian-related and AASI mix with no steppe ancestry at all. They date to roughly 2,500–2,000 BCE, which places a hard lower bound on when steppe ancestry arrived: after them.',
      },
      {
        title: 'Steppe arrives',
        focus: 'mod_PUNJA',
        view: 'map',
        layers: ['Steppe_EMBA', 'AASI'],
        body: 'From about 1,800 BCE steppe ancestry appears in South Asia. Today it is highest in the north-west and among traditionally priestly groups, and lowest in the south and east. The correlation with language is real: Indo-European speakers carry more of it than Dravidian speakers.',
      },
      {
        title: 'The cline, not the clusters',
        focus: 'mod_TELUG',
        view: 'pca',
        layers: ['AASI'],
        body: 'South Asian populations fall along a single gradient between those sources rather than into separate clusters. This atlas models groups at the level published studies support — language and region — and does not attempt per-community figures, because the data to support them does not exist.',
      },
    ],
  },
  {
    id: 'levant',
    name: 'Mediterranean & Levantine Crossroads',
    blurb: 'The most continuously mixed region on Earth, and the groups that stayed apart.',
    steps: [
      {
        title: 'The first farmers',
        focus: 'anc_NAT',
        view: 'map',
        layers: ['Levant_N'],
        body: 'The Natufians of the Levant, around 12,000 BCE, were building permanent settlements before agriculture. Their descendants became the first farmers of the region, and their ancestry is still the largest single component in Levantine populations today.',
      },
      {
        title: 'Anatolia and the sea',
        focus: 'anc_ANF',
        view: 'map',
        layers: ['ANF'],
        body: 'A related farming population in Anatolia spread west by sea and along the Danube. Sardinia preserves that ancestry better than anywhere else, having received comparatively little of what came later.',
      },
      {
        title: 'Bronze Age mixing',
        focus: 'mod_LEBAN',
        view: 'map',
        body: 'Ancient DNA from Sidon shows Bronze Age Canaanites were already a mix of Levantine farmer and Caucasus/Iranian-related ancestry. Modern Lebanese derive the great majority of their ancestry from that population — the continuity across four thousand years is striking.',
      },
      {
        title: 'Endogamy preserves a snapshot',
        focus: 'mod_SAMAR',
        view: 'pca',
        body: 'The Samaritans number in the hundreds and have married within the community for centuries. The result is extreme drift: they sit far from everyone on this plot, not because their ancestry is exotic but because a small population wanders genetically. The Druze show a milder version of the same thing.',
      },
      {
        title: 'Islands of difference',
        focus: 'mod_SARDI',
        view: 'pca',
        layers: ['ANF'],
        body: 'Sardinia is the mirror image: not drifted so much as insulated. It kept the Neolithic farmer profile that the mainland diluted with steppe ancestry, which is why it is the standard reference for what early European farmers looked like.',
      },
    ],
  },
  {
    id: 'deep',
    name: 'Out of Africa & Deep Lineages',
    blurb: 'The oldest splits among living people, and the archaic DNA we all carry.',
    steps: [
      {
        title: 'The deepest split',
        focus: 'mod_JUHOA',
        view: 'pca',
        layers: ['Sub-Saharan'],
        body: 'The earliest divergence among living humans separates the Khoe-San from everyone else, more than 200,000 years ago — before any population left Africa. Most human genetic diversity is in Africa, and this is where that statement starts.',
      },
      {
        title: 'Rainforest foragers',
        focus: 'anc_SHU',
        view: 'map',
        body: 'Shum Laka in Cameroon, around 6,000 BCE, yielded children whose ancestry is largely from a deep Central African forager lineage — not from the Bantu-speaking farmers who dominate the region today. It is a reminder that modern distributions are recent.',
      },
      {
        title: 'One narrow exit',
        focus: 'anc_BEU',
        view: 'pca',
        layers: ['Basal_Eurasian'],
        body: 'Everyone outside Africa descends largely from a single dispersal around 50,000–60,000 years ago. The bottleneck is why non-African populations are so much less diverse than African ones, despite covering far more of the planet.',
      },
      {
        title: 'Archaic ancestry',
        focus: 'mod_PAPUA',
        view: 'pca',
        body: 'That dispersing population met Neanderthals, and later Denisovans. Every non-African carries roughly 2% Neanderthal DNA. Papuans and Aboriginal Australians carry several percent Denisovan on top — the highest anywhere, and the reason this corner of the plot stands so far out.',
      },
      {
        title: 'A ghost in the room',
        focus: 'anc_BEU',
        view: 'pca',
        layers: ['Basal_Eurasian'],
        body: 'Basal Eurasian is a lineage that split off before the Neanderthal admixture and was never sampled — like AASI, it exists only as a component other populations need in order to add up. It is not on the map, because there is nowhere to put it.',
      },
    ],
  },
];
