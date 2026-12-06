export type FinaleZone = "Zone A" | "Zone B" | "Zone C";

export type ClueIllustrationKey =
  | "fire_altar"
  | "trumpet"
  | "lamp_jar"
  | "sling_stone"
  | "loaves_fish"
  | "dove_olive"
  | "lion_window"
  | "parted_sea"
  | "crown"
  | "chains_song"
  | "ship_storm"
  | "burning_bush"
  | "waves_walk"
  | "brick_wall"
  | "furnace"
  | "sycamore_tree"
  | "oil_road"
  | "wheat_seed"
  | "sandals_robe"
  | "shield_sword"
  | "compass";

export interface QuestTrack {
  id: number;
  zone: FinaleZone;
  story: string;
  reference: string;
  unlock_code: string;
  clues: Record<1 | 2 | 3 | 4 | 5, string>;
  clues_ta: Record<1 | 2 | 3 | 4 | 5, string>;
  illustrations: Record<1 | 2 | 3 | 4 | 5, ClueIllustrationKey>;
  finale_task: string;
  finale_checklist: [string, string, string];
}

/**
 * Strips leading debug prefixes like "[T01 · S1] " purely at render time for
 * participant-facing clue cards, while leaving the rest of the clue verbatim
 * (including ZONE A/B/C and Code: ... gameplay clues).
 */
export function stripClueDebugPrefix(raw: string): string {
  return raw.replace(/^\[T\d+\s*[·\-:]\s*S\d+\]\s*/i, "").trim();
}

