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
 * participant-facing clue cards, while keeping ZONE and Code verbatim.
 */
export function stripClueDebugPrefix(raw: string): string {
  return raw.replace(/^\[T\d+\s*[·\-:]\s*S\d+\]\s*/i, "").trim();
}

export const QUEST_TRACKS: QuestTrack[] = [
  {
    id: 1,
    zone: "Zone A",
    story: "Elijah on Mount Carmel",
    reference: "1 Kings 18",
    unlock_code: "FIRE-18",
    clues: {
      1: "Fire fell from heaven right after one bold prophet prayed.",
      2: "He stacked 12 stones to rebuild a broken mountain altar.",
      3: "He poured jars of water over the altar until it soaked.",
      4: "Water filled the trench around the altar — go to ZONE A (High Ground).",
      5: "Elijah proved the true God with fire on Mount Carmel. Code: FIRE-18."
    },
    clues_ta: {
      1: "ஒரு தீர்க்கதரிசி ஜெபித்த உடனே வானத்திலிருந்து நெருப்பு இறங்கியது.",
      2: "உடைந்த பலிபீடத்தைக் கட்ட அவர் 12 கற்களை அடுக்கினார்.",
      3: "பலிபீடம் முழுக்க நனையும் வரை குடங்களில் தண்ணீர் ஊற்றினார்.",
      4: "பலிபீடத்தைச் சுற்றித் தண்ணீர் நிரம்பியது — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "கர்மேல் மலையில் அக்கினியால் தேவனை நிரூபித்த எலியா. குறியீடு: FIRE-18."
    },
    illustrations: { 1: "fire_altar", 2: "fire_altar", 3: "fire_altar", 4: "fire_altar", 5: "fire_altar" },
    finale_task: "Stack a 6-cup altar, pour a splash of water into the top cup, and shout 'The Lord is God!' together.",
    finale_checklist: ["Named Elijah / Mt. Carmel", "Brought Zone A token", "Built 6-cup altar & shouted"]
  },
  {
    id: 2,
    zone: "Zone B",
    story: "The Walls of Jericho",
    reference: "Joshua 6",
    unlock_code: "WALL-07",
    clues: {
      1: "Seven loud trumpets blew and a giant city wall crashed down.",
      2: "A huge stone wall blocked the people from entering the city.",
      3: "Right before this city, the Jordan River stopped so they crossed.",
      4: "They marched around the city 7 times — go to ZONE B (Outer Wall).",
      5: "Joshua led the march until Jericho's walls fell flat. Code: WALL-07."
    },
    clues_ta: {
      1: "ஏழு எக்காளங்கள் முழங்கியதும் பெரிய நகரத்தின் மதில் இடிந்து விழுந்தது.",
      2: "மக்கள் உள்ளே நுழைய முடியாமல் பெரிய கல் மதில் தடுத்தது.",
      3: "இந்த நகரத்திற்கு முன் யோர்தான் நதி நின்று அவர்கள் கடந்தனர்.",
      4: "நகரத்தை 7 முறை சுற்றி வந்தனர் — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "யோசுவா நடத்திய பயணத்தில் எரிகோ மதில் இடிந்தது. குறியீடு: WALL-07."
    },
    illustrations: { 1: "trumpet", 2: "brick_wall", 3: "parted_sea", 4: "trumpet", 5: "trumpet" },
    finale_task: "March silently around the Station 6 table 7 times keeping a balloon up, then knock down a 3-cup wall with a shout.",
    finale_checklist: ["Named Walls of Jericho", "Brought Zone B token", "7 silent laps + knocked cup wall"]
  },
  {
    id: 3,
    zone: "Zone C",
    story: "Gideon's 300",
    reference: "Judges 7",
    unlock_code: "LAMP-300",
    clues: {
      1: "Three hundred trumpets blasted together in the dark of night.",
      2: "Soldiers smashed clay jars to shine hidden torches all at once.",
      3: "God picked only 300 men by how they drank water at a stream.",
      4: "The 300 men surrounded the camp — go to ZONE C (Inner Room).",
      5: "Gideon won a huge battle using torches and clay jars. Code: LAMP-300."
    },
    clues_ta: {
      1: "நள்ளிரவில் 300 எக்காளங்கள் ஒரே நேரத்தில் முழங்கின.",
      2: "மறைந்திருந்த தீப்பந்தங்களைக் காட்ட மண்பானைகளை உடைத்தனர்.",
      3: "ஆற்றில் தண்ணீர் குடித்த விதத்தைப் பார்த்து 300 பேர் தேர்வானார்கள்.",
      4: "300 வீரர்கள் முகாமைச் சுற்றி நின்றனர் — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "தீப்பந்தமும் பானையும் கொண்டு வென்ற கிதியோன். குறியீடு: LAMP-300."
    },
    illustrations: { 1: "trumpet", 2: "lamp_jar", 3: "lamp_jar", 4: "lamp_jar", 5: "lamp_jar" },
    finale_task: "Hide a glowing phone flashlight under 3 cups; on the host's count, knock them over to reveal the light and shout 'Victory!'",
    finale_checklist: ["Named Gideon's 300", "Brought Zone C token", "Revealed hidden light on cue"]
  },
  {
    id: 4,
    zone: "Zone A",
    story: "David and Goliath",
    reference: "1 Samuel 17",
    unlock_code: "SLING-05",
    clues: {
      1: "One small stone flew through the air and beat a giant.",
      2: "Two armies stood behind opposite lines across a wide valley.",
      3: "A young shepherd picked 5 smooth stones from a stream of water.",
      4: "The shepherd ran straight toward the giant — go to ZONE A (High Ground).",
      5: "Young David faced Goliath with only a sling and stones. Code: SLING-05."
    },
    clues_ta: {
      1: "காற்றில் பறந்த ஒரு சிறிய கல் பெரிய ராட்சதனை வீழ்த்தியது.",
      2: "பள்ளத்தாக்கின் இருபுறமும் இரண்டு படைகள் எதிரெதிரே நின்றன.",
      3: "இளம் மேய்ப்பன் ஆற்றிலிருந்து 5 கூழாங்கற்களை எடுத்தான்.",
      4: "மேய்ப்பன் ராட்சதனை நோக்கி ஓடினான் — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "கவணும் கல்லும் கொண்டு கோலியாத்தை வென்ற தாவீது. குறியீடு: SLING-05."
    },
    illustrations: { 1: "sling_stone", 2: "sling_stone", 3: "sling_stone", 4: "sling_stone", 5: "sling_stone" },
    finale_task: "Pick 5 pebbles/balls and bounce or toss 1 cleanly into a target cup from behind the tape line.",
    finale_checklist: ["Named David & Goliath", "Brought Zone A token", "Landed stone in target cup"]
  },
  {
    id: 5,
    zone: "Zone B",
    story: "Feeding the Five Thousand",
    reference: "John 6",
    unlock_code: "LOAF-052",
    clues: {
      1: "One small lunch blessed by Jesus multiplied to feed a huge crowd.",
      2: "Disciples passed food row by row to 5,000 seated people.",
      3: "It happened beside the Sea of Galilee with 12 baskets left over.",
      4: "Food passed hand to hand to everyone — go to ZONE B (Outer Wall).",
      5: "A boy shared 5 loaves and 2 fish with Jesus. Code: LOAF-052."
    },
    clues_ta: {
      1: "இயேசு ஆசீர்வதித்த சிறிய உணவு ஆயிரக்கணக்கானோருக்குப் பெருகியது.",
      2: "அமர்ந்திருந்த 5,000 பேருக்கு சீஷர்கள் வரிசையாக உணவு கொடுத்தனர்.",
      3: "கலிலேயா கடற்கரையில் நடந்த இதில் 12 கூடைகள் மீதியாயின.",
      4: "உணவு கைக்குக் கை அனைவருக்கும் சென்றது — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "5 அப்பமும் 2 மீனும் கொடுத்த சிறுவனின் அற்புதம். குறியீடு: LOAF-052."
    },
    illustrations: { 1: "loaves_fish", 2: "loaves_fish", 3: "loaves_fish", 4: "loaves_fish", 5: "loaves_fish" },
    finale_task: "Draw or write '5 LOAVES' and '2 FISH' on 7 cards and divide them neatly into 3 cups in under 45 seconds.",
    finale_checklist: ["Named Feeding the 5,000", "Brought Zone B token", "Sorted 5 loaves + 2 fish cards"]
  },
  {
    id: 6,
    zone: "Zone C",
    story: "Noah's Ark",
    reference: "Genesis 6-8",
    unlock_code: "ARK-040",
    clues: {
      1: "A white dove flew through the sky and brought back an olive leaf.",
      2: "A giant wooden boat was built long before the first drop of rain.",
      3: "Rain fell for 40 days and 40 nights until water covered the earth.",
      4: "Animals walked inside two by two — go to ZONE C (Inner Room).",
      5: "Noah built the great boat and saw God's rainbow promise. Code: ARK-040."
    },
    clues_ta: {
      1: "ஒரு புறா வானத்தில் பறந்து சென்று ஒலிவ இலையுடன் திரும்பியது.",
      2: "மழை பெய்யும் முன்பே மிகப் பெரிய மரப் படகு கட்டப்பட்டது.",
      3: "40 பகலும் 40 இரவும் பெய்த மழையால் பூமி வெள்ளத்தில் மூழ்கியது.",
      4: "விலங்குகள் ஜோடி ஜோடியாக உள்ளே சென்றன — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "பெரிய பேழையைக் கட்டி வானவில்லைக் கண்ட நோவா. குறியீடு: ARK-040."
    },
    illustrations: { 1: "dove_olive", 2: "dove_olive", 3: "waves_walk", 4: "dove_olive", 5: "dove_olive" },
    finale_task: "Blindfold 1 teammate; the other 2 guide them by voice to place 6 cups in 3 matching pairs inside a taped 'ark' box.",
    finale_checklist: ["Named Noah's Ark", "Brought Zone C token", "Paired 3 sets blindfolded"]
  },
  {
    id: 7,
    zone: "Zone A",
    story: "Daniel in the Lions' Den",
    reference: "Daniel 6",
    unlock_code: "LION-06",
    clues: {
      1: "He prayed 3 times a day beside his open upstairs window.",
      2: "A heavy stone sealed the mouth of the dark underground pit.",
      3: "He spent all night inside and came out without a single scratch.",
      4: "He stayed faithful despite the king's ban — go to ZONE A (High Ground).",
      5: "An angel shut the lions' mouths to protect Daniel. Code: LION-06."
    },
    clues_ta: {
      1: "திறந்த ஜன்னல் அருகே தினமும் 3 முறை அவர் ஜெபித்தார்.",
      2: "இருண்ட குழியின் வாசல் பெரிய கல்லால் மூடப்பட்டது.",
      3: "இரவு முழுவதும் உள்ளே இருந்தும் ஒரு சிறு காயம் கூட இல்லை.",
      4: "ராஜாவின் தடையையும் மீறி உண்மையாய் இருந்தார் — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "சிங்கங்களின் வாய்களைத் தூதன் கட்டிப் பாதுகாத்த தானியேல். குறியீடு: LION-06."
    },
    illustrations: { 1: "lion_window", 2: "lion_window", 3: "lion_window", 4: "lion_window", 5: "lion_window" },
    finale_task: "1 teammate stays totally silent and still inside a circle for 15 seconds while the other 2 write F-A-I-T-H on 5 cards and line them up.",
    finale_checklist: ["Named Daniel & Lions' Den", "Brought Zone A token", "15s silence + spelled FAITH"]
  },
  {
    id: 8,
    zone: "Zone B",
    story: "Crossing the Red Sea",
    reference: "Exodus 14",
    unlock_code: "SEA-014",
    clues: {
      1: "A strong east wind blew all night to push the sea apart.",
      2: "Two tall walls of water stood on the left and on the right.",
      3: "The sea split wide open so everyone walked across on dry ground.",
      4: "They walked straight down the dry path — go to ZONE B (Outer Wall).",
      5: "Moses stretched his staff and God parted the Red Sea. Code: SEA-014."
    },
    clues_ta: {
      1: "இரவு முழுவதும் வீசிய பலத்த காற்று கடலை இரண்டாகப் பிரித்தது.",
      2: "இடப்புறமும் வலப்புறமும் தண்ணீர் பெரிய மதிலாக நின்றது.",
      3: "கடல் பிளந்து மக்கள் அனைவரும் உலர்ந்த தரையில் நடந்தனர்.",
      4: "உலர்ந்த பாதையில் நேராக நடந்தனர் — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "மோசே கோலை நீட்ட செங்கடல் இரண்டாகப் பிளந்தது. குறியீடு: SEA-014."
    },
    illustrations: { 1: "parted_sea", 2: "parted_sea", 3: "parted_sea", 4: "parted_sea", 5: "parted_sea" },
    finale_task: "Line up 2 parallel rows of 5 cups ('walls of water') and roll a ball straight between them without knocking any cup over.",
    finale_checklist: ["Named Crossing the Red Sea", "Brought Zone B token", "Rolled ball cleanly between cups"]
  },
  {
    id: 9,
    zone: "Zone C",
    story: "Queen Esther",
    reference: "Esther 4-5",
    unlock_code: "CROWN-04",
    clues: {
      1: "Three days of fasting and prayer gave this brave queen courage.",
      2: "Stepping across the king's inner-court line uninvited risked her life.",
      3: "She hosted two royal banquets to expose a wicked plot.",
      4: "Her brave plan saved her whole people — go to ZONE C (Inner Room).",
      5: "Queen Esther stepped before the king to save her nation. Code: CROWN-04."
    },
    clues_ta: {
      1: "மூன்று நாள் உபவாசமும் ஜெபமும் இந்த ராணிக்குத் தைரியம் தந்தது.",
      2: "அழைக்கப்படாமல் ராஜாவின் அரண்மனை எல்லைக்குள் செல்வது ஆபத்து.",
      3: "சதியை அம்பலப்படுத்த இரண்டு ராஜ விருந்துகளை நடத்தினாள்.",
      4: "அவளது துணிச்சல் தன் மக்களைக் காத்தது — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "தன் மக்களைக் காக்க ராஜா முன் நின்ற ராணி எஸ்தர். குறியீடு: CROWN-04."
    },
    illustrations: { 1: "crown", 2: "crown", 3: "crown", 4: "crown", 5: "crown" },
    finale_task: "Balance a paper cup 'crown' on 1 teammate's head while they walk 5 steps to the host table and bow without dropping it.",
    finale_checklist: ["Named Queen Esther", "Brought Zone C token", "Walked 5 steps balancing crown"]
  },
  {
    id: 10,
    zone: "Zone A",
    story: "Paul and Silas in Prison",
    reference: "Acts 16",
    unlock_code: "SONG-16",
    clues: {
      1: "At midnight, loud songs and prayers echoed inside a dark jail.",
      2: "An earthquake snapped their chains and swung prison doors wide open.",
      3: "That very night the jailer washed their cuts and was baptized.",
      4: "Nobody ran away even with open doors — go to ZONE A (High Ground).",
      5: "Paul and Silas sang in jail when an earthquake freed them. Code: SONG-16."
    },
    clues_ta: {
      1: "நள்ளிரவில் இருண்ட சிறைக்குள் பாடல்களும் ஜெபமும் ஒலித்தன.",
      2: "பூமியதிர்ச்சியால் விலங்குகள் உடைந்து சிறைக் கதவுகள் திறந்தன.",
      3: "அன்றே சிறைக்காவலன் காயங்களைக் கழுவி ஞானஸ்நானம் பெற்றான்.",
      4: "கதவு திறந்தும் யாரும் தப்பி ஓடவில்லை — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "சிறையில் பாடியபோது பூமியதிர்ச்சியால் விடுதலையான பவுலும் சீலாவும். குறியீடு: SONG-16."
    },
    illustrations: { 1: "chains_song", 2: "chains_song", 3: "chains_song", 4: "chains_song", 5: "chains_song" },
    finale_task: "Link elbows back-to-back as a trio, sing 1 line of any worship song together, then untangle while keeping a balloon in the air.",
    finale_checklist: ["Named Paul & Silas", "Brought Zone A token", "Sang 1 line & kept balloon up"]
  },
  {
    id: 11,
    zone: "Zone B",
    story: "Jonah and the Great Fish",
    reference: "Jonah 1-3",
    unlock_code: "DEEP-03",
    clues: {
      1: "A huge windstorm hit a ship carrying a runaway prophet.",
      2: "Scared sailors tossed cargo over the side to stay afloat.",
      3: "He spent 3 days underwater inside a giant fish before praying.",
      4: "He got a second chance and went to Nineveh — go to ZONE B (Outer Wall).",
      5: "Jonah was swallowed by a big fish before obeying God. Code: DEEP-03."
    },
    clues_ta: {
      1: "தப்பி ஓடிய தீர்க்கதரிசியின் கப்பலைப் பெருங்காற்று தாக்கியது.",
      2: "கப்பல் மூழ்காமல் இருக்க மாலுமிகள் சரக்குகளை கடலில் எறிந்தனர்.",
      3: "பெரிய மீனின் வயிற்றில் 3 நாட்கள் தண்ணீருக்குள் இருந்தார்.",
      4: "இரண்டாம் வாய்ப்பு பெற்று நினிவே சென்றார் — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "பெரிய மீனால் விழுங்கப்பட்டுப் பின் கீழ்ப்படிந்த யோனா. குறியீடு: DEEP-03."
    },
    illustrations: { 1: "ship_storm", 2: "ship_storm", 3: "ship_storm", 4: "ship_storm", 5: "ship_storm" },
    finale_task: "Toss 3 crumpled paper balls from 2m into a bucket/cup while all 3 teammates take turns, then shout 'Nineveh!'",
    finale_checklist: ["Named Jonah & Great Fish", "Brought Zone B token", "Landed 3 tosses & shouted Nineveh"]
  },
  {
    id: 12,
    zone: "Zone C",
    story: "Moses and the Burning Bush",
    reference: "Exodus 3",
    unlock_code: "BUSH-03",
    clues: {
      1: "Bright fire burned in the desert air, yet the bush never turned to ash.",
      2: "God told him to stop behind the line and take off his sandals.",
      3: "Later, this same leader struck a rock so water poured out.",
      4: "God sent him back to Egypt to free His people — go to ZONE C (Inner Room).",
      5: "God spoke to Moses out of the burning bush in the desert. Code: BUSH-03."
    },
    clues_ta: {
      1: "வனாந்தரத்தில் நெருப்பு எரிந்தும் அந்த முட்செடி சாம்பலாகவே இல்லை.",
      2: "கிட்ட வராமல் பாதரட்சையைக் கழற்றிப் போட தேவன் சொன்னார்.",
      3: "பின்னர் இதே தலைவர் பாறையை அடித்துத் தண்ணீர் வரவழைத்தார்.",
      4: "மக்களை விடுவிக்க எகிப்துக்கு அனுப்பப்பட்டார் — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "எரிகிற முட்செடியில் தேவன் பேசிய மோசே. குறியீடு: BUSH-03."
    },
    illustrations: { 1: "burning_bush", 2: "burning_bush", 3: "burning_bush", 4: "burning_bush", 5: "burning_bush" },
    finale_task: "Build a 3-cup glowing 'bush' over a phone flashlight, step 2 steps back, and take off 1 shoe each for 5 seconds!",
    finale_checklist: ["Named Moses & Burning Bush", "Brought Zone C token", "Lit cup bush & stepped back"]
  },
  {
    id: 13,
    zone: "Zone A",
    story: "Peter Walks on Water",
    reference: "Matthew 14",
    unlock_code: "WAVE-14",
    clues: {
      1: "When he looked at the strong storm wind, he started to sink.",
      2: "He stepped bravely over the edge of the boat onto the sea.",
      3: "He walked right on top of the stormy waves toward Jesus.",
      4: "Keep your eyes fixed straight ahead — go to ZONE A (High Ground).",
      5: "Peter walked on water until Jesus caught his hand. Code: WAVE-14."
    },
    clues_ta: {
      1: "பலத்த புயல் காற்றைப் பார்த்ததும் அவர் மூழ்கத் தொடங்கினார்.",
      2: "படகின் விளிம்பைத் தாண்டித் துணிச்சலாகக் கடலில் இறங்கினார்.",
      3: "இயேசுவை நோக்கிப் புயல் அலைகளின் மேல் நடந்தார்.",
      4: "கண்களை நேராகப் பதித்து நடங்கள் — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "தண்ணீரின் மேல் நடந்து இயேசுவின் கைப்பிடித்த பேதுரு. குறியீடு: WAVE-14."
    },
    illustrations: { 1: "waves_walk", 2: "waves_walk", 3: "waves_walk", 4: "waves_walk", 5: "waves_walk" },
    finale_task: "Walk heel-to-toe along a 3-meter tape line keeping your eyes locked on a teammate while tapping a balloon aloft.",
    finale_checklist: ["Named Peter Walks on Water", "Brought Zone A token", "Completed 3m balance walk"]
  },
  {
    id: 14,
    zone: "Zone B",
    story: "Nehemiah Rebuilds the Wall",
    reference: "Nehemiah 2-6",
    unlock_code: "BRICK-52",
    clues: {
      1: "A quick silent prayer before the king opened the door to rebuild.",
      2: "Families stood side by side stacking stones along Jerusalem's wall.",
      3: "Every gap and crack in the broken wall was sealed in 52 days.",
      4: "Each family connected their piece of the wall — go to ZONE B (Outer Wall).",
      5: "Nehemiah led the people to rebuild Jerusalem's wall in 52 days. Code: BRICK-52."
    },
    clues_ta: {
      1: "ராஜா முன் செய்த சிறிய ஜெபம் மதிலைக் கட்ட வழி திறந்தது.",
      2: "எருசலேம் மதிலைக் கட்ட குடும்பங்கள் பக்கத்தில் நின்று உழைத்தன.",
      3: "உடைந்த மதிலின் எல்லா இடைவெளிகளும் 52 நாட்களில் மூடப்பட்டன.",
      4: "ஒவ்வொரு குடும்பமும் தங்கள் பகுதியை இணைத்தன — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "52 நாட்களில் எருசலேம் மதிலைக் கட்டி முடித்த நெகேமியா. குறியீடு: BRICK-52."
    },
    illustrations: { 1: "brick_wall", 2: "brick_wall", 3: "brick_wall", 4: "brick_wall", 5: "brick_wall" },
    finale_task: "Build a 6-cup pyramid wall using ONLY ONE hand per teammate (other hand behind your back) in under 45 seconds.",
    finale_checklist: ["Named Nehemiah's Wall", "Brought Zone B token", "Built 6-cup wall one-handed"]
  },
  {
    id: 15,
    zone: "Zone C",
    story: "The Fiery Furnace",
    reference: "Daniel 3",
    unlock_code: "FOUR-03",
    clues: {
      1: "They walked out of the fire without even smelling like smoke.",
      2: "Three loyal friends refused to bow down to a tall golden statue.",
      3: "Even heated 7 times hotter, the blaze could not harm them.",
      4: "Three went in, a Fourth walked beside them — go to ZONE C (Inner Room).",
      5: "Shadrach, Meshach, and Abednego survived the fiery furnace. Code: FOUR-03."
    },
    clues_ta: {
      1: "நெருப்பிலிருந்து வெளியே வந்தும் புகை வாசனை கூட இல்லை.",
      2: "உயர்ந்த பொற்சிலைக்குப் பணிய மறுத்த மூன்று உண்மை நண்பர்கள்.",
      3: "7 மடங்கு சூடாக்கப்பட்ட நெருப்பும் அவர்களைச் சுடவில்லை.",
      4: "மூன்று பேர் விழுந்தனர், நான்காமவர் உடன் நடந்தார் — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "அக்கினிச் சூளையில் காக்கப்பட்ட சாத்ராக், மேஷாக், ஆபேத்நேகோ. குறியீடு: FOUR-03."
    },
    illustrations: { 1: "furnace", 2: "furnace", 3: "furnace", 4: "furnace", 5: "furnace" },
    finale_task: "Balance 3 base cups + 1 extra 'Fourth' cup on top of an index-card bridge together and hold it steady for 10 seconds.",
    finale_checklist: ["Named Fiery Furnace trio", "Brought Zone C token", "Held 4-cup bridge for 10s"]
  },
  {
    id: 16,
    zone: "Zone A",
    story: "Zacchaeus in the Tree",
    reference: "Luke 19",
    unlock_code: "TREE-19",
    clues: {
      1: "A short man climbed high into a tree to see Jesus pass by.",
      2: "He reached above the tall crowd blocking his view.",
      3: "He promised to pay back 4 times what he had cheated.",
      4: "He ran ahead down the road in Jericho — go to ZONE A (High Ground).",
      5: "Jesus called Zacchaeus down from the sycamore tree by name. Code: TREE-19."
    },
    clues_ta: {
      1: "இயேசுவைப் பார்க்க குள்ளமான ஒருவர் மரத்தின் மேல் ஏறினார்.",
      2: "கூட்டத்திற்கு மேலே பார்க்க உயரமாக ஏறி எட்டிப் பார்த்தார்.",
      3: "ஏமாற்றியதை 4 மடங்காகத் திருப்பித் தருவதாக வாக்களித்தார்.",
      4: "எரிகோ சாலையில் முன்னால் ஓடினார் — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "மரத்திலிருந்து இயேசு பெயர் சொல்லி அழைத்த சகேயு. குறியீடு: TREE-19."
    },
    illustrations: { 1: "sycamore_tree", 2: "sycamore_tree", 3: "sycamore_tree", 4: "sycamore_tree", 5: "sycamore_tree" },
    finale_task: "Stack a 4-cup tall single-column tower ('sycamore tree') and balance a folded card on the top rim for 5 seconds.",
    finale_checklist: ["Named Zacchaeus", "Brought Zone A token", "Balanced card on 4-cup tower"]
  },
  {
    id: 17,
    zone: "Zone B",
    story: "The Good Samaritan",
    reference: "Luke 10",
    unlock_code: "MERCY-10",
    clues: {
      1: "Kindness moved one traveler to stop when others walked away.",
      2: "He crossed over the road to lift up a hurt stranger.",
      3: "He poured oil and wine to clean and bandage the man's wounds.",
      4: "It happened on the road to Jericho — go to ZONE B (Outer Wall).",
      5: "The Good Samaritan proved what it means to be a true neighbor. Code: MERCY-10."
    },
    clues_ta: {
      1: "மற்றவர்கள் விலகிப் போனபோது இரக்கம் அவரை நிறுத்தியது.",
      2: "காயப்பட்ட அந்நியனைத் தூக்க சாலையைக் கடந்து சென்றார்.",
      3: "காயங்களில் எண்ணெயும் திராட்சரசமும் ஊற்றி மருந்து கட்டினார்.",
      4: "எரிகோ செல்லும் சாலையில் நடந்தது — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "உண்மையான அயலான் யார் என்று காட்டிய நல்ல சமாரியன். குறியீடு: MERCY-10."
    },
    illustrations: { 1: "oil_road", 2: "oil_road", 3: "oil_road", 4: "oil_road", 5: "oil_road" },
    finale_task: "Two teammates guide the third (eyes closed) 3 meters to the host table carrying a full cup of water without spilling.",
    finale_checklist: ["Named Good Samaritan", "Brought Zone B token", "Carried water cup safely"]
  },
  {
    id: 18,
    zone: "Zone C",
    story: "Parable of the Sower",
    reference: "Matthew 13",
    unlock_code: "SEED-100",
    clues: {
      1: "A farmer scattered seeds that landed on 4 different kinds of ground.",
      2: "Only seeds with deep roots survived the hot midday sun.",
      3: "Good soil soaked up the rain and grew a huge 100x harvest.",
      4: "Seeds fell on path, rocks, thorns, and good soil — go to ZONE C (Inner Room).",
      5: "Jesus told the Parable of the Sower about seeds and soil. Code: SEED-100."
    },
    clues_ta: {
      1: "விவசாயி தூவிய விதைகள் 4 விதமான நிலங்களில் விழுந்தன.",
      2: "ஆழமாக வேரூன்றிய விதைகள் மட்டுமே வெயிலில் நிலைத்தன.",
      3: "நல்ல நிலம் மழையைப் பெற்று 100 மடங்கு அறுவடை தந்தது.",
      4: "வழி, பாறை, முள், நல்ல நிலத்தில் விழுந்தன — ZONE C (உள் அறை) செல்லுங்கள்.",
      5: "விதைகளையும் நிலத்தையும் பற்றி இயேசு சொன்ன விதைக்கிறவன் உவமை. குறியீடு: SEED-100."
    },
    illustrations: { 1: "wheat_seed", 2: "wheat_seed", 3: "wheat_seed", 4: "wheat_seed", 5: "wheat_seed" },
    finale_task: "Label 4 cups (Path, Rocks, Thorns, Good Soil) and toss 3 balls/pebbles into the 'Good Soil' cup from 1.5m away.",
    finale_checklist: ["Named Parable of the Sower", "Brought Zone C token", "Landed 3 seeds in Good Soil cup"]
  },
  {
    id: 19,
    zone: "Zone A",
    story: "The Prodigal Son",
    reference: "Luke 15",
    unlock_code: "HOME-15",
    clues: {
      1: "While the son was still far away, his father ran out to hug him.",
      2: "Stepping back home brought him a best robe, a ring, and sandals.",
      3: "Hungry and broke in a far land, he decided to return home.",
      4: "The long road back ended in a big feast — go to ZONE A (High Ground).",
      5: "The Prodigal Son was lost, came home, and was welcomed with joy. Code: HOME-15."
    },
    clues_ta: {
      1: "மகன் தூரத்தில் வரும்போதே தகப்பன் ஓடிச் சென்று அணைத்தார்.",
      2: "வீடு திரும்பியதும் உயர்ந்த அங்கி, மோதிரம், காலணி கிடைத்தன.",
      3: "தூர தேசத்தில் பசியோடு இருந்தபோது வீடு திரும்ப முடிவெடுத்தான்.",
      4: "வீடு திரும்பிய பயணம் விருந்தில் முடிந்தது — ZONE A (மேல் தளம்) செல்லுங்கள்.",
      5: "காணாமல் போய் வீடு திரும்பிய கெட்ட குமாரன். குறியீடு: HOME-15."
    },
    illustrations: { 1: "sandals_robe", 2: "sandals_robe", 3: "sandals_robe", 4: "sandals_robe", 5: "sandals_robe" },
    finale_task: "Write ROBE, RING, SANDALS on 3 cards and relay them one-by-one from 3m away to the host table, then shout 'Welcome home!'",
    finale_checklist: ["Named Prodigal Son", "Brought Zone A token", "Relayed Robe, Ring & Sandals"]
  },
  {
    id: 20,
    zone: "Zone B",
    story: "The Armor of God",
    reference: "Ephesians 6",
    unlock_code: "SHIELD-6",
    clues: {
      1: "Pray in the Spirit at all times to stay alert and strong.",
      2: "Stand firm behind the line wearing belt, breastplate, and shield.",
      3: "The shield of faith puts out every fiery arrow aimed at you.",
      4: "Put on shoes of peace ready to move — go to ZONE B (Outer Wall).",
      5: "Put on the full Armor of God: shield, helmet, and sword. Code: SHIELD-6."
    },
    clues_ta: {
      1: "எப்போதும் ஆவியோடு விழிப்புடன் ஜெபித்து உறுதியாய் இருங்கள்.",
      2: "கச்சை, மார்க்கவசம், கேடகத்துடன் கோட்டிற்குப் பின் உறுதியாய் நில்லுங்கள்.",
      3: "விசுவாசக் கேடகம் வரும் அக்கினி அம்புகளை அணைத்துவிடும்.",
      4: "சமாதானக் காலணிகளை அணிந்து செல்லுங்கள் — ZONE B (வெளி மதில்) செல்லுங்கள்.",
      5: "கேடகம், தலைக்கவசம், பட்டயம் கொண்ட தேவ சர்வாயுத வர்க்கம். குறியீடு: SHIELD-6."
    },
    illustrations: { 1: "shield_sword", 2: "shield_sword", 3: "shield_sword", 4: "shield_sword", 5: "shield_sword" },
    finale_task: "Keep a balloon tapped in the air 6 times while shouting any 4 pieces of the Armor of God (Belt, Breastplate, Shoes, Shield, Helmet, Sword).",
    finale_checklist: ["Named Armor of God", "Brought Zone B token", "6 balloon taps + named 4 pieces"]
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
