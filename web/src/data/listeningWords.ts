/** A word that is played, and the English side it is drawn from. */
export interface HeardWord {
  chamorro: string;
  english: string;
  /** Its card's meaning side, when that says it another way. */
  card?: string;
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
