export interface TriviaQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  category: string;
}

// Curated trivia questions about Guam culture, history, and Chamorro
export const TRIVIA_QUESTIONS: TriviaQuestion[] = [
  // Culture & Traditions
  {
    question: "What is the traditional Chamorro greeting?",
    options: ["Aloha", "Håfa Adai", "Konnichiwa", "Buenos Días"],
    correctIndex: 1,
    explanation: "'Håfa Adai' is the traditional Chamorro greeting, used to mean 'Hello' or 'Hi'.",
    category: "culture"
  },
  {
    question: "What is a 'fiesta' in Chamorro culture?",
    options: ["A type of dance", "A village celebration with food and community", "A traditional clothing", "A fishing technique"],
    correctIndex: 1,
    explanation: "Fiestas are village patron saint celebrations featuring food, music, and community gathering.",
    category: "culture"
  },
  {
    question: "What does 'Inafa'maolek' mean?",
    options: ["Hello friend", "To make good / Restoring harmony", "Thank you very much", "Goodbye forever"],
    correctIndex: 1,
    explanation: "Inafa'maolek is a core Chamorro value meaning 'to make good' - emphasizing harmony and interdependence.",
    category: "culture"
  },
  {
    // The back of the hand, by nose or lips, not the forehead: https://www.guampedia.com/nginge/
    question: "What is the traditional Chamorro respect shown to elders called?",
    options: ["Manginge'", "Fiesta", "Latte", "Sakman"],
    correctIndex: 0,
    explanation: "Manginge' is the custom of sniffing or kissing the back of an elder's hand as a sign of respect.",
    category: "culture"
  },
  {
    question: "What is 'kåddo' in Chamorro cuisine?",
    options: ["A dessert", "A type of soup/stew", "Grilled fish", "Fried rice"],
    correctIndex: 1,
    explanation: "Kåddo is a traditional Chamorro soup or stew, often made with meat and vegetables.",
    category: "culture"
  },

  // History
  {
    question: "When did Ferdinand Magellan arrive in Guam?",
    options: ["1421", "1521", "1621", "1721"],
    correctIndex: 1,
    explanation: "Magellan reached Guam on March 6, 1521. It was the first known contact between Europeans and the Chamorro people.",
    category: "history"
  },
  {
    question: "What ancient stone structures are unique to the Mariana Islands?",
    options: ["Pyramids", "Latte Stones", "Moai", "Stonehenge"],
    correctIndex: 1,
    explanation: "Latte stones are ancient pillar structures unique to the Mariana Islands, used as building foundations.",
    category: "history"
  },
  {
    // Claimed in 1565, a colony from 1668: https://www.guampedia.com/guam-and-its-three-empires/
    question: "Which country governed Guam before the United States?",
    options: ["England", "France", "Spain", "Portugal"],
    correctIndex: 2,
    explanation: "Spain claimed Guam in 1565 and settled there in 1668. In 1898, after the Spanish-American War, it gave the island up to the United States.",
    category: "history"
  },
  {
    // Western writers called the sakman the "flying proa", so "Proa" can't be a wrong answer: https://www.guampedia.com/canoe-building-2/
    question: "What was the traditional Chamorro sailing canoe called?",
    options: ["Kayak", "Gondola", "Canoa", "Sakman"],
    correctIndex: 3,
    explanation: "The Sakman was the large ocean-going sailing canoe used by ancient Chamorros for long voyages.",
    category: "history"
  },
  {
    question: "When did Guam become a U.S. territory?",
    options: ["1848", "1898", "1918", "1948"],
    correctIndex: 1,
    explanation: "Guam became a U.S. territory in 1898 after the Spanish-American War.",
    category: "history"
  },
  {
    // Bombing, landing and surrender: https://www.nps.gov/articles/000/surrender-of-guam-to-the-japanese.htm and https://www.nps.gov/wapa/learn/historyculture/seizure-of-guam.htm
    question: "What significant event happened in Guam on December 8, 1941?",
    options: ["Became a U.S. state", "Japan began bombing the island", "Major earthquake", "First fiesta"],
    correctIndex: 1,
    explanation: "Japan began bombing Guam on December 8, 1941. Its troops landed on December 10, and the island was surrendered that morning. The occupation lasted until 1944.",
    category: "history"
  },
  {
    // Landing and the battle's last day: https://www.nps.gov/wapa/index.htm
    question: "When was Guam liberated during WWII?",
    options: ["1943", "1944", "1945", "1946"],
    correctIndex: 1,
    explanation: "U.S. forces landed on July 21, 1944, the day now celebrated as Liberation Day. The fighting for the island lasted until August 10.",
    category: "history"
  },

  // Geography
  {
    question: "What ocean surrounds Guam?",
    options: ["Atlantic Ocean", "Indian Ocean", "Pacific Ocean", "Arctic Ocean"],
    correctIndex: 2,
    explanation: "Guam is located in the Western Pacific Ocean, part of the Mariana Islands archipelago.",
    category: "geography"
  },
  {
    question: "What is the capital of Guam?",
    options: ["Tamuning", "Hagåtña", "Dededo", "Yigo"],
    correctIndex: 1,
    explanation: "Hagåtña (formerly Agaña) is the capital of Guam, though Dededo is the village with the most people.",
    category: "geography"
  },
  {
    question: "How many villages does Guam have?",
    options: ["12", "15", "19", "25"],
    correctIndex: 2,
    explanation: "Guam is divided into 19 villages, each with its own unique character and history.",
    category: "geography"
  },
  {
    question: "What is the highest point on Guam?",
    options: ["Mount Lamlam", "Mount Jumullong Manglo", "Two Lovers Point", "Ritidian Point"],
    correctIndex: 0,
    explanation: "Mount Lamlam is the highest point on Guam at 1,332 feet (406 meters).",
    category: "geography"
  },
  {
    question: "What famous cliff is a popular tourist destination in Guam?",
    options: ["Cocos Island", "Two Lovers Point", "Suicide Cliff", "Eagle Point"],
    correctIndex: 1,
    explanation: "Two Lovers Point (Puntan Dos Amantes) is a famous cliff with a legendary love story.",
    category: "geography"
  },

  // Language
  {
    question: "What does 'Si Yu'os Ma'åse'' mean?",
    options: ["Hello", "Goodbye", "Thank you", "I love you"],
    correctIndex: 2,
    explanation: "'Si Yu'os Ma'åse'' means 'Thank you' in Chamorro, literally 'God have mercy'.",
    category: "language"
  },
  {
    question: "What is the Chamorro word for 'love'?",
    options: ["Guaiya", "Magof", "Gof", "Bunitu"],
    correctIndex: 0,
    explanation: "'Guaiya' means 'love' in Chamorro. 'Hu guaiya hao' means 'I love you'.",
    category: "language"
  },
  {
    question: "What does 'Hågu' mean in Chamorro?",
    options: ["Hello", "You", "Me", "We"],
    correctIndex: 1,
    explanation: "'Hågu' means 'you' in Chamorro. 'Yu'' means 'I/me'.",
    category: "language"
  },
  {
    question: "What is the Chamorro word for 'water'?",
    options: ["Hånom", "Tåsi", "Uchan", "Aire"],
    correctIndex: 0,
    explanation: "'Hånom' means 'water'. 'Tåsi' means 'sea/ocean', and 'Uchan' means 'rain'.",
    category: "language"
  },
  {
    question: "How do you say 'Good morning' in Chamorro?",
    options: ["Buenas tåtdes", "Buenas noches", "Buenas dias", "Adios"],
    correctIndex: 2,
    explanation: "'Buenas dias' means 'Good morning' or 'Good day' in Chamorro.",
    category: "language"
  },
  {
    question: "What does 'Nåna' mean in Chamorro?",
    options: ["Father", "Mother", "Grandmother", "Sister"],
    correctIndex: 1,
    explanation: "'Nåna' means 'mother' in Chamorro. 'Tåta' means 'father'.",
    category: "language"
  },

  // Food & Nature
  {
    // https://www.guampedia.com/kelaguen-meat-chicken-or-seafood-with-lemon/
    question: "What is 'kelaguen'?",
    options: ["A dance", "A citrus-marinated meat dish", "A type of bread", "A fishing net"],
    correctIndex: 1,
    explanation: "Kelaguen is a traditional Chamorro dish of chopped chicken, meat, or seafood with lemon juice, salt, and hot pepper, often with grated coconut.",
    category: "food"
  },
  {
    question: "What is 'red rice' traditionally colored with?",
    options: ["Tomatoes", "Achote (annatto) seeds", "Paprika", "Beets"],
    correctIndex: 1,
    explanation: "Red rice is colored with achote (annatto) seeds, giving it the distinctive red-orange color.",
    category: "food"
  },
  {
    // 1 GCA § 1023: https://statecodesfiles.justia.com/guam/2024/title-1/chapter-10/chapter-10.pdf and https://iucn.org/news/species/201912/species-recoveries-bring-hope-amidst-biodiversity-crisis-iucn-red-list
    question: "What is Guam's official bird?",
    options: ["Ko'ko' (Guam Rail)", "Fruit Bat", "Coconut Crab", "Sea Eagle"],
    correctIndex: 0,
    explanation: "The Ko'ko' (Guam Rail) is Guam's official bird. It was gone from the wild by 1987, and came back through breeding in captivity.",
    category: "nature"
  },
  {
    question: "What is the Chamorro name for coconut?",
    options: ["Niyok", "Månha", "Dågu", "Lemmai"],
    correctIndex: 0,
    explanation: "'Niyok' is coconut/coconut palm in Chamorro; 'månha' is green coconut with tender meat.",
    category: "nature"
  },
  {
    question: "What invasive species has severely impacted Guam's bird population?",
    options: ["Rats", "Brown Tree Snake", "Wild Pigs", "Mongooses"],
    correctIndex: 1,
    explanation: "The Brown Tree Snake, accidentally introduced after WWII, has devastated Guam's native bird populations.",
    category: "nature"
  },

  // Modern Guam
  {
    // UTC+10, with no daylight saving time: https://www.nist.gov/pml/time-and-frequency-division/local-time-faqs
    question: "What is Guam's timezone?",
    options: ["Chamorro Standard Time (ChST)", "Pacific Standard Time", "Hawaii Time", "Japan Standard Time"],
    correctIndex: 0,
    explanation: "Guam uses Chamorro Standard Time (ChST), which is UTC+10. That is 15 hours ahead of the U.S. East Coast in winter and 14 in summer, because Guam doesn't change its clocks.",
    category: "modern"
  },
  {
    question: "What nickname is Guam known by?",
    options: ["The Big Island", "Where America's Day Begins", "Paradise Island", "The Garden Island"],
    correctIndex: 1,
    explanation: "Guam is known as 'Where America's Day Begins' because it lies west of the International Date Line, so each day starts there before it starts in any U.S. state.",
    category: "modern"
  },
  {
    // Electors come from the 50 states and the District of Columbia: https://www.archives.gov/electoral-college/allocation
    question: "How many electoral votes does Guam have in a U.S. presidential election?",
    options: ["One", "Three", "None", "Five"],
    correctIndex: 2,
    explanation: "Only the 50 states and Washington, D.C., have electoral votes. A U.S. citizen who moves from Guam to one of them can register there and vote for president.",
    category: "modern"
  },
];
