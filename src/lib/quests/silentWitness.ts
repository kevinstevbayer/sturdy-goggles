export type BoxKey = "alpha" | "beta" | "gamma";
export type CoreStationNum = 1 | 2 | 3 | 4 | 5;
export type CrossSlot = "top" | "left" | "center" | "right" | "bottom";

export interface SilentWitnessRiddle {
  stationId: CoreStationNum;
  crossSlot: CrossSlot;
  en: string;
  ta: string;
  /** Judges' Key only — never printed on participant cards. */
  witnessAnswer: string;
}

export interface SilentWitnessBox {
  key: BoxKey;
  symbol: "α" | "β" | "γ";
  subStationCode: "6A" | "6B" | "6C";
  /** Fair 7-7-6 blind-draw split for 20 teams. */
  teamSplitCount: number;
  /** Printed ONLY on Judges' Key & cut-out slip taped inside the concealed box lid. */
  proofSeal: string;
  /** Organizer-only real church compound hiding spot. */
  hidingSpotTitle: string;
  hidingSpotDetail: string;
  /** Cryptic visual cues encoded into the 5-piece Copperplate engraving. */
  mapCueSummary: string;
  accentHex: string;
  accentSoftHex: string;
  /** Judges' Key only — never printed on participant cards. */
  storyTitle: string;
  scriptureRef: string;
  metanoiaTurningPoint: string;
  riddles: Record<CoreStationNum, SilentWitnessRiddle>;
}

