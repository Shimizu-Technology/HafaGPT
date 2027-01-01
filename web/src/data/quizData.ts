import { normalizeChamorro, similarityScore } from '../utils/fuzzyMatch';
import guidedAnswers from './guidedAnswers.json';
import otherWords from './otherWords.json';
import type { ContentTrust } from './contentTrust';

// Quiz question types
export type QuizType = 'multiple_choice' | 'type_answer' | 'fill_blank';

export interface QuizQuestion {
  id: string;
  wordId?: string;
  type: QuizType;
  question: string;
  options?: string[];  // For multiple choice
  correctAnswer: string;
  acceptableAnswers?: string[];  // Alternative correct answers (for type_answer)
  closeAnswers?: string[];  // Dictionary questions only: words that share part of the meaning
  wrongAnswers?: string[];  // Spelled nearly like the answer, but another word. Chamorro ones are in otherWords.json.
  hint?: string;
  explanation?: string;  // Shown after answering
  trust?: ContentTrust;  // Where this question's word comes from, when it isn't the quiz's own source
}

export interface QuizCategory {
  id: string;
  title: string;
  description: string;
  icon: string;  // Emoji
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  questions: QuizQuestion[];
}

// Helper to generate unique IDs
const id = (prefix: string, num: number) => `${prefix}-${num}`;

