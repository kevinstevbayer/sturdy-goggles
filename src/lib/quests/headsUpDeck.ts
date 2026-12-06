export type HeadsUpDifficulty = "easy" | "medium";

export interface HeadsUpCard {
  id: number;
  en: string;
  ta: string;
  difficulty: HeadsUpDifficulty;
  hintEn: string;
  hintTa: string;
}

/**
 * 48 Famous Biblical Characters for Station 5 (Heads Up — Biblical).
 * Includes 24 Easy + 24 Medium cards with short bilingual acting cues
 * so teammates with any level of Bible knowledge can act them out immediately.
 */
export const HEADS_UP_DECK: HeadsUpCard[] = [
  // ---- EASY (1..24) ----
  { id: 1, en: "Noah", ta: "நோவா", difficulty: "easy", hintEn: "Built the giant boat", hintTa: "பெரிய பேழை கட்டியவர்" },
  { id: 2, en: "David", ta: "தாவீது", difficulty: "easy", hintEn: "Shepherd with a sling", hintTa: "கவண் வைத்த மேய்ப்பன்" },
  { id: 3, en: "Goliath", ta: "கோலியாத்", difficulty: "easy", hintEn: "Giant warrior", hintTa: "மிகப் பெரிய ராட்சதன்" },
  { id: 4, en: "Moses", ta: "மோசே", difficulty: "easy", hintEn: "Parted the Red Sea", hintTa: "செங்கடலைப் பிரித்தவர்" },
  { id: 5, en: "Jonah", ta: "யோனா", difficulty: "easy", hintEn: "Swallowed by a big fish", hintTa: "பெரிய மீன் விழுங்கியவர்" },
  { id: 6, en: "Daniel", ta: "தானியேல்", difficulty: "easy", hintEn: "Safe in the lions' den", hintTa: "சிங்கக் கெபியில் காக்கப்பட்டவர்" },
  { id: 7, en: "Samson", ta: "சிம்சோன்", difficulty: "easy", hintEn: "Super strength in long hair", hintTa: "நீண்ட முடியில் பலம் கொண்டவர்" },
  { id: 8, en: "Adam", ta: "ஆதாம்", difficulty: "easy", hintEn: "First man in the garden", hintTa: "முதல் மனிதன்" },
  { id: 9, en: "Eve", ta: "ஏவாள்", difficulty: "easy", hintEn: "First woman & forbidden fruit", hintTa: "முதல் பெண்" },
  { id: 10, en: "Peter", ta: "பேதுரு", difficulty: "easy", hintEn: "Fisherman who walked on water", hintTa: "தண்ணீரில் நடந்த சீஷன்" },
  { id: 11, en: "Zacchaeus", ta: "சகேயு", difficulty: "easy", hintEn: "Short man climbed a tree", hintTa: "மரத்தில் ஏறிய குள்ள மனிதன்" },
  { id: 12, en: "Mary", ta: "மரியாள்", difficulty: "easy", hintEn: "Mother of Jesus", hintTa: "இயேசுவின் தாய்" },
  { id: 13, en: "Joseph", ta: "யோசேப்பு", difficulty: "easy", hintEn: "Colorful coat & dreams", hintTa: "பல வண்ண அங்கி அணிந்தவர்" },
  { id: 14, en: "Abraham", ta: "ஆபிரகாம்", difficulty: "easy", hintEn: "Counted the stars in the sky", hintTa: "நட்சத்திரங்களை எண்ணியவர்" },
  { id: 15, en: "Paul", ta: "பவுல்", difficulty: "easy", hintEn: "Wrote letters & sang in jail", hintTa: "நிருபங்கள் எழுதிய அப்போஸ்தலன்" },
  { id: 16, en: "Esther", ta: "எஸ்தர்", difficulty: "easy", hintEn: "Brave queen with a crown", hintTa: "தைரியமான ராணி" },
  { id: 17, en: "Elijah", ta: "எலியா", difficulty: "easy", hintEn: "Called fire down from heaven", hintTa: "வானத்திலிருந்து அக்கினி இறக்கியவர்" },
  { id: 18, en: "Joshua", ta: "யோசுவா", difficulty: "easy", hintEn: "Marched around Jericho walls", hintTa: "எரிகோ மதிலைச் சுற்றியவர்" },
  { id: 19, en: "Solomon", ta: "சாலொமோன்", difficulty: "easy", hintEn: "Wisest king in history", hintTa: "மிக ஞானமுள்ள ராஜா" },
  { id: 20, en: "John the Baptist", ta: "யோவான் ஸ்நானகன்", difficulty: "easy", hintEn: "Baptized in the Jordan River", hintTa: "யோர்தானில் ஞானஸ்நானம் கொடுத்தவர்" },
  { id: 21, en: "Thomas", ta: "தோமா", difficulty: "easy", hintEn: "Wanted to see the nail marks", hintTa: "ஆணித் தழும்புகளைப் பார்க்க விரும்பியவர்" },
  { id: 22, en: "Judas", ta: "யூதாஸ்", difficulty: "easy", hintEn: "30 pieces of silver", hintTa: "30 வெள்ளிக் காசுகள்" },
  { id: 23, en: "Lazarus", ta: "லாசரு", difficulty: "easy", hintEn: "Walked out of the tomb", hintTa: "கல்லறையிலிருந்து உயிர்த்தெழுந்தவர்" },
  { id: 24, en: "Good Samaritan", ta: "நல்ல சமாரியன்", difficulty: "easy", hintEn: "Helped the hurt traveler", hintTa: "காயப்பட்டவருக்கு உதவியவர்" },

  // ---- MEDIUM (25..48) ----
  { id: 25, en: "Gideon", ta: "கிதியோன்", difficulty: "medium", hintEn: "300 men with torches & jars", hintTa: "300 வீரர்கள், தீப்பந்தம், பானை" },
  { id: 26, en: "Ruth", ta: "ரூத்", difficulty: "medium", hintEn: "Picked grain in the fields", hintTa: "வயலில் கதிர் பொறுக்கியவள்" },
  { id: 27, en: "Nehemiah", ta: "நெகேமியா", difficulty: "medium", hintEn: "Rebuilt Jerusalem's wall", hintTa: "எருசலேம் மதிலைக் கட்டியவர்" },
  { id: 28, en: "Jacob", ta: "யாக்கோபு", difficulty: "medium", hintEn: "Dreamed of a ladder to heaven", hintTa: "வான ஏணி கனவு கண்டவர்" },
  { id: 29, en: "Isaac", ta: "ஈசாக்கு", difficulty: "medium", hintEn: "Son of laughter & promise", hintTa: "வாக்குத்தத்தக் குமாரன்" },
  { id: 30, en: "Sarah", ta: "சாராள்", difficulty: "medium", hintEn: "Laughed at baby news at age 90", hintTa: "முதுமையில் குழந்தை பெற்றவள்" },
  { id: 31, en: "Aaron", ta: "ஆரோன்", difficulty: "medium", hintEn: "Held up Moses' tired arms", hintTa: "மோசேயின் கைகளைத் தாங்கியவர்" },
  { id: 32, en: "Miriam", ta: "மிரியாம்", difficulty: "medium", hintEn: "Played tambourine by the sea", hintTa: "தம்புரு வாசித்துப் பாடியவள்" },
  { id: 33, en: "Samuel", ta: "சாமுவேல்", difficulty: "medium", hintEn: "Boy who heard God call at night", hintTa: "இரவில் தேவ சத்தம் கேட்ட சிறுவன்" },
  { id: 34, en: "King Saul", ta: "சவுல் ராஜா", difficulty: "medium", hintEn: "First tall king of Israel", hintTa: "இஸ்ரவேலின் முதல் ராஜா" },
  { id: 35, en: "Elisha", ta: "எலிசா", difficulty: "medium", hintEn: "Double portion & floating axe", hintTa: "இரட்டிப்பான ஆவி பெற்றவர்" },
  { id: 36, en: "Job", ta: "யோபு", difficulty: "medium", hintEn: "Patient man tested by loss", hintTa: "பொறுமையின் சின்னம்" },
  { id: 37, en: "Isaiah", ta: "ஏசாயா", difficulty: "medium", hintEn: "Prophet who said 'Send me!'", hintTa: "'என்னை அனுப்பும்' என்ற தீர்க்கதரிசி" },
  { id: 38, en: "Jeremiah", ta: "எரேமியா", difficulty: "medium", hintEn: "The weeping prophet", hintTa: "அழுகிற தீர்க்கதரிசி" },
  { id: 39, en: "Shadrach", ta: "சாத்ராக்", difficulty: "medium", hintEn: "Walked safe in fiery furnace", hintTa: "அக்கினிச் சூளையில் காக்கப்பட்டவர்" },
  { id: 40, en: "Martha", ta: "மார்த்தாள்", difficulty: "medium", hintEn: "Busy cooking in the kitchen", hintTa: "சமையல் பணியில் மும்முரமானவள்" },
  { id: 41, en: "Mary Magdalene", ta: "மகதலேனா மரியாள்", difficulty: "medium", hintEn: "First at the empty tomb", hintTa: "காலி கல்லறையை முதலில் கண்டவள்" },
  { id: 42, en: "Matthew", ta: "மத்தேயு", difficulty: "medium", hintEn: "Tax collector turned disciple", hintTa: "வரி வசூலித்த சீஷன்" },
  { id: 43, en: "Stephen", ta: "ஸ்தேவான்", difficulty: "medium", hintEn: "First martyr who saw heaven", hintTa: "முதல் இரத்த சாட்சி" },
  { id: 44, en: "Barnabas", ta: "பர்னபா", difficulty: "medium", hintEn: "Son of encouragement", hintTa: "ஆறுதலின் மகன்" },
  { id: 45, en: "Timothy", ta: "தீமோத்தேயு", difficulty: "medium", hintEn: "Young pastor taught by Paul", hintTa: "பவுலின் இளம் சீஷன்" },
  { id: 46, en: "Silas", ta: "சீலா", difficulty: "medium", hintEn: "Sang with Paul in prison", hintTa: "சிறையில் பவுலுடன் பாடியவர்" },
  { id: 47, en: "Prodigal Son", ta: "கெட்ட குமாரன்", difficulty: "medium", hintEn: "Ran away & welcomed home", hintTa: "வீடு திரும்பிய மகன்" },
  { id: 48, en: "Delilah", ta: "தெலீலாள்", difficulty: "medium", hintEn: "Cut Samson's long hair", hintTa: "சிம்சோனின் முடியை வெட்டியவள்" }
];
