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
    question: "What is the traditional Chamorro respect shown to elders called?",
    options: ["Manginge'", "Fiesta", "Latte", "Sakman"],
    correctIndex: 0,
    explanation: "Manginge' is the tradition of showing respect by bringing an elder's hand to the forehead.",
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
    explanation: "Magellan arrived in Guam on March 6, 1521, making first European contact with the Chamorro people.",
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
    question: "Which country governed Guam before the United States?",
    options: ["England", "France", "Spain", "Portugal"],
    correctIndex: 2,
    explanation: "Spain governed Guam for over 300 years (1565-1898) before ceding it to the United States.",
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
    question: "When was Guam liberated during WWII?",
    options: ["1943", "1944", "1945", "1946"],
    correctIndex: 1,
    explanation: "U.S. forces liberated Guam on July 21, 1944, now celebrated as Liberation Day.",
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
    explanation: "Hagåtña (formerly Agaña) is the capital of Guam, though Dededo is the largest village.",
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
    options: ["Lover's Leap", "Two Lovers Point", "Suicide Cliff", "Eagle Point"],
    correctIndex: 1,
    explanation: "Two Lovers Point (Puntan Dos Amantes) is a famous cliff with a legendary love story.",
    category: "geography"
  },

  // Language
  {
    question: "What does 'Si Yu'os Ma'åse'' mean?",
    options: ["Hello", "Goodbye", "Thank you", "I love you"],
    correctIndex: 2,
    explanation: "'Si Yu'os Ma'åse'' means 'Thank you' in Chamorro, literally 'God have mercy/bless you'.",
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
    question: "What is 'kelaguen'?",
    options: ["A dance", "A citrus-marinated meat dish", "A type of bread", "A fishing net"],
    correctIndex: 1,
    explanation: "Kelaguen is a traditional Chamorro dish of meat (usually chicken, beef, or seafood) marinated in lemon juice and coconut.",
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
    question: "What is Guam's official territorial bird?",
    options: ["Ko'ko' (Guam Rail)", "Fruit Bat", "Coconut Crab", "Sea Eagle"],
    correctIndex: 0,
    explanation: "The Ko'ko' (Guam Rail) is Guam's territorial bird, saved from extinction through conservation efforts.",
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
    explanation: "Guam is known as 'Where America's Day Begins' because it's one of the first U.S. territories to see the sunrise.",
    category: "modern"
  },
  {
    question: "Can people born in Guam vote in U.S. presidential elections?",
    options: ["Yes, always", "No, never", "Only if they move to a U.S. state", "Only in local elections"],
    correctIndex: 2,
    explanation: "Guam residents cannot vote in presidential elections unless they establish residency in a U.S. state.",
    category: "modern"
  },
];
