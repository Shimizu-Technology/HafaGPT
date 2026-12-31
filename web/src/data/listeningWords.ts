/** A word that is played, and the English side it is drawn from. */
export interface HeardWord {
  chamorro: string;
  english: string;
  /** Its card's meaning side, when that says it another way. */
  card?: string;
  /** What is played and shown, when it's more than the word. */
  said?: string;
}
export interface HeardTopic {
  id: string;
  name: string;
  words: HeardWord[];
}

export const SOUND_MATCH_TOPICS: HeardTopic[] = [
  {
    id: 'animals',
    name: 'Animals',
    words: [
      { chamorro: "Ga'lågu", english: 'Dog' },
      { chamorro: 'Katu', english: 'Cat' },
      { chamorro: 'Månnok', english: 'Chicken' },
      { chamorro: 'Babui', english: 'Pig' },
      { chamorro: 'Guihan', english: 'Fish' },
      { chamorro: 'Haggan', english: 'Turtle' },
      { chamorro: 'Paluma', english: 'Bird' },
      { chamorro: 'Karabao', english: 'Carabao', card: 'Carabao / Water Buffalo' },
    ],
  },
  {
    id: 'colors',
    name: 'Colors',
    words: [
      { chamorro: "Agaga'", english: 'Red' },
      { chamorro: 'Asut', english: 'Blue' },
      { chamorro: 'Betde', english: 'Green' },
      { chamorro: 'Amariyu', english: 'Yellow' },
      { chamorro: 'Kulot kåhet', english: 'Orange' },
      { chamorro: 'Kulot lila', english: 'Purple' },
      { chamorro: "Å'paka'", english: 'White' },
      { chamorro: 'Åttilung', english: 'Black' },
    ],
  },
  {
    id: 'food',
    name: 'Food',
    words: [
      { chamorro: 'Niyok', english: 'Coconut palm', card: 'Coconut / Coconut palm' },
      { chamorro: 'Chotda', english: 'Green banana' },
      { chamorro: 'Mångga', english: 'Mango' },
      { chamorro: "Hineksa'", english: 'Cooked rice', card: 'Rice (cooked)' },
      { chamorro: "Månnge'", english: 'Delicious' },
      { chamorro: 'Kåtne', english: 'Meat' },
      { chamorro: "Chåda'", english: 'Egg' },
      { chamorro: 'Hånom', english: 'Water' },
    ],
  },
  {
    id: 'nature',
    name: 'Nature',
    words: [
      { chamorro: 'Flores', english: 'Flower' },
      { chamorro: 'Trongkon niyok', english: 'Palm tree' },
      { chamorro: 'Tåsi', english: 'Ocean', card: 'Ocean / Sea' },
      { chamorro: 'Atdao', english: 'Sun' },
      { chamorro: 'Pilan', english: 'Moon' },
      { chamorro: "Puti'on", english: 'Star' },
      { chamorro: 'Uchan', english: 'Rain' },
      { chamorro: "Manglo'", english: 'Wind' },
    ],
  },
  {
    id: 'numbers',
    name: 'Numbers',
    words: [
      { chamorro: 'Unu', english: 'One', card: 'One (1)' },
      { chamorro: 'Dos', english: 'Two', card: 'Two (2)' },
      { chamorro: 'Tres', english: 'Three', card: 'Three (3)' },
      { chamorro: 'Kuåtro', english: 'Four', card: 'Four (4)' },
      { chamorro: 'Sinko', english: 'Five', card: 'Five (5)' },
      { chamorro: 'Sais', english: 'Six', card: 'Six (6)' },
      { chamorro: 'Siete', english: 'Seven', card: 'Seven (7)' },
      { chamorro: 'Ocho', english: 'Eight', card: 'Eight (8)' },
    ],
  },
];

const topic = (id: string) => SOUND_MATCH_TOPICS.find(one => one.id === id)!;

export const COLOR_TOUCH_TOPICS: HeardTopic[] = [{
  ...topic('colors'),
  words: [...topic('colors').words, { chamorro: 'Kulot di rosa', english: 'Pink' }, { chamorro: 'Kulot chukulåti', english: 'Brown' }],
}];

/** One to ten, in order. */
export const NUMBER_TAP_TOPICS: HeardTopic[] = [{
  ...topic('numbers'),
  words: [...topic('numbers').words, { chamorro: 'Nuebi', english: 'Nine', card: 'Nine (9)' }, { chamorro: 'Dies', english: 'Ten', card: 'Ten (10)' }],
}];

export const SIMON_SAYS_TOPICS: HeardTopic[] = [{
  id: 'body_parts',
  name: 'Body Parts',
  words: [
    { chamorro: 'Ulu', english: 'Head', said: 'Påtti i ulu-mu!' },
    { chamorro: 'Åtadok', english: 'Eyes', card: 'Eye / Eyes', said: 'Påtti i åtadok-mu!' },
    { chamorro: 'Talanga', english: 'Ears', card: 'Ear / Ears', said: 'Påtti i talanga-mu!' },
    { chamorro: "Gui'eng", english: 'Nose', said: "Påtti i gui'eng-mu!" },
    { chamorro: 'Pachot', english: 'Mouth', said: 'Påtti i pachot-mu!' },
    { chamorro: 'Kannai', english: 'Hand', card: 'Hand / Hands', said: "Na'fåna i kannai-mu!" },
    { chamorro: 'Addeng', english: 'Foot', card: 'Foot / Feet / Leg', said: "Na'fåna i addeng-mu!" },
    { chamorro: 'Tuyan', english: 'Stomach', card: 'Stomach / Belly', said: 'Påtti i tuyan-mu!' },
  ],
}];

export const PICTURE_PAIRS_TOPICS: HeardTopic[] = [
  topic('animals'),
  topic('colors'),
  { ...topic('food'), words: [...topic('food').words.filter(word => word.english !== 'Delicious'), { chamorro: 'Kelaguen', english: 'Citrus-cured meat' }] },
  topic('nature'),
];