export const QUIZ_CATEGORIES: QuizCategory[] = [
  {
    id: 'greetings',
    title: 'Greetings & Basics',
    description: 'Say hello, goodbye and thank you',
    icon: '👋',
    difficulty: 'Beginner',
    questions: [
      {
        id: id('greet', 1),
        type: 'multiple_choice',
        question: 'What does "Håfa Adai" mean?',
        options: ['Goodbye', 'Hello / Hi', 'Thank you', 'Good night'],
        correctAnswer: 'Hello / Hi',
        explanation: '"Håfa Adai" is the most common Chamorro greeting, similar to "Hello" or "Hi".'
      },
      {
        id: id('greet', 2),
        type: 'multiple_choice',
        question: 'How do you say "Thank you" in Chamorro?',
        options: ['Håfa Adai', 'Adios', 'Si Yu\'os Ma\'åse\'', 'Buenas'],
        correctAnswer: 'Si Yu\'os Ma\'åse\'',
        explanation: '"Si Yu\'os Ma\'åse\'" is how people say "Thank you." Local sources say it comes from words that mean "God have mercy."'
      },
      {
        id: id('greet', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "Goodbye"',
        correctAnswer: 'Adios',
        acceptableAnswers: ['adios', 'Adios', 'ADIOS'],
        hint: 'It\'s similar to the Spanish word',
        explanation: '"Adios" means goodbye or farewell in Chamorro.'
      },
      {
        id: id('greet', 4),
        type: 'fill_blank',
        question: 'Complete: "Håfa ___" (Hello)',
        correctAnswer: 'Adai',
        acceptableAnswers: ['Adai', 'adai', 'ADAI', 'Ådai', 'ådai'],
        hint: 'Starts with "A" - it\'s part of the famous greeting!',
        explanation: '"Håfa Adai" is the complete greeting.'
      },
      {
        id: id('greet', 5),
        type: 'multiple_choice',
        question: 'What does "Håfa tatatmånu hao?" mean?',
        options: ['What is your name?', 'How are you?', 'Where are you from?', 'How old are you?'],
        correctAnswer: 'How are you?',
        explanation: '"Håfa tatatmånu hao?" means "How are you?"'
      },
      {
        id: id('greet', 6),
        type: 'multiple_choice',
        question: 'How would you respond "I\'m fine" in Chamorro?',
        options: ['Si Yu\'os Ma\'åse\'', 'Maolek ha\' yu\'', 'Håfa Adai', 'Adios'],
        correctAnswer: 'Maolek ha\' yu\'',
        explanation: '"Maolek" means "good" or "fine", so "Maolek ha\' yu\'" means "I\'m fine".'
      },
      {
        id: id('greet', 7),
        type: 'type_answer',
        question: 'How do you ask "What is your name?" in Chamorro?',
        correctAnswer: 'Håyi na\'ån-mu?',
        acceptableAnswers: ['Håyi na\'ån-mu?', 'Håyi na\'ån-mu', 'hayi naan-mu', 'Hayi naan-mu'],
        wrongAnswers: ['Håfa na\'ån-mu?'],
        hint: 'It starts with "Håyi"',
        explanation: '"Håyi" means "who" and "na\'ån-mu" means "your name".'
      },
      {
        id: id('greet', 8),
        type: 'fill_blank',
        question: 'Complete: "Buenas ___" (Good morning)',
        correctAnswer: 'dias',
        acceptableAnswers: ['dias', 'días', 'dihas'],
        hint: 'Think of the Spanish word for "days"',
        explanation: '"Buenas dias" means "Good morning" - borrowed from Spanish "Buenos días".'
      }
    ]
  },
  {
    id: 'family',
    title: 'Family Members',
    description: 'Learn the Chamorro words for family relationships',
    icon: '👨‍👩‍👧‍👦',
    difficulty: 'Beginner',
    questions: [
      {
        id: id('fam', 1),
        type: 'multiple_choice',
        question: 'What is "mother" in Chamorro?',
        options: ['Tåta', 'Nåna', 'Che\'lu', 'Abuelo'],
        correctAnswer: 'Nåna',
        explanation: '"Nåna" means mother in Chamorro.'
      },
      {
        id: id('fam', 2),
        type: 'multiple_choice',
        question: 'What is "father" in Chamorro?',
        options: ['Nåna', 'Tåta', 'Bihu', 'Påtgon'],
        correctAnswer: 'Tåta',
        explanation: '"Tåta" means father in Chamorro.'
      },
      {
        id: id('fam', 3),
        type: 'type_answer',
        question: 'How do you say "sibling" or "brother/sister" in Chamorro?',
        correctAnswer: 'Che\'lu',
        acceptableAnswers: ['Che\'lu', 'chelu', 'Chelu', 'che\'lu'],
        hint: 'It starts with "Che"',
        explanation: '"Che\'lu" is used for both brother and sister (sibling).'
      },
      {
        id: id('fam', 4),
        type: 'multiple_choice',
        question: 'What does "Biha" mean?',
        options: ['Grandmother', 'Aunt', 'Sister', 'Daughter'],
        correctAnswer: 'Grandmother',
        explanation: '"Biha" means grandmother, while "Bihu" means grandfather.'
      },
      {
        id: id('fam', 5),
        type: 'fill_blank',
        question: 'Complete: "___ yan Biha" (Grandfather and Grandmother)',
        correctAnswer: 'Bihu',
        acceptableAnswers: ['Bihu', 'bihu', 'BIHU'],
        hint: 'Sounds like "Biha" but for males',
        explanation: '"Bihu" is grandfather, "Biha" is grandmother.'
      },
      {
        id: id('fam', 6),
        type: 'multiple_choice',
        question: 'What is "child" in Chamorro?',
        options: ['Tåta', 'Påtgon', 'Che\'lu', 'Tihu'],
        correctAnswer: 'Påtgon',
        explanation: '"Påtgon" means child in Chamorro.'
      },
      {
        id: id('fam', 7),
        type: 'type_answer',
        question: 'How do you say "uncle" in Chamorro?',
        correctAnswer: 'Tihu',
        acceptableAnswers: ['Tihu', 'tihu', 'TIHU', 'Tiu', 'tiu', 'TIU'],
        hint: 'The dictionary headword is "Tihu"; "Tiu" is also listed as a variant.',
        explanation: '"Tihu" means uncle in Chamorro; some people say "Tiu".'
      },
      {
        id: id('fam', 8),
        type: 'multiple_choice',
        question: 'What does "Tiha" mean?',
        options: ['Grandmother', 'Mother', 'Aunt', 'Sister'],
        correctAnswer: 'Aunt',
        explanation: '"Tiha" means aunt in Chamorro; some people say "Tia".'
      }
    ]
  },
  {
    id: 'numbers',
    title: 'Numbers 1-10',
    description: 'Practice counting in Chamorro',
    icon: '🔢',
    difficulty: 'Beginner',
    questions: [
      {
        id: id('num', 1),
        type: 'multiple_choice',
        question: 'What is "1" in Chamorro?',
        options: ['Dos', 'Unu', 'Tres', 'Kuåtro'],
        correctAnswer: 'Unu',
        explanation: '"Unu" is the Chamorro word for one.'
      },
      {
        id: id('num', 2),
        type: 'type_answer',
        question: 'How do you say "2" in Chamorro?',
        correctAnswer: 'Dos',
        acceptableAnswers: ['Dos', 'dos', 'DOS'],
        hint: 'Same as Spanish',
        explanation: '"Dos" means two, borrowed from Spanish.'
      },
      {
        id: id('num', 3),
        type: 'multiple_choice',
        question: 'What number is "Sinko"?',
        options: ['4', '5', '6', '7'],
        correctAnswer: '5',
        explanation: '"Sinko" is five in Chamorro.'
      },
      {
        id: id('num', 4),
        type: 'fill_blank',
        question: 'Complete the sequence: Unu, Dos, ___',
        correctAnswer: 'Tres',
        acceptableAnswers: ['Tres', 'tres', 'TRES'],
        hint: 'Same as Spanish for "three"',
        explanation: '"Tres" is three in Chamorro.'
      },
      {
        id: id('num', 5),
        type: 'multiple_choice',
        question: 'What is "10" in Chamorro?',
        options: ['Nuebi', 'Dies', 'Ocho', 'Siete'],
        correctAnswer: 'Dies',
        explanation: '"Dies" is ten in Chamorro.'
      },
      {
        id: id('num', 6),
        type: 'type_answer',
        question: 'How do you say "7" in Chamorro?',
        correctAnswer: 'Siete',
        acceptableAnswers: ['Siete', 'siete', 'SIETE'],
        hint: 'Similar to Spanish "siete"',
        explanation: '"Siete" is seven in Chamorro.'
      },
      {
        id: id('num', 7),
        type: 'multiple_choice',
        question: 'What number is "Kuåtro"?',
        options: ['3', '4', '5', '6'],
        correctAnswer: '4',
        explanation: '"Kuåtro" is four in Chamorro.'
      },
      {
        id: id('num', 8),
        type: 'fill_blank',
        question: 'Complete: Ocho, Nuebi, ___',
        correctAnswer: 'Dies',
        acceptableAnswers: ['Dies', 'dies', 'DIES'],
        hint: 'Similar to Spanish "diez" (ten)',
        explanation: 'After 8 (Ocho) and 9 (Nuebi) comes 10 (Dies).'
      }
    ]
  },
  {
    id: 'food',
    title: 'Food & Drinks',
    description: 'Learn Chamorro words for common foods',
    icon: '🍲',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('food', 1),
        type: 'multiple_choice',
        question: 'What is "water" in Chamorro?',
        options: ['Kåtne', 'Hånom', 'Guihan', 'Hineksa\''],
        correctAnswer: 'Hånom',
        explanation: '"Hånom" means water in Chamorro.'
      },
      {
        id: id('food', 2),
        type: 'multiple_choice',
        question: 'What does "Hineksa\'" mean?',
        options: ['Bread', 'Rice', 'Fish', 'Meat'],
        correctAnswer: 'Rice',
        explanation: '"Hineksa\'" is cooked rice, a staple in Chamorro cuisine.'
      },
      {
        id: id('food', 3),
        type: 'type_answer',
        question: 'How do you say "fish" in Chamorro?',
        correctAnswer: 'Guihan',
        acceptableAnswers: ['Guihan', 'guihan', 'GUIHAN'],
        hint: 'Starts with "Gui"',
        explanation: '"Guihan" means fish in Chamorro.'
      },
      {
        id: id('food', 4),
        type: 'multiple_choice',
        question: 'What is "Kåtne"?',
        options: ['Vegetable', 'Fruit', 'Meat', 'Bread'],
        correctAnswer: 'Meat',
        explanation: '"Kåtne" means meat in Chamorro.'
      },
      {
        id: id('food', 5),
        type: 'fill_blank',
        question: 'Complete: "Kao malago\' hao ___?" (Do you want water?)',
        correctAnswer: 'hånom',
        acceptableAnswers: ['hånom', 'Hånom', 'hanom', 'Hanom'],
        hint: 'The answer is in the question! 💧',
        explanation: '"Hånom" means water.'
      },
      {
        id: id('food', 6),
        type: 'multiple_choice',
        question: 'What does "Kelaguen" refer to?',
        options: ['A soup', 'A citrus-cured meat dish', 'A dessert', 'A drink'],
        correctAnswer: 'A citrus-cured meat dish',
        explanation: 'Kelaguen is a traditional Chamorro dish made with meat, red pepper, and lemon juice.'
      },
      {
        id: id('food', 7),
        type: 'type_answer',
        question: 'What is the Chamorro word for "coconut"?',
        correctAnswer: 'Niyok',
        acceptableAnswers: ['Niyok', 'niyok', 'NIYOK'],
        hint: 'Starts with "Ni"',
        explanation: '"Niyok" is coconut, an important ingredient in Chamorro cooking.'
      },
      {
        id: id('food', 8),
        type: 'multiple_choice',
        question: 'What is "Fina\'denne\'"?',
        options: ['A type of fish', 'A hot sauce/condiment', 'A dessert', 'A vegetable'],
        correctAnswer: 'A hot sauce/condiment',
        explanation: 'Fina\'denne\' is a traditional Chamorro condiment made with soy sauce, lemon, and hot peppers.'
      }
    ]
  },
  {
    id: 'common-phrases',
    title: 'Common Phrases',
    description: 'Useful everyday expressions',
    icon: '💬',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('phrase', 1),
        type: 'multiple_choice',
        question: 'How do you say "Yes" in Chamorro?',
        options: ['Åhe\'', 'Hunggan', 'Tåya\'', 'Guaha'],
        correctAnswer: 'Hunggan',
        explanation: '"Hunggan" means yes in Chamorro.'
      },
      {
        id: id('phrase', 2),
        type: 'multiple_choice',
        question: 'What does "Åhe\'" mean?',
        options: ['Yes', 'No', 'Maybe', 'Please'],
        correctAnswer: 'No',
        explanation: '"Åhe\'" means no in Chamorro.'
      },
      {
        id: id('phrase', 3),
        type: 'type_answer',
        question: 'How do you say "I love you" in Chamorro?',
        correctAnswer: 'Hu guaiya hao',
        acceptableAnswers: ['Hu guaiya hao', 'hu guaiya hao', 'Hu Guaiya Hao'],
        hint: 'Starts with "Hu guaiya"',
        explanation: '"Hu guaiya hao" is how you express love in Chamorro.'
      },
      {
        id: id('phrase', 4),
        type: 'fill_blank',
        question: 'Complete: "Kao siña un ___ yu\'?" (Can you help me?)',
        correctAnswer: 'ayuda',
        acceptableAnswers: ['ayuda', 'Ayuda', 'AYUDA'],
        hint: 'Spanish word for "help"',
        explanation: '"Ayuda" means help, borrowed from Spanish.'
      },
      {
        id: id('phrase', 5),
        type: 'multiple_choice',
        question: 'What does "Dispensa yu\'" mean?',
        options: ['Thank you', 'Excuse me / Sorry', 'Hello', 'Goodbye'],
        correctAnswer: 'Excuse me / Sorry',
        explanation: '"Dispensa yu\'" is used to apologize or get someone\'s attention.'
      },
      {
        id: id('phrase', 6),
        type: 'multiple_choice',
        question: 'How do you say "I don\'t understand" in Chamorro?',
        options: ['Ti hu komprende', 'Maolek', 'Hunggan', 'Håfa'],
        correctAnswer: 'Ti hu komprende',
        explanation: '"Ti hu komprende" means "I don\'t understand".'
      },
      {
        id: id('phrase', 7),
        type: 'type_answer',
        question: 'How do you say "Please" in Chamorro?',
        correctAnswer: 'Pot fabot',
        acceptableAnswers: ['Pot fabot', 'pot fabot', 'Pot Fabot'],
        hint: 'Borrowed from Spanish "por favor"',
        explanation: '"Pot fabot" means please, adapted from Spanish.'
      },
      {
        id: id('phrase', 8),
        type: 'fill_blank',
        question: 'Complete: "___ månu hao?" (Where are you from?)',
        correctAnswer: 'ginen',
        acceptableAnswers: ['ginen', 'Ginen', 'GINEN'],
        hint: 'Starts with "G" - means "from"',
        explanation: '"Ginen" means "from" in this context.'
      }
    ]
  },
  {
    id: 'animals',
    title: 'Animals',
    description: 'Learn the Chamorro words for common animals',
    icon: '🐕',
    difficulty: 'Beginner',
    questions: [
      {
        id: id('animal', 1),
        type: 'multiple_choice',
        question: 'What is "dog" in Chamorro?',
        options: ['Katu', 'Ga\'lågu', 'Babui', 'Paluma'],
        correctAnswer: 'Ga\'lågu',
        explanation: '"Ga\'lågu" means dog in Chamorro.'
      },
      {
        id: id('animal', 2),
        type: 'multiple_choice',
        question: 'What animal is "Katu"?',
        options: ['Dog', 'Cat', 'Bird', 'Fish'],
        correctAnswer: 'Cat',
        explanation: '"Katu" means cat in Chamorro.'
      },
      {
        id: id('animal', 3),
        type: 'type_answer',
        question: 'How do you say "fish" in Chamorro?',
        correctAnswer: 'Guihan',
        acceptableAnswers: ['Guihan', 'guihan', 'GUIHAN'],
        hint: 'Starts with "Gui"',
        explanation: '"Guihan" means fish in Chamorro.'
      },
      {
        id: id('animal', 4),
        type: 'multiple_choice',
        question: 'What is "Paluma"?',
        options: ['Fish', 'Pig', 'Bird', 'Crab'],
        correctAnswer: 'Bird',
        explanation: '"Paluma" means bird in Chamorro.'
      },
      {
        id: id('animal', 5),
        type: 'fill_blank',
        question: 'Complete: "I ___ giya halom tåno\'" (The pig is in the jungle)',
        correctAnswer: 'babui',
        acceptableAnswers: ['babui', 'Babui', 'BABUI'],
        hint: 'Common farm animal',
        explanation: '"Babui" means pig in Chamorro.'
      },
      {
        id: id('animal', 6),
        type: 'multiple_choice',
        question: 'What is "Karabao" in English?',
        options: ['Cow', 'Horse', 'Water Buffalo', 'Goat'],
        correctAnswer: 'Water Buffalo',
        explanation: '"Karabao" is the water buffalo, an important animal in Chamorro history.'
      },
      {
        id: id('animal', 7),
        type: 'type_answer',
        question: 'What is "turtle" in Chamorro?',
        correctAnswer: 'Haggan',
        acceptableAnswers: ['Haggan', 'haggan', 'HAGGAN', 'Hagan', 'hagan'],
        hint: 'Starts with "H"',
        explanation: '"Haggan" means turtle in Chamorro.'
      },
      {
        id: id('animal', 8),
        type: 'multiple_choice',
        question: 'What is the famous Chamorro coconut crab called?',
        options: ['Ngånga\'', 'Ayuyu', 'Haggan', 'Guihan'],
        correctAnswer: 'Ayuyu',
        explanation: '"Ayuyu" is the coconut crab, a delicacy in Chamorro cuisine.'
      }
    ]
  },
  {
    id: 'colors',
    title: 'Colors',
    description: 'Learn the colors in Chamorro',
    icon: '🎨',
    difficulty: 'Beginner',
    questions: [
      {
        id: id('color', 1),
        type: 'multiple_choice',
        question: 'What is "red" in Chamorro?',
        options: ['Asut', 'Agaga\'', 'Betde', 'Amariyu'],
        correctAnswer: 'Agaga\'',
        explanation: '"Agaga\'" means red in Chamorro.'
      },
      {
        id: id('color', 2),
        type: 'multiple_choice',
        question: 'What color is "Asut"?',
        options: ['Red', 'Green', 'Blue', 'Yellow'],
        correctAnswer: 'Blue',
        explanation: '"Asut" means blue in Chamorro.'
      },
      {
        id: id('color', 3),
        type: 'type_answer',
        question: 'How do you say "green" in Chamorro?',
        correctAnswer: 'Betde',
        acceptableAnswers: ['Betde', 'betde', 'BETDE', 'Verde', 'verde'],
        hint: 'Similar to Spanish "verde"',
        explanation: '"Betde" means green, borrowed from Spanish.'
      },
      {
        id: id('color', 4),
        type: 'fill_blank',
        question: 'Complete: "I ___ na kareta" (The yellow car)',
        correctAnswer: 'amariyu',
        acceptableAnswers: ['amariyu', 'Amariyu', 'AMARIYU'],
        hint: 'Similar to Spanish "amarillo"',
        explanation: '"Amariyu" means yellow in Chamorro.'
      },
      {
        id: id('color', 5),
        type: 'multiple_choice',
        question: 'What does "Å\'paka\'" mean?',
        options: ['Black', 'White', 'Gray', 'Brown'],
        correctAnswer: 'White',
        explanation: '"Å\'paka\'" means white in Chamorro.'
      },
      {
        id: id('color', 6),
        type: 'multiple_choice',
        question: 'What is "black" in Chamorro?',
        options: ['Å\'paka\'', 'Åttilung', 'Agaga\'', 'Asut'],
        correctAnswer: 'Åttilung',
        explanation: '"Åttilung" means black in Chamorro.'
      },
      {
        id: id('color', 7),
        type: 'type_answer',
        question: 'What color is "Kulot kåhet"?',
        correctAnswer: 'Orange',
        acceptableAnswers: ['Orange', 'orange', 'ORANGE'],
        hint: 'Think of something bright and citrusy',
        explanation: '"Kulot kåhet" means orange (the color) in Chamorro.'
      },
      {
        id: id('color', 8),
        type: 'multiple_choice',
        question: 'What is "Kulot di rosa" in English?',
        options: ['Red', 'Pink', 'Purple', 'Orange'],
        correctAnswer: 'Pink',
        explanation: '"Kulot di rosa" means pink in Chamorro.'
      }
    ]
  },

  // INTERMEDIATE LEVEL QUIZZES

  {
    id: 'questions',
    title: 'Question Words',
    description: 'Ask who, what, where and when',
    icon: '❓',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('quest', 1),
        type: 'multiple_choice',
        question: 'What does "Håfa" mean?',
        options: ['Who', 'What', 'Where', 'When'],
        correctAnswer: 'What',
        explanation: '"Håfa" means "what" and is also part of the greeting "Håfa Adai".'
      },
      {
        id: id('quest', 2),
        type: 'multiple_choice',
        question: 'How do you ask "Who is that?" in Chamorro?',
        options: ['Håfa ennao?', 'Hayi ennao?', 'Manu ennao?', 'Ngai\'an ennao?'],
        correctAnswer: 'Hayi ennao?',
        explanation: '"Hayi" means "who" — so "Hayi ennao?" means "Who is that?"'
      },
      {
        id: id('quest', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "Where"',
        correctAnswer: 'Manu',
        acceptableAnswers: ['Manu', 'manu', 'MANU', 'Månu', 'månu'],
        hint: 'Starts with "M"',
        explanation: '"Manu" means "where" or "which".'
      },
      {
        id: id('quest', 4),
        type: 'multiple_choice',
        question: 'What does "Ngai\'an" mean?',
        options: ['Why', 'How', 'When', 'What'],
        correctAnswer: 'When',
        explanation: '"Ngai\'an" is the question word for "when".'
      },
      {
        id: id('quest', 5),
        type: 'fill_blank',
        question: 'Complete: "___ håfa un hånao?" (Why did you go?)',
        correctAnswer: 'Pot',
        acceptableAnswers: ['Pot', 'pot', 'POT'],
        hint: 'It means "for" or "because of"',
        explanation: '"Pot håfa" means "why" — literally "for what".'
      },
      {
        id: id('quest', 6),
        type: 'multiple_choice',
        question: 'How do you ask "How are you?" in Chamorro?',
        options: ['Håfa na\'ån-mu?', 'Håfa tatatmånu hao?', 'Manu nai gaige hao?', 'Hayi hao?'],
        correctAnswer: 'Håfa tatatmånu hao?',
        explanation: '"Håfa tatatmånu" means "how" — so "Håfa tatatmånu hao?" asks how someone is doing.'
      },
      {
        id: id('quest', 7),
        type: 'multiple_choice',
        question: 'What does "Kao" do in a sentence?',
        options: ['Makes it negative', 'Makes it a question', 'Makes it past tense', 'Makes it formal'],
        correctAnswer: 'Makes it a question',
        explanation: '"Kao" is a question marker — it turns statements into yes/no questions.'
      }
    ]
  },
  {
    id: 'body-parts',
    title: 'Body Parts',
    description: 'Name the parts of the body',
    icon: '🫀',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('body', 1),
        type: 'multiple_choice',
        question: 'What is "head" in Chamorro?',
        options: ['Åtadok', 'Ulu', 'Kannai', 'Addeng'],
        correctAnswer: 'Ulu',
        explanation: '"Ulu" means "head" in Chamorro.'
      },
      {
        id: id('body', 2),
        type: 'multiple_choice',
        question: 'What does "Åtadok" mean?',
        options: ['Mouth', 'Nose', 'Eye/Eyes', 'Ear'],
        correctAnswer: 'Eye/Eyes',
        explanation: '"Åtadok" means "eye" or "eyes".'
      },
      {
        id: id('body', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "hand"',
        correctAnswer: 'Kannai',
        acceptableAnswers: ['Kannai', 'kannai', 'KANNAI'],
        hint: 'Starts with "K"',
        explanation: '"Kannai" means "hand" or "hands".'
      },
      {
        id: id('body', 4),
        type: 'fill_blank',
        question: 'Complete: "___ " (Ear/Ears)',
        correctAnswer: 'Talanga',
        acceptableAnswers: ['Talanga', 'talanga', 'TALANGA'],
        hint: 'Starts with "T"',
        explanation: '"Talanga" means "ear" or "ears".'
      },
      {
        id: id('body', 5),
        type: 'multiple_choice',
        question: 'What is "foot/feet" in Chamorro?',
        options: ['Kannai', 'Tuyan', 'Addeng', 'Pachot'],
        correctAnswer: 'Addeng',
        explanation: '"Addeng" means "foot" or "feet".'
      },
      {
        id: id('body', 6),
        type: 'multiple_choice',
        question: 'What does "Pachot" mean?',
        options: ['Nose', 'Mouth', 'Neck', 'Stomach'],
        correctAnswer: 'Mouth',
        explanation: '"Pachot" means "mouth".'
      },
      {
        id: id('body', 7),
        type: 'multiple_choice',
        question: 'What is "stomach" in Chamorro?',
        options: ['Korason', 'Tuyan', 'Kueyu', 'Ulu'],
        correctAnswer: 'Tuyan',
        explanation: '"Tuyan" means "stomach" or "belly".'
      }
    ]
  },
  {
    id: 'days',
    title: 'Days of the Week',
    description: 'Name the days of the week',
    icon: '📅',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('days', 1),
        type: 'multiple_choice',
        question: 'What is "Sunday" in Chamorro?',
        options: ['Lunes', 'Sǻbalu', 'Damenggo', 'Betnes'],
        correctAnswer: 'Damenggo',
        explanation: '"Damenggo" is the current modern Guåhan form for Sunday; "Hachåni" is the traditional form.'
      },
      {
        id: id('days', 2),
        type: 'multiple_choice',
        question: 'What does "Betnes" mean?',
        options: ['Monday', 'Wednesday', 'Friday', 'Saturday'],
        correctAnswer: 'Friday',
        explanation: '"Betnes" means Friday, from Spanish "Viernes".'
      },
      {
        id: id('days', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "Monday"',
        correctAnswer: 'Lunes',
        acceptableAnswers: ['Lunes', 'lunes', 'LUNES'],
        hint: 'Same as Spanish',
        explanation: '"Lunes" means Monday.'
      },
      {
        id: id('days', 4),
        type: 'fill_blank',
        question: 'Complete: "___ " (Saturday)',
        correctAnswer: 'Sǻbalu',
        acceptableAnswers: ['Sǻbalu', 'Såbalu', 'Sabalu', 'sǻbalu', 'såbalu', 'sabalu'],
        hint: 'Similar to Spanish "Sábado"',
        explanation: '"Sǻbalu" is the current modern Guåhan form for Saturday; "Fitåni" is the traditional form.'
      },
      {
        id: id('days', 5),
        type: 'multiple_choice',
        question: 'What is "yesterday" in Chamorro?',
        options: ['Agupa\'', 'Nigap', 'På\'go', 'Nai'],
        correctAnswer: 'Nigap',
        explanation: '"Nigap" means "yesterday".'
      },
      {
        id: id('days', 6),
        type: 'multiple_choice',
        question: 'What does "Agupa\'" mean?',
        options: ['Today', 'Yesterday', 'Tomorrow', 'Last week'],
        correctAnswer: 'Tomorrow',
        explanation: '"Agupa\'" means "tomorrow".'
      },
      {
        id: id('days', 7),
        type: 'multiple_choice',
        question: 'What is "Huebes" in English?',
        options: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        correctAnswer: 'Thursday',
        explanation: '"Huebes" means Thursday, from Spanish "Jueves".'
      }
    ]
  },
  {
    id: 'months',
    title: 'Months of the Year',
    description: 'Name the months of the year',
    icon: '🗓️',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('month', 1),
        type: 'multiple_choice',
        question: 'What is "January" in Chamorro?',
        options: ['Fibreru', 'Ineru', 'Måtso', 'Abrít'],
        correctAnswer: 'Ineru',
        explanation: '"Ineru" is January in the Kumisión\'s current Guåhan list.'
      },
      {
        id: id('month', 2),
        type: 'multiple_choice',
        question: 'What does "Disiembre" mean?',
        options: ['November', 'December', 'October', 'September'],
        correctAnswer: 'December',
        explanation: '"Disiembre" means December — the festive holiday season.'
      },
      {
        id: id('month', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "July"',
        correctAnswer: 'Hulio',
        acceptableAnswers: ['Hulio', 'hulio', 'HULIO', 'Huliu', 'huliu'],
        hint: 'Similar to Spanish "Julio"',
        explanation: '"Hulio" is July in the Kumisión\'s current Guåhan list.'
      },
      {
        id: id('month', 4),
        type: 'fill_blank',
        question: 'Complete: "___" (June)',
        correctAnswer: 'Hunño',
        acceptableAnswers: ['Hunño', 'hunño', 'HUNÑO', 'Huniu', 'huniu', 'Junio', 'junio'],
        hint: 'It begins with H',
        explanation: '"Hunño" is June in the Kumisión\'s current Guåhan list.'
      },
      {
        id: id('month', 5),
        type: 'multiple_choice',
        question: 'Which month is "Oktubri"?',
        options: ['August', 'September', 'October', 'November'],
        correctAnswer: 'October',
        explanation: '"Oktubri" is October in the Kumisión\'s current Guåhan list.'
      },
      {
        id: id('month', 6),
        type: 'multiple_choice',
        question: 'What is "Agosto" in English?',
        options: ['July', 'August', 'September', 'October'],
        correctAnswer: 'August',
        explanation: '"Agosto" is August in the Kumisión\'s current Guåhan list.'
      }
    ]
  },
  {
    id: 'verbs',
    title: 'Common Verbs',
    description: 'Say what people do',
    icon: '🏃',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('verb', 4),
        type: 'fill_blank',
        question: 'Complete: "Hu ___" (I drink)',
        correctAnswer: 'gimen',
        acceptableAnswers: ['gimen', 'Gimen', 'GIMEN'],
        hint: 'What you do with water or coffee',
        explanation: '"Hu gimen" means "I drink".'
      },
      {
        id: id('verb', 5),
        type: 'multiple_choice',
        question: 'What does "Hu guaiya" mean?',
        options: ['I want', 'I love', 'I see', 'I know'],
        correctAnswer: 'I love',
        explanation: '"Hu guaiya" means "I love" — used for people and things you care about.'
      },
      {
        id: id('verb', 6),
        type: 'multiple_choice',
        question: 'How do you say "I know" in Chamorro?',
        options: ['Hu hongge', 'Hu tungo\'', 'Hu hasso', 'Hu egga\''],
        correctAnswer: 'Hu tungo\'',
        explanation: '"Hu tungo\'" means "I know" or "I understand".'
      },
      {
        id: id('verb', 7),
        type: 'multiple_choice',
        question: 'What does "Hu li\'e\'" mean?',
        options: ['I hear', 'I see', 'I think', 'I believe'],
        correctAnswer: 'I see',
        explanation: '"Hu li\'e\'" means "I see" or "I saw".'
      },
      {
        id: id('verb', 8),
        type: 'multiple_choice',
        question: 'What does "Hu sångan" mean?',
        options: ['I buy', 'I say / I tell', 'I sleep', 'I drink'],
        correctAnswer: 'I say / I tell',
        explanation: '"Hu sångan" means "I say" or "I tell". Use "fåhan" for buying/purchasing.'
      }
    ]
  },
  {
    id: 'adjectives',
    title: 'Describing Things',
    description: 'Say what things are like',
    icon: '✨',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('adj', 1),
        type: 'multiple_choice',
        question: 'What does "Maolek" mean?',
        options: ['Bad', 'Good/Fine', 'Big', 'Small'],
        correctAnswer: 'Good/Fine',
        explanation: '"Maolek" means "good," "fine," or "well".'
      },
      {
        id: id('adj', 2),
        type: 'multiple_choice',
        question: 'How do you say "big" in Chamorro?',
        options: ['Dikike\'', 'Dånkolo', 'Bunitu', 'Båba'],
        correctAnswer: 'Dånkolo',
        explanation: '"Dånkolo" means "big" or "large".'
      },
      {
        id: id('adj', 3),
        type: 'type_answer',
        question: 'What is "small" in Chamorro?',
        correctAnswer: 'Dikike\'',
        acceptableAnswers: ['Dikike\'', 'dikike\'', 'Dikike', 'dikike'],
        hint: 'Starts with "D"',
        explanation: '"Dikike\'" means "small" or "little".'
      },
      {
        id: id('adj', 4),
        type: 'fill_blank',
        question: 'Complete: "___" (Beautiful)',
        correctAnswer: 'Bunitu',
        acceptableAnswers: ['Bunitu', 'bunitu', 'BUNITU'],
        hint: 'Similar to Spanish "bonito"',
        explanation: '"Bunitu" means "beautiful" or "handsome".'
      },
      {
        id: id('adj', 5),
        type: 'multiple_choice',
        question: 'What does "Båba" mean?',
        options: ['Good', 'Bad', 'Hot', 'Cold'],
        correctAnswer: 'Bad',
        explanation: '"Båba" means "bad" or "wrong".'
      },
      {
        id: id('adj', 6),
        type: 'multiple_choice',
        question: 'How do you say "hot" (temperature) in Chamorro?',
        options: ['Manengheng', 'Maipe', 'Metgot', 'Chaddek'],
        correctAnswer: 'Maipe',
        explanation: '"Maipe" means "hot" when referring to temperature.'
      },
      {
        id: id('adj', 7),
        type: 'multiple_choice',
        question: 'What is "cold" in Chamorro?',
        options: ['Maipe', 'Metgot', 'Manengheng', 'Nuebu'],
        correctAnswer: 'Manengheng',
        explanation: '"Manengheng" means "cold".'
      }
    ]
  },
  {
    id: 'sentences',
    title: 'Simple Sentences',
    description: 'Build simple sentences',
    icon: '📝',
    difficulty: 'Intermediate',
    questions: [
      {
        id: id('sent', 1),
        type: 'multiple_choice',
        question: 'What does "Malago\' yu\'" mean?',
        options: ['I can', 'I want', 'I am', 'I have'],
        correctAnswer: 'I want',
        explanation: '"Malago\' yu\'" means "I want".'
      },
      {
        id: id('sent', 2),
        type: 'multiple_choice',
        question: 'How do you say "I can" in Chamorro?',
        options: ['Malago\' yu\'', 'Siña yu\'', 'Gaige yu\'', 'Guaha yu\''],
        correctAnswer: 'Siña yu\'',
        explanation: '"Siña yu\'" means "I can" or "I\'m able".'
      },
      {
        id: id('sent', 3),
        type: 'type_answer',
        question: 'What does "Ti siña" mean?',
        correctAnswer: 'Cannot',
        acceptableAnswers: ['Cannot', 'cannot', 'Can not', 'can not', 'Can\'t', 'can\'t'],
        wrongAnswers: ['can', 'cat'],
        hint: '"Ti" makes it negative',
        explanation: '"Ti siña" means "cannot" or "not possible".'
      },
      {
        id: id('sent', 4),
        type: 'fill_blank',
        question: 'Complete: "___ " (There is / I have)',
        correctAnswer: 'Guaha',
        acceptableAnswers: ['Guaha', 'guaha', 'GUAHA'],
        hint: 'Opposite of "Taya\'"',
        explanation: '"Guaha" means "there is" or "I have".'
      },
      {
        id: id('sent', 5),
        type: 'multiple_choice',
        question: 'What does "Taya\'" mean?',
        options: ['There is', 'There is no / None', 'I want', 'I will'],
        correctAnswer: 'There is no / None',
        explanation: '"Taya\'" means "there is no" or "none".'
      },
      {
        id: id('sent', 6),
        type: 'multiple_choice',
        question: 'How do you say "I will go tomorrow" in Chamorro?',
        options: ['Hu hånao agupa\'', 'Bai hu hånao agupa\'', 'Malago\' yu\' hånao', 'Siña yu\' hånao'],
        correctAnswer: 'Bai hu hånao agupa\'',
        explanation: '"Bai hu" is the future marker — "Bai hu hånao agupa\'" means "I will go tomorrow".'
      },
      {
        id: id('sent', 7),
        type: 'multiple_choice',
        question: 'What does "Gaige yu\' giya Hagåtña" mean?',
        options: ['I\'m going to Hagåtña', 'I\'m from Hagåtña', 'I\'m in Hagåtña', 'I want to go to Hagåtña'],
        correctAnswer: 'I\'m in Hagåtña',
        explanation: '"Gaige yu\' giya..." means "I am at/in..." — expressing location.'
      }
    ]
  },

  // ADVANCED LEVEL QUIZZES

  {
    id: 'places',
    title: 'Places & Locations',
    description: 'Say where things are',
    icon: '🏠',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('place', 1),
        type: 'multiple_choice',
        question: 'What is "house" or "home" in Chamorro?',
        options: ['Eskuela', 'Guma\'', 'Tenda', 'Lancho'],
        correctAnswer: 'Guma\'',
        explanation: '"Guma\'" means "house" or "home".'
      },
      {
        id: id('place', 2),
        type: 'multiple_choice',
        question: 'What does "Eskuela" mean?',
        options: ['Store', 'Church', 'School', 'Hospital'],
        correctAnswer: 'School',
        explanation: '"Eskuela" means "school".'
      },
      {
        id: id('place', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "store" or "shop"',
        correctAnswer: 'Tenda',
        acceptableAnswers: ['Tenda', 'tenda', 'TENDA'],
        hint: 'Starts with "T"',
        explanation: '"Tenda" means "store" or "shop".'
      },
      {
        id: id('place', 4),
        type: 'multiple_choice',
        question: 'What is "Guma\' Yu\'os" in English?',
        options: ['God\'s house (Church)', 'Hospital', 'School', 'Office'],
        correctAnswer: 'God\'s house (Church)',
        explanation: '"Guma\' Yu\'os" literally means "God\'s house" — the church.'
      },
      {
        id: id('place', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Ocean/Sea)',
        correctAnswer: 'Tåsi',
        acceptableAnswers: ['Tåsi', 'Tasi', 'tasi', 'tåsi'],
        hint: 'Beautiful and blue!',
        explanation: '"Tåsi" means "ocean" or "sea".'
      },
      {
        id: id('place', 6),
        type: 'multiple_choice',
        question: 'What does "Chalan" mean?',
        options: ['Farm', 'Road/Street', 'Plaza', 'Hospital'],
        correctAnswer: 'Road/Street',
        explanation: '"Chalan" means "road" or "street".'
      }
    ]
  },
  {
    id: 'weather',
    title: 'Weather & Nature',
    description: 'Talk about the weather and nature',
    icon: '🌞',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('weather', 1),
        type: 'multiple_choice',
        question: 'What is "sun" in Chamorro?',
        options: ['Pulan', 'Atdao', 'Uchan', 'Manglo\''],
        correctAnswer: 'Atdao',
        explanation: '"Atdao" means "sun".'
      },
      {
        id: id('weather', 2),
        type: 'multiple_choice',
        question: 'What does "Uchan" mean?',
        options: ['Sun', 'Wind', 'Rain', 'Storm'],
        correctAnswer: 'Rain',
        explanation: '"Uchan" means "rain".'
      },
      {
        id: id('weather', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "wind"',
        correctAnswer: 'Manglo\'',
        acceptableAnswers: ['Manglo\'', 'manglo\'', 'Manglo', 'manglo'],
        hint: 'Starts with "M"',
        explanation: '"Manglo\'" means "wind".'
      },
      {
        id: id('weather', 4),
        type: 'multiple_choice',
        question: 'What is "Påkyo" in English?',
        options: ['Rain', 'Wind', 'Typhoon/Storm', 'Snow'],
        correctAnswer: 'Typhoon/Storm',
        explanation: '"Påkyo" means "typhoon" or "storm".'
      },
      {
        id: id('weather', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Moon)',
        correctAnswer: 'Pulan',
        acceptableAnswers: ['Pulan', 'pulan', 'PULAN'],
        hint: 'Shines at night',
        explanation: '"Pulan" means "moon".'
      },
      {
        id: id('weather', 6),
        type: 'multiple_choice',
        question: 'What does "Puti\'on" mean?',
        options: ['Moon', 'Star', 'Cloud', 'Sky'],
        correctAnswer: 'Star',
        explanation: '"Puti\'on" means "star".'
      }
    ]
  },
  {
    id: 'household',
    title: 'Home & Household',
    description: 'Name things around the house',
    icon: '🛋️',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('house', 1),
        type: 'multiple_choice',
        question: 'What is "kitchen" in Chamorro?',
        options: ['Åpusento', 'Kusina', 'Båño', 'Lamasa'],
        correctAnswer: 'Kusina',
        explanation: '"Kusina" means "kitchen".'
      },
      {
        id: id('house', 2),
        type: 'multiple_choice',
        question: 'What does "Åpusento" mean?',
        options: ['Kitchen', 'Room/Bedroom', 'Bathroom', 'Living room'],
        correctAnswer: 'Room/Bedroom',
        explanation: '"Åpusento" means "room" or "bedroom".'
      },
      {
        id: id('house', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "table"',
        correctAnswer: 'Lamasa',
        acceptableAnswers: ['Lamasa', 'lamasa', 'LAMASA'],
        hint: 'You eat on it',
        explanation: '"Lamasa" means "table".'
      },
      {
        id: id('house', 4),
        type: 'multiple_choice',
        question: 'What is "Siya" in English?',
        options: ['Table', 'Chair', 'Bed', 'Door'],
        correctAnswer: 'Chair',
        explanation: '"Siya" means "chair".'
      },
      {
        id: id('house', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Window)',
        correctAnswer: 'Bentåna',
        acceptableAnswers: ['Bentåna', 'Bentana', 'bentana', 'bentåna'],
        hint: 'You look through it',
        explanation: '"Bentåna" means "window".'
      },
      {
        id: id('house', 6),
        type: 'multiple_choice',
        question: 'What does "Petta" (or "Potta") mean?',
        options: ['Window', 'Roof', 'Door', 'Wall'],
        correctAnswer: 'Door',
        explanation: '"Petta" and "Potta" both mean "door" — both spellings are commonly used.'
      }
    ]
  },
  {
    id: 'directions',
    title: 'Directions & Travel',
    description: 'Find the way',
    icon: '🧭',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('dir', 1),
        type: 'multiple_choice',
        question: 'What is "right (direction)" in Chamorro?',
        options: ['Akague', 'Agapa\'', 'Tåtte', 'Mo\'na'],
        correctAnswer: 'Agapa\'',
        explanation: '"Agapa\'" means "right (direction)".'
      },
      {
        id: id('dir', 2),
        type: 'multiple_choice',
        question: 'What does "Akague" mean?',
        options: ['Right', 'Left', 'Up', 'Down'],
        correctAnswer: 'Left',
        explanation: '"Akague" means "left (direction)".'
      },
      {
        id: id('dir', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "up" or "above"',
        correctAnswer: 'Hulo\'',
        acceptableAnswers: ['Hulo\'', 'hulo\'', 'Hulo', 'hulo'],
        hint: 'Opposite of down',
        explanation: '"Hulo\'" means "up" or "above".'
      },
      {
        id: id('dir', 4),
        type: 'multiple_choice',
        question: 'What is "Papa\'" in English?',
        options: ['Up', 'Down/Below', 'Left', 'Right'],
        correctAnswer: 'Down/Below',
        explanation: '"Papa\'" means "down" or "below".'
      },
      {
        id: id('dir', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Car)',
        correctAnswer: 'Kareta',
        acceptableAnswers: ['Kareta', 'kareta', 'KARETA'],
        hint: 'You drive it',
        explanation: '"Kareta" means "car".'
      },
      {
        id: id('dir', 6),
        type: 'multiple_choice',
        question: 'How do you say "Come here!" in Chamorro?',
        options: ['Hånao guatu!', 'Magi fan!', 'Bira agapa\'!', 'Fatachong!'],
        correctAnswer: 'Magi fan!',
        explanation: '"Magi fan!" means "Come here please!"'
      }
    ]
  },
  {
    id: 'shopping',
    title: 'Shopping & Money',
    description: 'Talk about shopping and money',
    icon: '💰',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('shop', 1),
        type: 'multiple_choice',
        question: 'What is "money" in Chamorro?',
        options: ['Fåhan', 'Bende', 'Salåpe\'', 'Presiu'],
        correctAnswer: 'Salåpe\'',
        explanation: '"Salåpe\'" means "money".'
      },
      {
        id: id('shop', 2),
        type: 'multiple_choice',
        question: 'What does "Fåhan" mean?',
        options: ['Sell', 'Buy/Purchase', 'Money', 'Price'],
        correctAnswer: 'Buy/Purchase',
        explanation: '"Fåhan" means "buy" or "purchase".'
      },
      {
        id: id('shop', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "sell"',
        correctAnswer: 'Bende',
        acceptableAnswers: ['Bende', 'bende', 'BENDE'],
        hint: 'Opposite of buy',
        explanation: '"Bende" means "sell".'
      },
      {
        id: id('shop', 4),
        type: 'multiple_choice',
        question: 'What is "Båråtu" in English?',
        options: ['Expensive', 'Cheap/Inexpensive', 'Price', 'Change'],
        correctAnswer: 'Cheap/Inexpensive',
        explanation: '"Båråtu" means "cheap" or "inexpensive".'
      },
      {
        id: id('shop', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Price)',
        correctAnswer: 'Presiu',
        acceptableAnswers: ['Presiu', 'presiu', 'PRESIU'],
        hint: 'How much something costs',
        explanation: '"Presiu" means "price".'
      },
      {
        id: id('shop', 6),
        type: 'multiple_choice',
        question: 'How do you ask "How much is the price?" in Chamorro?',
        options: ['Håfa i presiu?', 'Kuåntu i presiu?', 'Månu i presiu?', 'Hayi i presiu?'],
        correctAnswer: 'Kuåntu i presiu?',
        explanation: '"Kuåntu i presiu?" means "How much is the price?"'
      }
    ]
  },
  {
    id: 'daily-life',
    title: 'Work & Daily Life',
    description: 'Talk about work and daily life',
    icon: '💼',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('daily', 1),
        type: 'multiple_choice',
        question: 'What is "job" or "employment" in Chamorro?',
        options: ['Eskuela', 'Emplehu', 'Batkada', 'Tutuhon'],
        correctAnswer: 'Emplehu',
        explanation: '"Emplehu" means "job" or "employment".'
      },
      {
        id: id('daily', 2),
        type: 'multiple_choice',
        question: 'What does "Ma\'estra" mean?',
        options: ['Student', 'Teacher (female)', 'Worker', 'Doctor'],
        correctAnswer: 'Teacher (female)',
        explanation: '"Ma\'estra" means "teacher (female)".'
      },
      {
        id: id('daily', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "student"',
        correctAnswer: 'Estudiånte',
        acceptableAnswers: ['Estudiånte', 'Estudiante', 'estudiante', 'estudiånte'],
        hint: 'Someone who learns',
        explanation: '"Estudiånte" means "student".'
      },
      {
        id: id('daily', 4),
        type: 'multiple_choice',
        question: 'What is "Tutuhon" in English?',
        options: ['Finish', 'Begin/Start', 'Leave', 'Work'],
        correctAnswer: 'Begin/Start',
        explanation: '"Tutuhon" means "begin" or "start".'
      },
      {
        id: id('daily', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Finish/Complete)',
        correctAnswer: 'Munhåyan',
        acceptableAnswers: ['Munhåyan', 'Munhayan', 'munhayan', 'munhåyan'],
        hint: 'When you\'re done',
        explanation: '"Munhåyan" means "finish" or "complete".'
      },
      {
        id: id('daily', 6),
        type: 'multiple_choice',
        question: 'How do you say "The work is finished" in Chamorro?',
        options: ['Tutuhon i cho\'cho\'', 'Makpo\' i cho\'cho\'', 'Guaha i cho\'cho\'', 'Taya\' i cho\'cho\''],
        correctAnswer: 'Makpo\' i cho\'cho\'',
        explanation: '"Makpo\' i cho\'cho\'" means "The work is finished."'
      }
    ]
  },
  {
    id: 'culture',
    title: 'Culture & Celebrations',
    description: 'Learn about Chamorro culture and traditions',
    icon: '🎉',
    difficulty: 'Advanced',
    questions: [
      {
        id: id('cult', 1),
        type: 'multiple_choice',
        question: 'What is "party" or "celebration" in Chamorro?',
        options: ['Fiesta', 'Gupot', 'Fandånggo', 'Chenchule\''],
        correctAnswer: 'Gupot',
        explanation: '"Gupot" means "party" or "celebration".'
      },
      {
        id: id('cult', 2),
        type: 'multiple_choice',
        question: 'What does "Fiesta" mean?',
        options: ['Wedding', 'Birthday', 'Festival/Saint\'s Day', 'Party'],
        correctAnswer: 'Festival/Saint\'s Day',
        explanation: '"Fiesta" means a festival, typically celebrating a saint\'s day.'
      },
      {
        id: id('cult', 3),
        type: 'type_answer',
        question: 'Type the Chamorro word for "respect"',
        correctAnswer: 'Respetu',
        acceptableAnswers: ['Respetu', 'respetu', 'RESPETU'],
        hint: 'Important in Chamorro culture',
        explanation: '"Respetu" means "respect".'
      },
      {
        id: id('cult', 4),
        type: 'multiple_choice',
        question: 'What is "Manamko\'" in English?',
        options: ['Children', 'Elders/Elderly', 'Parents', 'Friends'],
        correctAnswer: 'Elders/Elderly',
        explanation: '"Manamko\'" means "elders" or "elderly" — highly respected in Chamorro culture.'
      },
      {
        id: id('cult', 5),
        type: 'fill_blank',
        question: 'Complete: "___" (Wedding celebration)',
        correctAnswer: 'Fandånggo',
        acceptableAnswers: ['Fandånggo', 'Fandanggo', 'fandanggo', 'fandånggo'],
        hint: 'A wedding party',
        explanation: '"Fandånggo" means "wedding celebration".'
      },
      {
        id: id('cult', 6),
        type: 'multiple_choice',
        question: 'What does "Chenchule\'" refer to?',
        options: ['A dance', 'Gift-giving tradition', 'A type of food', 'A greeting'],
        correctAnswer: 'Gift-giving tradition',
        explanation: '"Chenchule\'" is the traditional Chamorro gift-giving practice, especially for important events.'
      },
      {
        id: id('cult', 7),
        type: 'multiple_choice',
        question: 'What does "Inafa\'maolek" mean?',
        options: ['Sadness', 'Harmony/Getting along', 'Independence', 'Strength'],
        correctAnswer: 'Harmony/Getting along',
        explanation: '"Inafa\'maolek" means "harmony" or "getting along" — a core Chamorro value.'
      }
    ]
  }
];