export const SILENT_WITNESS_BOXES: Record<BoxKey, SilentWitnessBox> = {
  alpha: {
    key: "alpha",
    symbol: "α",
    subStationCode: "6A",
    teamSplitCount: 7,
    proofSeal: "SEAL-α",
    hidingSpotTitle: "Back Building — Inside, Beside the Bottom Step",
    hidingSpotDetail:
      "Walk past the Stage & Hand Wash to the rear Building behind Sunday School. Enter the rear door; Verdict Box α sits flush beside the bottom-most stair step.",
    mapCueSummary:
      "3 nested structures (furthest back) · Falling water drops (Hand Wash) · Narrow rear doorway · Ascending stairs with subtle X tucked beside the bottom step",
    accentHex: "#8c2320",
    accentSoftHex: "#f3dcd7",
    storyTitle: "Peter Walking on Water",
    scriptureRef: "Matthew 14:22–33",
    metanoiaTurningPoint:
      "Stepped out in faith while looking at Jesus, sank the instant his focus shifted to the storm wind, and cried 'Lord, save me!'",
    riddles: {
      1: {
        stationId: 1,
        crossSlot: "left",
        en: "I pushed back against their straining arms all night. Yet it was not my strength that pulled him under—only the moment he turned to measure me.",
        ta: "இரவு முழுவதும் அவர்களின் களைத்த கைகளை எதிர்த்துத் தள்ளினேன். ஆனால் என் பலம் அவரை அமிழ்த்தவில்லை—என்னை அளவிடத் திரும்பிய அந்த நொடியே அவரைக் கீழே இழுத்தது.",
        witnessAnswer: "The Headwind / Storm"
      },
      2: {
        stationId: 2,
        crossSlot: "top",
        en: "Eleven of us gripped the splintered timber and mistook rescue for a ghost. Only one dared to leave our dry safety on the strength of a single syllable.",
        ta: "பதினொரு பேரும் மரப்பலகையை இறுகப் பற்றி மீட்பை ஆவி எனப் பயந்தோம். ஒற்றைச் சொல்லின் நம்பிக்கையில் உலர்ந்த பாதுகாப்பை விட்டு இறங்கத் துணிந்தவன் ஒருவன் மட்டுமே.",
        witnessAnswer: "The 11 Disciples in the Boat"
      },
      3: {
        stationId: 3,
        crossSlot: "right",
        en: "By every law of nature I swallow what is heavy. For a few breathless paces he stood upon me as solid ground—until hesitation cracked me open again.",
        ta: "இயற்கையின் விதிப்படி கனமானதை விழுங்குபவன் நான். சில அடிகள் அவன் என் மேல் திடமான தரையைப் போல் நின்றான்—தயக்கம் என்னை மீண்டும் பிளக்கும் வரை.",
        witnessAnswer: "The Sea / Water Surface"
      },
      4: {
        stationId: 4,
        crossSlot: "center",
        en: "I am the darkest hour before morning breaks, when no road exists and exhaustion blurs the eye. In my shadow, a single voice called him into the impossible.",
        ta: "விடியலுக்கு முன் வரும் மிக இருண்ட ஜாமம் நான்; பாதை இல்லாமல் கண்கள் மங்கும் நேரம். என் நிழலில் ஒலித்த ஒற்றைக் குரல் அவனை இயலாததில் நடக்க அழைத்தது.",
        witnessAnswer: "The Fourth Watch of the Night"
      },
      5: {
        stationId: 5,
        crossSlot: "bottom",
        en: "Before my grip closed around his wrist, a three-word cry cut the dark. I caught him first in his panic, and only afterward asked why he had doubted.",
        ta: "என் பிடி அவனது மணிக்கட்டைப் பற்றும் முன் மூன்று சொல் கூக்குரல் இருளைக் கிழித்தது. பதற்றத்தில் அவனை முதலில் தூக்கினேன்; சந்தேகத்தை அதன் பிறகே கேட்டேன்.",
        witnessAnswer: "Jesus' Outstretched Hand"
      }
    }
  },

  beta: {
    key: "beta",
    symbol: "β",
    subStationCode: "6B",
    teamSplitCount: 7,
    proofSeal: "SEAL-β",
    hidingSpotTitle: "Separate Sunday School Building (Inside)",
    hidingSpotDetail:
      "Detached building directly behind the Main Church (separate from the sanctuary). Enter through its single front-facing entrance; Verdict Box β is hidden inside.",
    mapCueSummary:
      "Two detached roofs (front sanctuary hollow, smaller rear building inked) · Wooden slate/chalk & small benches · Single front entrance · Subtle X in an indoor corner",
    accentHex: "#1d4b75",
    accentSoftHex: "#dce8f2",
    storyTitle: "David & Goliath",
    scriptureRef: "1 Samuel 17:40–50",
    metanoiaTurningPoint:
      "Everyone else saw an unbeatable giant; David refused borrowed armor and saw a challenger standing against the living God.",
    riddles: {
      1: {
        stationId: 1,
        crossSlot: "left",
        en: "I weighed less than a sparrow compared to their metal, yet I flew one narrow arc and silenced forty mornings of mockery.",
        ta: "அவர்களின் உலோகக் கவசங்களோடு ஒப்பிடும்போது சிட்டுக்குருவியை விட இலேசானவன் நான். ஆயினும் ஒரே குறுகிய வளைவில் பறந்து நாற்பது காலைகளின் நிந்தையை அடக்கினேன்.",
        witnessAnswer: "The Single Smooth Stone"
      },
      2: {
        stationId: 2,
        crossSlot: "right",
        en: "I was forged for a taller, older shoulder. When the youngest tried me on, he saw strength is not found in borrowed weight—so he laid me in the dust.",
        ta: "உயரமான, மூத்த தோள்களுக்காக வடிக்கப்பட்டேன். இளையவன் என்னை அணிந்து பார்த்தபோது கடன் வாங்கிய பாரத்தில் பலம் இல்லை என அறிந்து என்னை மண்ணில் இறக்கி வைத்தான்.",
        witnessAnswer: "King Saul's Bronze Armor"
      },
      3: {
        stationId: 3,
        crossSlot: "center",
        en: "Cold and shallow, I lay between two trembling ridges. He knelt beside me and took five of my smoothest children, though four would never leave his pouch.",
        ta: "நடுங்கும் இரு குன்றுகளுக்கு நடுவே குளிர்ந்து ஆழமற்று ஓடினேன். அவன் என் அருகே முழங்காலிட்டு என் ஐந்து வழவழப்பான பிள்ளைகளை எடுத்தான்; நான்கு பையை விட்டு வெளிவரவே இல்லை.",
        witnessAnswer: "The Valley Brook / Stream"
      },
      4: {
        stationId: 4,
        crossSlot: "bottom",
        en: "Forty sunrises and forty sunsets I watched two proud lines freeze on opposite hills, waiting while one booming voice shamed them.",
        ta: "நாற்பது விடியல்களும் நாற்பது மாலைகளும் எதிர் எதிர் மலைகளில் இரு பெருமை வரிசைகள் உறைந்து நிற்பதைப் பார்த்தேன்; ஒரே இடிக்குரல் அவர்களை அவமானப்படுத்தியது.",
        witnessAnswer: "The Valley of Elah / 40 Days"
      },
      5: {
        stationId: 5,
        crossSlot: "top",
        en: "No blade was in his hand when he ran forward, yet he carried a greater Name aloud against bronze and iron—proving victory never belonged to steel.",
        ta: "அவன் முன்னோக்கி ஓடியபோது கையில் வாள் இல்லை. ஆனால் வெண்கலமும் இரும்பும் முன் மேலான நாமத்தை முழங்கினான்—வெற்றி ஒருபோதும் எஃகுக்குரியதல்ல என நிரூபித்தான்.",
        witnessAnswer: "The Name of the Lord"
      }
    }
  },

  gamma: {
    key: "gamma",
    symbol: "γ",
    subStationCode: "6C",
    teamSplitCount: 6,
    proofSeal: "SEAL-γ",
    hidingSpotTitle: "Narrow Right-Side Gap of the Main Church",
    hidingSpotDetail:
      "Facing the Main Church entrance, walk to the narrow unused passage along the right-hand outer wall (the side with 3 side doors) between the church wall and compound wall.",
    mapCueSummary:
      "Tight one-point alley between two walls under open sky · Cobwebs & weeds (rarely used) · 3 side doors along the left wall · Right-hand compass sliver · Subtle X in the gap",
    accentHex: "#915b10",
    accentSoftHex: "#f4e7cf",
    storyTitle: "Daniel in the Lions' Den",
    scriptureRef: "Daniel 6:10–23",
    metanoiaTurningPoint:
      "Refusing to hide or compromise his daily devotion when the law changed—choosing faithfulness over self-preservation.",
    riddles: {
      1: {
        stationId: 1,
        crossSlot: "center",
        en: "Three times a day he knelt before my open frame, facing a distant ruined home. Even after the fresh ink dried, he never once pulled me closed.",
        ta: "தொலைவில் சிதைந்த தாய்நாட்டை நோக்கி தினமும் மூன்று முறை என் திறந்த சட்டத்தின் முன் முழங்காலிட்டான். புதிய மை காய்ந்த பிறகும் என்னை ஒருபோதும் மூடவில்லை.",
        witnessAnswer: "The Open Upper Window"
      },
      2: {
        stationId: 2,
        crossSlot: "bottom",
        en: "Pressed twice into soft wax across a heavy stone—once for the throne, once for the jealous lords—I locked the sentence so no human hand could undo it.",
        ta: "கனத்த கல்லின் மேல் மென்மெழுகில் இருமுறை அழுத்தப்பட்டேன்—ஒருமுறை அரியணைக்காக, ஒருமுறை பொறாமைக்காரர்களுக்காக—எந்த மனிதக் கையும் மாற்ற முடியாதபடி தீர்ப்பை அடைத்தேன்.",
        witnessAnswer: "The Double Royal Seal"
      },
      3: {
        stationId: 3,
        crossSlot: "top",
        en: "I sent away the musicians and refused my meal. When the first pale light touched the sky, I ran with a trembling voice to call down into the dark.",
        ta: "இசைக்கலைஞர்களை அனுப்பிவிட்டு உணவை மறுத்தேன். வானில் முதல் வெளிச்சம் தோன்றியதும் நடுங்கும் குரலோடு இருண்ட குழியை நோக்கி ஓடி அழைத்தேன்.",
        witnessAnswer: "King Darius (Sleepless Night)"
      },
      4: {
        stationId: 4,
        crossSlot: "right",
        en: "Born from envy because no flaw could be found in his work, I was signed for thirty days to turn daily devotion into a death sentence.",
        ta: "அவன் பணியில் எந்தக் குறையும் காண முடியாத பொறாமையால் பிறந்தேன்; அன்றாட பக்தியை மரண தண்டனையாக மாற்ற முப்பது நாட்களுக்குக் கையொப்பமிடப்பட்டேன்.",
        witnessAnswer: "The 30-Day Royal Decree"
      },
      5: {
        stationId: 5,
        crossSlot: "left",
        en: "Hunger paced inches away from him all night long, yet an unseen watchman sealed us silent until morning proved his innocence without a single scratch.",
        ta: "இரவு முழுவதும் பசி அவனுக்கு சில அங்குல தூரத்தில் நடமாடியது; ஆயினும் காணப்படாத காவலன் எங்களை மௌனமாக்கி, காலையில் ஒரு கீறலுமின்றி அவனது குற்றமற்ற நிலையை நிரூபித்தான்.",
        witnessAnswer: "The Lions / Angel Shutting Their Mouths"
      }
    }
  }
};

