export interface WordleWord {
  /** In capitals, as it is typed. */
  word: string;
  meaning: string;
  /** The dictionaries' spelling, when the game leaves off the glottal stop at the end. Shown once the word is solved or missed. */
  spelled?: string;
}

/** Our own words for Wordle, by their number of letters. */
export const WORDLE_WORDS: Record<4 | 5 | 6, WordleWord[]> = {
  // 4-letter words (Easy)
  4: [
    { word: 'TÅNO', spelled: "Tåno'", meaning: 'land/earth' },
    { word: 'NÅNA', meaning: 'mother' },
    { word: 'TÅTA', meaning: 'father' },
    { word: 'HÅFA', meaning: 'what/hello' },
    { word: 'ADAI', meaning: 'greeting word' },
    { word: 'EGGA', spelled: "Egga'", meaning: 'watch/see' },
    { word: 'GUMA', spelled: "Guma'", meaning: 'house' },
    { word: 'NENI', meaning: 'baby' },
    { word: 'LÅHI', meaning: 'male/son' },
    { word: 'HÅGA', meaning: 'daughter' },
    { word: 'LAGU', meaning: 'north' },
    { word: 'TASI', meaning: 'sea/ocean' },
  ],
  // 5-letter words (Medium)
  5: [
    { word: 'HÅNOM', meaning: 'water' },
    { word: 'GUÅFI', meaning: 'fire' },  // Moved from 4-letter list (actually 5 letters)
    { word: 'NIYOK', meaning: 'coconut palm' },
    { word: 'KÅDDO', meaning: 'soup/broth' },
    { word: 'KÅTNE', meaning: 'meat' },
    { word: 'HUGUA', meaning: 'two' },
    { word: 'SAGAN', meaning: 'place' },
    { word: 'LEMÅI', meaning: 'breadfruit' },
    { word: 'PUGUA', spelled: "Pugua'", meaning: 'betel nut' },
    { word: 'GIMEN', meaning: 'drink' },
    { word: 'MAIGO', spelled: "Maigo'", meaning: 'sleep' },
    { word: 'HÅNAO', meaning: 'go' },
    { word: 'FATTO', meaning: 'come' },
    { word: 'TUNGO', spelled: "Tungo'", meaning: 'know' },
    { word: 'PALÅO', meaning: 'woman' },
    { word: 'TÅTTE', meaning: 'back/behind' },
  ],
  // 6-letter words (Hard)
  6: [
    { word: 'PÅTGON', meaning: 'child' },
    { word: 'LALÅHI', meaning: 'man/male' },
    { word: 'BUNITA', meaning: 'beautiful' },
    { word: 'DIKIKE', spelled: "Dikike'", meaning: 'small' },
    { word: 'MÅNGGA', meaning: 'mango' },
    { word: 'GOLLAI', meaning: 'vegetables' },
    { word: 'CHOCHO', meaning: 'eat' },
    { word: 'MAPÅGA', meaning: 'awake' },
    { word: 'NÅLANG', meaning: 'hungry' },
    { word: "CHE'LU", meaning: 'sibling' },
    { word: 'MAOLEK', meaning: 'good/well' },
    { word: 'ASAINA', meaning: 'owner/lord' },
    { word: 'GUÅHAN', meaning: 'Guam' },
    { word: 'TÅOTAO', meaning: 'person' },
  ],
};