// Get a quiz category by ID
export function getQuizCategory(categoryId: string): QuizCategory | undefined {
  return QUIZ_CATEGORIES.find(cat => cat.id === categoryId);
}

// Shuffle questions for variety
export function shuffleQuestions(questions: QuizQuestion[]): QuizQuestion[] {
  const shuffled = [...questions];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const PUNCTUATION = /^[\s.,!?…:;"“”]+|[\s.,!?…:;"“”]+$/g;

/** The word with its marks: only case, spacing, the punctuation around it and the kind of apostrophe or hyphen are evened out. */
function writtenForm(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[‘’ʼ`´]/g, "'").replace(/\u2011/g, '-').replace(PUNCTUATION, '').replace(/\s+/g, ' ');
}

/** The word without its marks. A hyphen is one of them, so na'ån-mu can be typed "naan mu" or "naanmu". */
function plainForms(text: string): string[] {
  const plain = normalizeChamorro(writtenForm(text));
  return [plain.replace(/-/g, ' '), plain.replace(/-/g, '')];
}

const wordsOf = (text: string) => text.split(/\s+/).filter(word => writtenForm(word));

/** The blank's own words, when the whole sentence of a fill-in question was typed: "Håfa Adai" for "Håfa ___". */
function typedInBlank(question: QuizQuestion, userAnswer: string): string | undefined {
  if (question.type !== 'fill_blank') return undefined;
  // The sentence is in quotes, or comes after "Complete the sequence:".
  const sentence = /"([^"]*___[^"]*)"/.exec(question.question)?.[1] ?? question.question.slice(question.question.indexOf(':') + 1);
  const [before, after] = sentence.split('___').map(wordsOf);
  const typed = wordsOf(userAnswer);
  if (!after || typed.length <= before.length + after.length) return undefined;
  const end = typed.length - after.length;
  const same = (words: string[], asked: string[]) => words.every((word, index) => plainForms(word)[0] === plainForms(asked[index])[0]);
  return same(typed.slice(0, before.length), before) && same(typed.slice(end), after) ? typed.slice(before.length, end).join(' ') : undefined;
}

export type AnswerVerdict = 'correct' | 'close' | 'incorrect';

const OTHER_WORDS = new Set(otherWords.words);
const OTHER_IN_SAME_SPELLING = new Set(otherWords.sameSpelling);
/** O and u, or e and i, are mostly two spellings of one word: the one in Guam and the one in the CNMI. */
const oneSpelling = (word: string) => word.replace(/u/g, 'o').replace(/i/g, 'e');

/** Whether what was typed is a word of its own, and not a slip in one of these answers. */
function isOtherWord(typed: string, answers: string[]): boolean {
  const word = plainForms(typed)[0];
  return OTHER_WORDS.has(word) && answers.map(answer => plainForms(answer)[0])
    .every(answer => oneSpelling(answer) !== oneSpelling(word) || OTHER_IN_SAME_SPELLING.has(`${answer} ${word}`));
}

const GUIDED_ANSWERS: Partial<Record<string, { right: string[]; close: string[] }>> = guidedAnswers;

/**
 * Judge an answer to any quiz question.
 *
 * Only a word with that whole meaning is right. A near spelling, or a word that shares part of the
 * meaning, is "close": the page says so, shows the answer and leaves the question out of the score.
 *
 * The word is read as typed first: håga' is blood, so it is close for "daughter" (håga). Missing or
 * wrong marks are forgiven only when what was typed is no other word. In a fill-in question the whole
 * sentence counts the same as the word in the blank. Another real word in nearly the same letters is
 * wrong: bihu is grandfather, so it is no slip in tihu (uncle). The API lists those words for
 * its dictionary questions. For the questions in this file they come from guidedAnswers.json, beside the
 * answers written here. api/scripts/build_guided_answers.py works out that file and otherWords.json.
 */
export function judgeAnswer(question: QuizQuestion, userAnswer: string): AnswerVerdict {
  const written = [question.correctAnswer, ...(question.acceptableAnswers ?? [])];
  if (question.type === 'multiple_choice') {
    const chosen = userAnswer.trim().toLowerCase();
    return written.some(answer => answer.toLowerCase() === chosen) ? 'correct' : 'incorrect';
  }
  const fromDictionary = question.wordId !== undefined || question.closeAnswers !== undefined;
  const guided = fromDictionary ? undefined : GUIDED_ANSWERS[question.id];
  const right = [...written, ...(guided?.right ?? [])];
  const close = question.closeAnswers ?? guided?.close ?? [];
  const judge = (typed: string): AnswerVerdict => {
    const asWritten = (answer: string) => writtenForm(answer) === writtenForm(typed);
    const plain = plainForms(typed);
    const withoutMarks = (answer: string) => plainForms(answer).some((form, index) => form === plain[index]);
    if (!writtenForm(typed)) return 'incorrect';
    if (right.some(asWritten)) return 'correct';
    if (close.some(asWritten)) return 'close';
    if (right.some(withoutMarks)) return 'correct';
    const nearSpelling = right.some(answer => similarityScore(answer, typed) >= 0.75);
    if (close.some(withoutMarks)) return 'close';
    return nearSpelling && !question.wrongAnswers?.some(withoutMarks) && !isOtherWord(typed, right) ? 'close' : 'incorrect';
  };
  const verdict = judge(userAnswer);
  const blank = verdict === 'correct' ? undefined : typedInBlank(question, userAnswer);
  if (blank === undefined) return verdict;
  const inBlank = judge(blank);
  return inBlank === 'incorrect' ? verdict : inBlank;
}