export const BOX_KEYS: BoxKey[] = ["alpha", "beta", "gamma"];
export const CORE_STATIONS: CoreStationNum[] = [1, 2, 3, 4, 5];

export interface PrintableJigsawCardItem {
  uid: string;
  boxKey: BoxKey;
  boxSymbol: "α" | "β" | "γ";
  stationId: CoreStationNum;
  copyIndex: number;
  riddle: SilentWitnessRiddle;
  accentHex: string;
  accentSoftHex: string;
}

/**
 * Builds the flat list of printable cards for either 1 sample set (15 cards)
 * or the full 7-7-6 blind-draw event split (20 sets = 100 cards), filtered by box & station.
 */
export function buildPrintableJigsawCards(params: {
  boxFilter: "ALL" | BoxKey;
  stationFilter: "ALL" | CoreStationNum;
  copyMode: "sample_1" | "full_776";
}): PrintableJigsawCardItem[] {
  const boxes = params.boxFilter === "ALL" ? BOX_KEYS : [params.boxFilter];
  const stations = params.stationFilter === "ALL" ? CORE_STATIONS : [params.stationFilter];
  const out: PrintableJigsawCardItem[] = [];

  for (const bk of boxes) {
    const box = SILENT_WITNESS_BOXES[bk];
    const copies = params.copyMode === "sample_1" ? 1 : box.teamSplitCount;
    for (const stId of stations) {
      const riddle = box.riddles[stId];
      for (let c = 1; c <= copies; c++) {
        out.push({
          uid: bk + "-s" + stId + "-c" + c,
          boxKey: bk,
          boxSymbol: box.symbol,
          stationId: stId,
          copyIndex: c,
          riddle,
          accentHex: box.accentHex,
          accentSoftHex: box.accentSoftHex
        });
      }
    }
  }
  return out;
}