export const QUEST_TRACKS: QuestTrack[] = [
  {
    id: 1,
    zone: "Zone A",
    story: "Elijah on Mount Carmel",
    reference: "1 Kings 18:30-39",
    unlock_code: "FIRE-18",
    clues: {
      1: "[T01 · S1] Fire and wind fell from heaven through the narrow answer of prayer.",
      2: "[T01 · S2] Twelve stones were rebuilt into an altar no one could reach alone.",
      3: "[T01 · S3] Four jars of water were poured three times until the trench overflowed.",
      4: "[T01 · S4] Dig the trench around the altar—then head to ZONE A when all 5 clues meet.",
      5: "[T01 · S5] Calling on the true Name of God on a mountain showdown. Code: FIRE-18."
    },
    clues_ta: {
      1: "ஜெபத்தின் பதிலாக வானத்திலிருந்து அக்கினியும் காற்றும் இறங்கி வந்தன.",
      2: "பன்னிரண்டு கற்களால் ஒரு பலிபீடம் மீண்டும் கட்டப்பட்டது; அதைத் தனியாக எட்ட முடியாது.",
      3: "நான்கு குடம் தண்ணீர் மூன்று முறை ஊற்றப்பட்டு, வாய்க்கால் நிரம்பி வழிந்தது.",
      4: "பலிபீடத்தைச் சுற்றி வாய்க்கால் வெட்டுங்கள்—5 குறிப்புகளும் சேரும்போது ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "மலையின் மேல் நடந்த சோதனையில் மெய்யான தேவனுடைய நாமத்தைக் கூப்பிட்டார். குறியீடு: FIRE-18."
    },
    illustrations: { 1: "fire_altar", 2: "fire_altar", 3: "fire_altar", 4: "fire_altar", 5: "fire_altar" },
    finale_task: "Stack a 6-cup altar, pour a splash of water into the top cup, and recite 1 Kings 18:37 together.",
    finale_checklist: ["Decoded Elijah on Mt. Carmel", "Connected water + altar + fire clues", "Completed 6-cup altar & verse"]
  },
  {
    id: 2,
    zone: "Zone B",
    story: "The Walls of Jericho",
    reference: "Joshua 6:1-20",
    unlock_code: "WALL-07",
    clues: {
      1: "[T02 · S1] A blast of breath through seven trumpets shattered what stood in the way.",
      2: "[T02 · S2] A mighty wall of stacked stone stood just across the boundary line.",
      3: "[T02 · S3] Before the city fell, Israel crossed waters piled up in a heap.",
      4: "[T02 · S4] An unbroken march around the city—report to ZONE B once all 5 clues align.",
      5: "[T02 · S5] Led by Moses' successor; silent for six days, loud on the seventh. Code: WALL-07."
    },
    clues_ta: {
      1: "ஏழு எக்காளங்களின் முழக்கம் வழியில் நின்ற தடையைத் தகர்த்தது.",
      2: "எல்லைக் கோட்டிற்கு அப்பால் அடுக்கப்பட்ட கற்களால் ஆன பலத்த மதில் நின்றது.",
      3: "பட்டணம் விழுவதற்கு முன், குவியலாக நின்ற தண்ணீரை இஸ்ரவேலர் கடந்து சென்றனர்.",
      4: "பட்டணத்தைச் சுற்றி இடைவிடாத நடைப்பயணம்—5 குறிப்புகளும் இணைந்ததும் ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "மோசேயின் வழித்தோன்றல் நடத்தினார்; ஆறு நாள் மௌனம், ஏழாம் நாள் ஆரவாரம். குறியீடு: WALL-07."
    },
    illustrations: { 1: "trumpet", 2: "brick_wall", 3: "parted_sea", 4: "trumpet", 5: "trumpet" },
    finale_task: "March silently around the Station 6 table 7 times while keeping a balloon aloft, then knock down a 3-cup wall with a shout.",
    finale_checklist: ["Decoded Walls of Jericho", "Connected 7-lap march + trumpet blast", "Completed 7 silent laps + wall drop"]
  },
  {
    id: 3,
    zone: "Zone C",
    story: "Gideon's 300",
    reference: "Judges 7:15-22",
    unlock_code: "LAMP-300",
    clues: {
      1: "[T03 · S1] Three hundred trumpets blew at once in the middle of the night.",
      2: "[T03 · S2] Clay jars were lifted and shattered to reveal what was hidden inside.",
      3: "[T03 · S3] The army was narrowed down by how the men drank water at the spring.",
      4: "[T03 · S4] Every man held his post in an unbroken ring—head to ZONE C for the finale.",
      5: "[T03 · S5] A reluctant threshing-floor judge called 'Mighty Warrior.' Code: LAMP-300."
    },
    clues_ta: {
      1: "நள்ளிரவில் முன்னூறு எக்காளங்கள் ஒரே நேரத்தில் முழங்கின.",
      2: "உள்ளே மறைந்திருந்த ஒளியை வெளிப்படுத்த மண்பானைகள் உயர்த்தப்பட்டு உடைக்கப்பட்டன.",
      3: "நீரூற்றில் தண்ணீர் குடித்த விதத்தைக் கொண்டு படை சுருக்கப்பட்டது.",
      4: "ஒவ்வொருவரும் தங்கள் இடத்தில் உறுதியாக நின்றனர்—இறுதிப் போட்டிக்கு ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "போரடிக்கும் களத்தில் 'பராக்கிரமசாலியே' என்று அழைக்கப்பட்ட நியாயாதிபதி. குறியீடு: LAMP-300."
    },
    illustrations: { 1: "trumpet", 2: "lamp_jar", 3: "lamp_jar", 4: "lamp_jar", 5: "lamp_jar" },
    finale_task: "Hide a glowing phone flashlight under 3 stacked cups; on host's count, knock them over to reveal the light and shout 'A sword for the Lord!'",
    finale_checklist: ["Decoded Gideon's 300", "Connected water test + jars + light", "Revealed hidden light on cue"]
  },
  {
    id: 4,
    zone: "Zone A",
    story: "David and Goliath",
    reference: "1 Samuel 17:40-50",
    unlock_code: "SLING-05",
    clues: {
      1: "[T04 · S1] One aimed shot flew straight through the air to bring down a giant.",
      2: "[T04 · S2] Two armies stood behind opposing lines across the valley floor.",
      3: "[T04 · S3] Five smooth stones were chosen from the cool water of a stream.",
      4: "[T04 · S4] The shepherd ran toward the battle line—proceed to ZONE A after Station 5.",
      5: "[T04 · S5] 'You come with sword and spear, I come in the Name of the Lord.' Code: SLING-05."
    },
    clues_ta: {
      1: "குறிவைத்து எறியப்பட்ட ஒரு கல் காற்றில் பறந்து ராட்சதனை வீழ்த்தியது.",
      2: "பள்ளத்தாக்கின் இருபுறமும் இரண்டு படைகள் எதிர் எதிர் கோடுகளில் நின்றன.",
      3: "ஆற்றின் குளிர்ந்த நீரிலிருந்து ஐந்து கூழாங்கற்கள் தேர்ந்தெடுக்கப்பட்டன.",
      4: "மேய்ப்பன் போர்க்களத்தை நோக்கி ஓடினான்—5 குறிப்புகளும் முடிந்ததும் ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "'நீ பட்டயத்தோடும் ஈட்டியோடும் வருகிறாய்; நான் கர்த்தரின் நாமத்திலே வருகிறேன்.' குறியீடு: SLING-05."
    },
    illustrations: { 1: "sling_stone", 2: "sling_stone", 3: "sling_stone", 4: "sling_stone", 5: "sling_stone" },
    finale_task: "Write 5 faith words on index cards, then toss 1 ping-pong ball/pebble into a target cup from behind the tape line.",
    finale_checklist: ["Decoded David & Goliath", "Connected 5 stones + valley line", "Landed target cup toss"]
  },
  {
    id: 5,
    zone: "Zone B",
    story: "Feeding the Five Thousand",
    reference: "John 6:1-14",
    unlock_code: "LOAF-052",
    clues: {
      1: "[T05 · S1] A small offering released into Jesus' hands multiplied beyond measure.",
      2: "[T05 · S2] The disciples reached out across rows of seated crowds to distribute.",
      3: "[T05 · S3] It happened beside the Sea of Galilee with twelve baskets left over.",
      4: "[T05 · S4] Passed hand to hand so no one was missed—go to ZONE B at the end.",
      5: "[T05 · S5] A boy shared five barley loaves and two small fish. Code: LOAF-052."
    },
    clues_ta: {
      1: "இயேசுவின் கரத்தில் கொடுக்கப்பட்ட சிறிய காணிக்கை அளவின்றிப் பெருகியது.",
      2: "அமர்ந்திருந்த திரளான மக்களுக்கு சீஷர்கள் வரிசையாகப் பகிர்ந்து கொடுத்தனர்.",
      3: "கலிலேயா கடற்கரையில் நடந்த இதில் பன்னிரண்டு கூடைகள் மீதியாக எடுக்கப்பட்டன.",
      4: "யாரும் விடுபடாமல் கையிலிருந்து கைக்குப் பகிரப்பட்டது—இறுதியில் ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "ஒரு சிறுவன் ஐந்து வாற்கோதுமை அப்பங்களையும் இரண்டு சிறிய மீன்களையும் கொடுத்தான். குறியீடு: LOAF-052."
    },
    illustrations: { 1: "loaves_fish", 2: "loaves_fish", 3: "loaves_fish", 4: "loaves_fish", 5: "loaves_fish" },
    finale_task: "Label 5 'loaf' cards and 2 'fish' cards, place them into 3 cups evenly while reciting John 6:35 ('I am the bread of life').",
    finale_checklist: ["Decoded Feeding the 5,000", "Connected passing + multiplication", "Distributed 5 loaves & 2 fish cards"]
  },
  {
    id: 6,
    zone: "Zone C",
    story: "Noah's Ark",
    reference: "Genesis 6-8",
    unlock_code: "ARK-040",
    clues: {
      1: "[T06 · S1] A dove flew out into the wind and returned with an olive leaf.",
      2: "[T06 · S2] Built timber by timber according to exact measurements before a drop fell.",
      3: "[T06 · S3] Forty days and forty nights of rising waters covered the earth.",
      4: "[T06 · S4] Two by two they entered in steady order—head to ZONE C when ready.",
      5: "[T06 · S5] A righteous builder who received the rainbow covenant. Code: ARK-040."
    },
    clues_ta: {
      1: "ஒரு புறா காற்றில் பறந்து சென்று ஒலிவ இலையுடன் திரும்பி வந்தது.",
      2: "ஒரு துளி மழை விழும் முன்பே சரியான அளவுகளின்படி மரத்தால் கட்டப்பட்டது.",
      3: "நாற்பது பகலும் நாற்பது இரவும் பெருகிய வெள்ளம் பூமியை மூடியது.",
      4: "இரண்டு இரண்டாக வரிசையாக உள்ளே சென்றன—தயாரானதும் ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "வானவில் உடன்படிக்கையைப் பெற்ற நீதிமானான பேழை கட்டியவர். குறியீடு: ARK-040."
    },
    illustrations: { 1: "dove_olive", 2: "dove_olive", 3: "waves_walk", 4: "dove_olive", 5: "dove_olive" },
    finale_task: "Blindfold one teammate; the other two guide them by voice to pair 6 animal cards (3 pairs) and drop them into the 'ark' cup/box.",
    finale_checklist: ["Decoded Noah's Ark", "Connected rising water + dove", "Paired 3 animal sets blindfolded"]
  },
  {
    id: 7,
    zone: "Zone A",
    story: "Daniel in the Lions' Den",
    reference: "Daniel 6:10-23",
    unlock_code: "LION-06",
    clues: {
      1: "[T07 · S1] Three times a day he prayed toward an open window facing Jerusalem.",
      2: "[T07 · S2] A stone was rolled over the mouth of the pit and sealed by the king.",
      3: "[T07 · S3] Not a single scratch was found on him when morning broke.",
      4: "[T07 · S4] Unbroken faithfulness under a royal decree—report to ZONE A next.",
      5: "[T07 · S5] An angel shut the mouths of hungry beasts all night long. Code: LION-06."
    },
    clues_ta: {
      1: "எருசலேமை நோக்கித் திறந்திருந்த ஜன்னல் வழியே தினமும் மூன்று முறை ஜெபித்தார்.",
      2: "கெபியின் வாசலில் ஒரு கல் உருட்டி வைக்கப்பட்டு ராஜாவால் முத்திரையிடப்பட்டது.",
      3: "விடிந்தபோது அவர் உடலில் ஒரு சிறு காயம் கூடக் காணப்படவில்லை.",
      4: "ராஜ கட்டளையின் மத்தியிலும் மாறாத உண்மை—அடுத்து ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "ஒரு தூதன் இரவு முழுவதும் பசித்த சிங்கங்களின் வாய்களைக் கட்டினார். குறியீடு: LION-06."
    },
    illustrations: { 1: "lion_window", 2: "lion_window", 3: "lion_window", 4: "lion_window", 5: "lion_window" },
    finale_task: "One teammate stays completely silent and still inside a taped circle for 20s while the other two write and arrange F-A-I-T-H-F-U-L on cards.",
    finale_checklist: ["Decoded Daniel in Lions' Den", "Connected open window + steadfastness", "20s silence + spelled FAITHFUL"]
  },
  {
    id: 8,
    zone: "Zone B",
    story: "Crossing the Red Sea",
    reference: "Exodus 14:13-31",
    unlock_code: "SEA-014",
    clues: {
      1: "[T08 · S1] A strong east wind blew all night long to drive back the deep.",
      2: "[T08 · S2] Walls stood on the left and on the right while Israel stepped forward.",
      3: "[T08 · S3] Waters parted so an entire nation walked through on dry ground.",
      4: "[T08 · S4] Keep moving forward along the dry path—head to ZONE B for Station 6.",
      5: "[T08 · S5] 'Stand firm and see the deliverance the Lord will bring.' Code: SEA-014."
    },
    clues_ta: {
      1: "இரவு முழுவதும் வீசிய பலத்த கீழ்க்காற்று ஆழ்கடலைப் பின்னோக்கித் தள்ளியது.",
      2: "இடப்புறமும் வலப்புறமும் தண்ணீர் மதிலாக நிற்க இஸ்ரவேலர் முன்னேறினர்.",
      3: "தண்ணீர் இரண்டாகப் பிளந்து, ஒரு முழு தேசமும் வெட்டாந்தரையில் நடந்தது.",
      4: "உலர்ந்த பாதையில் தொடர்ந்து முன்னேறுங்கள்—இறுதிக்கு ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "'நின்றுகொண்டு கர்த்தர் உங்களுக்குச் செய்யும் இரட்சிப்பைப் பாருங்கள்.' குறியீடு: SEA-014."
    },
    illustrations: { 1: "parted_sea", 2: "parted_sea", 3: "parted_sea", 4: "parted_sea", 5: "parted_sea" },
    finale_task: "Line up 2 parallel rows of 5 cups ('walls of water') and roll a ball straight down the dry path without knocking over a single cup.",
    finale_checklist: ["Decoded Crossing the Red Sea", "Connected east wind + parted water", "Rolled ball cleanly between cup walls"]
  },
  {
    id: 9,
    zone: "Zone C",
    story: "Esther Before the King",
    reference: "Esther 4:14-5:3",
    unlock_code: "CROWN-04",
    clues: {
      1: "[T09 · S1] Three days of fasting and prayer prepared her for one decisive moment.",
      2: "[T09 · S2] Stepping past the inner-court line uninvited risked her very life.",
      3: "[T09 · S3] She hosted two banquets to reveal the truth and save her people.",
      4: "[T09 · S4] Courageous timing from start to finish—proceed to ZONE C after S5.",
      5: "[T09 · S5] 'Perhaps you have come to royal position for such a time as this.' Code: CROWN-04."
    },
    clues_ta: {
      1: "மூன்று நாள் உபவாசமும் ஜெபமும் அந்த முக்கிய தருணத்திற்கு அவளை ஆயத்தப்படுத்தியது.",
      2: "அழைக்கப்படாமல் உள் முற்றத்தின் எல்லையைத் தாண்டுவது உயிருக்கே ஆபத்தாக இருந்தது.",
      3: "உண்மையை வெளிப்படுத்தி தன் மக்களைக் காக்க இரண்டு விருந்துகளை ஆயத்தம் செய்தாள்.",
      4: "தொடக்கம் முதல் முடிவு வரை துணிவான நேரம்—அனைத்தும் முடிந்ததும் ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "'இப்படிப்பட்ட காலத்திற்காகவே நீ ராஜமேன்மைக்கு வந்திருக்கலாம்.' குறியீடு: CROWN-04."
    },
    illustrations: { 1: "crown", 2: "crown", 3: "crown", 4: "crown", 5: "crown" },
    finale_task: "Balance a paper cup 'crown' on one teammate's head while they walk 5 steps to the host table and recite Esther 4:14 without dropping it.",
    finale_checklist: ["Decoded Queen Esther", "Connected crossing the court line", "Walked 5 steps balancing cup crown"]
  },
  {
    id: 10,
    zone: "Zone A",
    story: "Paul and Silas in Prison",
    reference: "Acts 16:25-34",
    unlock_code: "SONG-16",
    clues: {
      1: "[T10 · S1] Midnight hymns and prayers rose into the air inside an inner cell.",
      2: "[T10 · S2] Chains fell off and prison doors flew open without anyone fleeing.",
      3: "[T10 · S3] That very hour the jailer washed their wounds and was baptized in water.",
      4: "[T10 · S4] Their witness stayed unbroken in the dark—go to ZONE A for the finale.",
      5: "[T10 · S5] Two missionaries singing in Philippi when an earthquake struck. Code: SONG-16."
    },
    clues_ta: {
      1: "நள்ளிரவில் உட்புறச் சிறைச்சாலையிலிருந்து துதிப்பாடல்களும் ஜெபமும் எழும்பின.",
      2: "விலங்குகள் கழன்று சிறைக் கதவுகள் திறந்தும் யாரும் தப்பி ஓடவில்லை.",
      3: "அந்த நேரத்திலேயே சிறைச்சாலைக்காரன் காயங்களைக் கழுவி ஞானஸ்நானம் பெற்றான்.",
      4: "இருளிலும் அவர்களின் சாட்சி முறியவில்லை—இறுதிக்கு ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "பிலிப்பி சிறையில் பூமியதிர்ச்சி உண்டானபோது பாடிக்கொண்டிருந்த இரு ஊழியர்கள். குறியீடு: SONG-16."
    },
    illustrations: { 1: "chains_song", 2: "chains_song", 3: "chains_song", 4: "chains_song", 5: "chains_song" },
    finale_task: "Link elbows back-to-back as a 'chained' trio, sing 1 line of a worship chorus together, then untangle without letting go of a balloon.",
    finale_checklist: ["Decoded Paul & Silas in Prison", "Connected midnight song + baptism", "Completed chained chorus & balloon hold"]
  },
  {
    id: 11,
    zone: "Zone B",
    story: "Jonah and the Great Fish",
    reference: "Jonah 1-3",
    unlock_code: "DEEP-03",
    clues: {
      1: "[T11 · S1] A violent wind hurled against the sea stopped a ship fleeing to Tarshish.",
      2: "[T11 · S2] Sailors threw cargo over the line trying to keep the vessel afloat.",
      3: "[T11 · S3] Three days and three nights beneath the waves led to a second chance.",
      4: "[T11 · S4] Turned back onto the path to Nineveh—head to ZONE B when done.",
      5: "[T11 · S5] A reluctant prophet swallowed in the deep who finally obeyed. Code: DEEP-03."
    },
    clues_ta: {
      1: "கடலில் வீசிய பெருங்காற்று தர்ஷீஸுக்கு ஓடிய கப்பலைத் தடுத்தது.",
      2: "கப்பலைக் காப்பாற்ற மாலுமிகள் சரக்குகளை கடலில் தூக்கி எறிந்தனர்.",
      3: "அலைகளுக்குக் கீழே மூன்று பகலும் மூன்று இரவும் இருந்தபின் இரண்டாம் வாய்ப்பு கிடைத்தது.",
      4: "நினிவே செல்லும் பாதைக்குத் திரும்பினார்—முடிந்ததும் ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "ஆழத்தில் விழுங்கப்பட்டு பின்னர் கீழ்ப்படிந்த தீர்க்கதரிசி. குறியீடு: DEEP-03."
    },
    illustrations: { 1: "ship_storm", 2: "ship_storm", 3: "ship_storm", 4: "ship_storm", 5: "ship_storm" },
    finale_task: "Toss 3 crumpled paper 'prayers' from 2m into a bucket while one teammate holds a flashlight overhead, then state Jonah's city ('Nineveh').",
    finale_checklist: ["Decoded Jonah & the Great Fish", "Connected storm wind + waves", "Landed 3 prayers & named Nineveh"]
  },
  {
    id: 12,
    zone: "Zone C",
    story: "Moses and the Burning Bush",
    reference: "Exodus 3:1-14",
    unlock_code: "BUSH-03",
    clues: {
      1: "[T12 · S1] Flames danced in the desert air yet the bush was never consumed.",
      2: "[T12 · S2] 'Do not come any closer—take off your sandals, this ground is holy.'",
      3: "[T12 · S3] Later, a staff would strike rock so water gushed for a thirsty people.",
      4: "[T12 · S4] Called from Midian back to Egypt—report to ZONE C after Station 5.",
      5: "[T12 · S5] God revealed His eternal Name: 'I AM WHO I AM.' Code: BUSH-03."
    },
    clues_ta: {
      1: "வனாந்தரத்தில் நெருப்பு எரிந்தும் அந்த முட்செடி வெந்துபோகவே இல்லை.",
      2: "'இங்கே கிட்டிச் சேராதே; உன் பாதரட்சைகளைக் கழற்றிப்போடு, இந்த இடம் பரிசுத்த பூமி.'",
      3: "பின்னர் கோலினால் கன்மலையை அடித்தபோது தாகமுள்ள மக்களுக்குத் தண்ணீர் பாய்ந்தது.",
      4: "மீதியானிலிருந்து எகிப்துக்கு அழைக்கப்பட்டார்—முடிந்ததும் ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "தேவன் தமது நித்திய நாமத்தை வெளிப்படுத்தினார்: 'இருக்கிறவராக இருக்கிறேன்.' குறியீடு: BUSH-03."
    },
    illustrations: { 1: "burning_bush", 2: "burning_bush", 3: "burning_bush", 4: "burning_bush", 5: "burning_bush" },
    finale_task: "Form a glowing 'bush' by shining a phone flashlight through a 3-cup pyramid, step back behind the line, and declare God's Name from Exodus 3:14.",
    finale_checklist: ["Decoded Moses & Burning Bush", "Connected holy boundary + Name", "Built lit cup bush & declared I AM"]
  },
  {
    id: 13,
    zone: "Zone A",
    story: "Peter Walks on Water",
    reference: "Matthew 14:22-33",
    unlock_code: "WAVE-14",
    clues: {
      1: "[T13 · S1] When he looked at the strong wind, fear began to pull him down.",
      2: "[T13 · S2] Stepping out over the side of the boat took trust beyond the edge.",
      3: "[T13 · S3] Walking across stormy waves toward the One who called 'Come.'",
      4: "[T13 · S4] Eyes fixed straight ahead on the path—head to ZONE A for Station 6.",
      5: "[T13 · S5] 'Lord, save me!' Immediately Jesus reached out His hand. Code: WAVE-14."
    },
    clues_ta: {
      1: "பலத்த காற்றைப் பார்த்தபோது பயம் அவரைக் கீழே அமிழ்த்தத் தொடங்கியது.",
      2: "படகின் விளிம்பைத் தாண்டி இறங்குவதற்கு ஆழமான நம்பிக்கை தேவைப்பட்டது.",
      3: "'வா' என்று அழைத்தவரை நோக்கிப் புயல் அலைகளின் மேல் நடந்தார்.",
      4: "கண்களை நேராகப் பாதையில் பதித்து நடங்கள்—இறுதிக்கு ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "'ஆண்டவரே, என்னை இரட்சியும்!' உடனே இயேசு தமது கையை நீட்டினார். குறியீடு: WAVE-14."
    },
    illustrations: { 1: "waves_walk", 2: "waves_walk", 3: "waves_walk", 4: "waves_walk", 5: "waves_walk" },
    finale_task: "Walk heel-to-toe across a 3-meter taped line while keeping eyes locked on a teammate holding a card ('JESUS') and balancing a balloon.",
    finale_checklist: ["Decoded Peter Walks on Water", "Connected wind + stepping over edge", "Completed heel-to-toe walk with balloon"]
  },
  {
    id: 14,
    zone: "Zone B",
    story: "Nehemiah Rebuilds the Wall",
    reference: "Nehemiah 2-6",
    unlock_code: "BRICK-52",
    clues: {
      1: "[T14 · S1] A silent arrow-prayer breathed before the king opened the way home.",
      2: "[T14 · S2] Families stood side by side along the line rebuilding every gate.",
      3: "[T14 · S3] Completed in just fifty-two days despite mockery and opposition.",
      4: "[T14 · S4] Every family linked their section seamlessly—proceed to ZONE B.",
      5: "[T14 · S5] A royal cupbearer who said, 'I am doing a great work and cannot come down.' Code: BRICK-52."
    },
    clues_ta: {
      1: "ராஜாவுக்கு முன்பாகச் செய்த மௌன ஜெபம் தாய்நாட்டிற்கு வழியைத் திறந்தது.",
      2: "ஒவ்வொரு வாசலையும் கட்ட குடும்பங்கள் வரிசையாகப் பக்கத்தில் நின்றன.",
      3: "பரிகாசமும் எதிர்ப்பும் இருந்தும் ஐம்பத்திரண்டு நாட்களில் பணி முடிந்தது.",
      4: "ஒவ்வொரு குடும்பமும் தங்கள் பகுதியை இணைத்துக் கட்டின—ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "'நான் பெரிய வேலையைச் செய்கிறேன், இறங்கி வர முடியாது' என்ற ராஜாவின் பானபாத்திரக்காரன். குறியீடு: BRICK-52."
    },
    illustrations: { 1: "brick_wall", 2: "brick_wall", 3: "brick_wall", 4: "brick_wall", 5: "brick_wall" },
    finale_task: "Build a 6-cup wall using only ONE hand per teammate (other hand behind back, 'sword & trowel' style) in under 45 seconds.",
    finale_checklist: ["Decoded Nehemiah's Wall", "Connected side-by-side building", "Built 6-cup wall one-handed"]
  },
  {
    id: 15,
    zone: "Zone C",
    story: "Shadrach, Meshach, and Abednego",
    reference: "Daniel 3:16-28",
    unlock_code: "FOUR-03",
    clues: {
      1: "[T15 · S1] Not even the smell of smoke clung to them when they walked out.",
      2: "[T15 · S2] Three friends refused to bow when the golden statue stood tall.",
      3: "[T15 · S3] Heated seven times hotter, yet they stood unbound inside the blaze.",
      4: "[T15 · S4] Three went in, a Fourth walked with them—head to ZONE C next.",
      5: "[T15 · S5] 'Even if He does not, we will not serve your gods.' Code: FOUR-03."
    },
    clues_ta: {
      1: "அவர்கள் வெளியே வந்தபோது புகை வாசனை கூட அவர்கள் மேல் இல்லை.",
      2: "உயர்ந்த பொற்சிலைக்கு முன்பாக மூன்று நண்பர்களும் பணிய மறுத்தனர்.",
      3: "ஏழு மடங்கு சூடாக்கப்பட்ட சூளையில் கட்டவிழ்க்கப்பட்டு நின்றனர்.",
      4: "மூன்று பேர் உள்ளே சென்றனர், நான்காமவர் அவர்களுடன் நடந்தார்—ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "'அவர் தப்புவிக்காவிட்டாலும் உம்முடைய தேவர்களைச் சேவிப்பதில்லை.' குறியீடு: FOUR-03."
    },
    illustrations: { 1: "furnace", 2: "furnace", 3: "furnace", 4: "furnace", 5: "furnace" },
    finale_task: "Stand together as a trio holding 3 cups + 1 extra 'Fourth' cup balanced on top of a single index card bridge for 10 full seconds.",
    finale_checklist: ["Decoded Fiery Furnace trio", "Connected 3 friends + Fourth figure", "Held 4-cup bridge for 10 seconds"]
  },
  {
    id: 16,
    zone: "Zone A",
    story: "Zacchaeus in the Sycamore Tree",
    reference: "Luke 19:1-10",
    unlock_code: "TREE-19",
    clues: {
      1: "[T16 · S1] Climbed high above the crowd just to catch a glimpse of Jesus.",
      2: "[T16 · S2] Reached beyond his short stature to see over the human wall.",
      3: "[T16 · S3] Repaid four times over what he had cheated and gave half to the poor.",
      4: "[T16 · S4] Ran ahead along the road through Jericho—report to ZONE A.",
      5: "[T16 · S5] Jesus looked up and called him by name: 'Come down immediately!' Code: TREE-19."
    },
    clues_ta: {
      1: "இயேசுவை ஒருமுறை பார்க்க கூட்டத்திற்கு மேலே மரத்தில் ஏறினார்.",
      2: "குள்ளமாக இருந்ததால் மனிதச் சுவருக்கு மேலே பார்க்க உயரமாக எட்டினார்.",
      3: "அநியாயமாய் வாங்கியதை நான்கு மடங்காகத் திருப்பி, பாதியை ஏழைகளுக்குக் கொடுத்தார்.",
      4: "எரிகோ வழியில் முன்னால் ஓடினார்—இறுதிக்கு ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "இயேசு அண்ணாந்து பார்த்து பெயர் சொல்லி அழைத்தார்: 'சீக்கிரமாய் இறங்கி வா!' குறியீடு: TREE-19."
    },
    illustrations: { 1: "sycamore_tree", 2: "sycamore_tree", 3: "sycamore_tree", 4: "sycamore_tree", 5: "sycamore_tree" },
    finale_task: "Stack a 4-cup tall tower ('sycamore tree'), write 'LUKE 19:10' on a card, and place it gently on the top cup without toppling it.",
    finale_checklist: ["Decoded Zacchaeus", "Connected climbing high + called by name", "Balanced Luke 19:10 on 4-cup tower"]
  },
  {
    id: 17,
    zone: "Zone B",
    story: "The Good Samaritan",
    reference: "Luke 10:25-37",
    unlock_code: "MERCY-10",
    clues: {
      1: "[T17 · S1] Compassion moved him when others passed by on the other side.",
      2: "[T17 · S2] He crossed the dividing line to lift up a wounded stranger.",
      3: "[T17 · S3] He poured oil and wine on the wounds and bandaged them with care.",
      4: "[T17 · S4] On the road from Jerusalem to Jericho—head to ZONE B for Station 6.",
      5: "[T17 · S5] 'Go and do likewise'—who proved to be a true neighbor? Code: MERCY-10."
    },
    clues_ta: {
      1: "மற்றவர்கள் பக்கமாக விலகிப் போனபோது மனதுருக்கம் அவனை அசைத்தது.",
      2: "காயப்பட்ட அந்நியனைத் தூக்கிவிட பிரிவினைக் கோட்டைத் தாண்டிச் சென்றான்.",
      3: "காயங்களில் எண்ணெயும் திராட்சரசமும் ஊற்றி அன்புடன் கட்டினான்.",
      4: "எருசலேமிலிருந்து எரிகோ செல்லும் வழியில்—இறுதிக்கு ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "'நீயும் போய் அந்தப்படியே செய்'—உண்மையான அயலான் யார்? குறியீடு: MERCY-10."
    },
    illustrations: { 1: "oil_road", 2: "oil_road", 3: "oil_road", 4: "oil_road", 5: "oil_road" },
    finale_task: "Two teammates carry the third (or link arms to guide them blindfolded) from the start mark to the host table carrying a full cup of water without spilling.",
    finale_checklist: ["Decoded Good Samaritan", "Connected crossing line + pouring oil/wine", "Transported water cup safely together"]
  },
  {
    id: 18,
    zone: "Zone C",
    story: "The Parable of the Sower",
    reference: "Matthew 13:1-23",
    unlock_code: "SEED-100",
    clues: {
      1: "[T18 · S1] Seed scattered by the wind fell on path, rock, thorns, and good soil.",
      2: "[T18 · S2] Only roots that reached deep survived the scorching midday sun.",
      3: "[T18 · S3] Good soil drank in the rain and produced thirty, sixty, or a hundredfold.",
      4: "[T18 · S4] Guard the heart along the path—proceed to ZONE C after Station 5.",
      5: "[T18 · S5] 'Whoever has ears, let them hear'—a farming parable of the Kingdom. Code: SEED-100."
    },
    clues_ta: {
      1: "விதைக்கப்பட்ட விதை வழி, பாறை, முள் மற்றும் நல்ல நிலத்தில் விழுந்தது.",
      2: "ஆழமாக வேரூன்றியவை மட்டுமே வெயிலில் வாடாமல் நிலைத்து நின்றன.",
      3: "நல்ல நிலம் மழையைப் பெற்று முப்பது, அறுபது, நூறு மடங்கு பலன் தந்தது.",
      4: "வழியில் இருதயத்தைக் காத்துக்கொள்ளுங்கள்—முடிந்ததும் ZONE C பகுதிக்குச் செல்லுங்கள்.",
      5: "'கேட்கிறதற்குக் காதுள்ளவன் கேட்கக்கடவன்'—பரலோக ராஜ்யத்தின் உவமை. குறியீடு: SEED-100."
    },
    illustrations: { 1: "wheat_seed", 2: "wheat_seed", 3: "wheat_seed", 4: "wheat_seed", 5: "wheat_seed" },
    finale_task: "Label 4 cups (Path, Rocky, Thorns, Good Soil) and bounce/toss 3 balls/pebbles into the 'Good Soil' cup while naming what the seed represents (Word of God).",
    finale_checklist: ["Decoded Parable of the Sower", "Connected 4 soils + deep roots", "Landed 3 seeds in Good Soil cup"]
  },
  {
    id: 19,
    zone: "Zone A",
    story: "The Prodigal Son",
    reference: "Luke 15:11-32",
    unlock_code: "HOME-15",
    clues: {
      1: "[T19 · S1] While he was still a long way off, the father ran to embrace him.",
      2: "[T19 · S2] Returning across the threshold brought a robe, a ring, and sandals.",
      3: "[T19 · S3] Empty and hungry in a distant land, he came to his senses and turned back.",
      4: "[T19 · S4] The long road home ended in celebration—report to ZONE A.",
      5: "[T19 · S5] 'This son of mine was dead and is alive again; lost and is found.' Code: HOME-15."
    },
    clues_ta: {
      1: "அவன் தூரத்தில் வரும்போதே தகப்பன் ஓடிச் சென்று அவனைக் கட்டிக்கொண்டார்.",
      2: "வீட்டு வாசலைத் தாண்டித் திரும்பியபோது வஸ்திரம், மோதிரம், பாதரட்சை கிடைத்தன.",
      3: "தூர தேசத்தில் பசியோடு இருந்தபோது புத்தி தெளிந்து திரும்பி வந்தான்.",
      4: "வீடு திரும்பிய நீண்ட பயணம் கொண்டாட்டத்தில் முடிந்தது—ZONE A பகுதிக்குச் செல்லுங்கள்.",
      5: "'என் குமாரன் மரித்தான், திரும்ப உயிர்த்தான்; காணாமற்போனான், திரும்பக் காணப்பட்டான்.' குறியீடு: HOME-15."
    },
    illustrations: { 1: "sandals_robe", 2: "sandals_robe", 3: "sandals_robe", 4: "sandals_robe", 5: "sandals_robe" },
    finale_task: "Write ROBE, RING, SANDALS on 3 cards; relay them one by one from 3m away to the host table and shout Luke 15:24 together.",
    finale_checklist: ["Decoded Prodigal Son", "Connected long road home + welcome", "Relayed Robe, Ring & Sandals cards"]
  },
  {
    id: 20,
    zone: "Zone B",
    story: "The Full Armor of God",
    reference: "Ephesians 6:10-18",
    unlock_code: "SHIELD-6",
    clues: {
      1: "[T20 · S1] Pray in the Spirit on all occasions with alertness and endurance.",
      2: "[T20 · S2] Stand firm behind the line with belt, breastplate, and shield locked.",
      3: "[T20 · S3] The shield of faith extinguishes every flaming arrow aimed your way.",
      4: "[T20 · S4] Feet fitted with readiness for the gospel of peace—head to ZONE B.",
      5: "[T20 · S5] Helmet of salvation and the Sword of the Spirit, which is God's Word. Code: SHIELD-6."
    },
    clues_ta: {
      1: "எந்த சமயத்திலும் ஆவியினாலே விழிப்புடனும் உறுதியுடனும் ஜெபம் பண்ணுங்கள்.",
      2: "கச்சை, மார்க்கவசம், கேடகத்துடன் கோட்டிற்குப் பின்னால் உறுதியாக நில்லுங்கள்.",
      3: "விசுவாசம் என்னும் கேடகம் உங்களை நோக்கி வரும் அக்கினியாஸ்திரங்களை அவித்துப்போடும்.",
      4: "சமாதானத்தின் சுவிசேஷத்திற்குரிய ஆயத்தத்தைக் கால்களில் தொடுத்து—ZONE B பகுதிக்குச் செல்லுங்கள்.",
      5: "இரட்சிப்பின் தலைச்சீராவும் தேவவசனமாகிய ஆவியின் பட்டயமும். குறியீடு: SHIELD-6."
    },
    illustrations: { 1: "shield_sword", 2: "shield_sword", 3: "shield_sword", 4: "shield_sword", 5: "shield_sword" },
    finale_task: "Name all 6 pieces of the Armor of God while tapping a balloon back and forth 6 times without letting it touch the floor.",
    finale_checklist: ["Decoded Full Armor of God", "Connected standing firm + shield", "Named all 6 pieces during 6 balloon taps"]
  }
];

export function getQuestTrack(teamNumber: number, questTrackId?: number | null): QuestTrack {
  const rawId = questTrackId ?? ((Math.max(1, teamNumber) - 1) % QUEST_TRACKS.length) + 1;
  const idx = ((rawId - 1) % QUEST_TRACKS.length + QUEST_TRACKS.length) % QUEST_TRACKS.length;
  return QUEST_TRACKS[idx]!;
}

export function getClueForStation(track: QuestTrack, stationId: number): string | null {
  if (stationId >= 1 && stationId <= 5) {
    return track.clues[stationId as 1 | 2 | 3 | 4 | 5];
  }
  return null;
}

export function getClueTamilForStation(track: QuestTrack, stationId: number): string | null {
  if (stationId >= 1 && stationId <= 5) {
    return track.clues_ta[stationId as 1 | 2 | 3 | 4 | 5];
  }
  return null;
}

export function getClueIllustrationForStation(
  track: QuestTrack,
  stationId: number
): ClueIllustrationKey {
  if (stationId >= 1 && stationId <= 5) {
    return track.illustrations[stationId as 1 | 2 | 3 | 4 | 5] ?? "compass";
  }
  return "compass";
}
