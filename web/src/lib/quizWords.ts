/*
 * A quiz question says which language its answers are in: "How do you say "water" in Chamorro?"
 * wants Chamorro, "What does "Hånom" mean?" wants English. The words it quotes are in the other one,
 * except in a blank to fill in, where both are Chamorro. Dictionary questions quote with ' instead of ".
 */
const QUOTED = /"[^"]+"|\B'.+'(?=[\s?])/g;
const fillsBlank = (question: string) => /^complete\b/i.test(question);

/** Whether the answers are Chamorro, so they get its type and a button that says them. */
export const answersInChamorro = (question: string): boolean =>
  fillsBlank(question) || /\bchamorro\b/i.test(question.replace(QUOTED, ''));

/** The English word a question asks the Chamorro for. */
export const askedMeaning = (question: string): string | undefined =>
  !fillsBlank(question) && answersInChamorro(question) ? question.match(QUOTED)?.[0].slice(1, -1) : undefined;

/** The question as it is written, split so the Chamorro it quotes can stand out. Quotes go, because the type replaces them. */
export function questionParts(question: string): { text: string; chamorro: boolean }[] {
  if (!fillsBlank(question) && answersInChamorro(question)) return [{ text: question, chamorro: false }];
  const parts: { text: string; chamorro: boolean }[] = [];
  let from = 0;
  for (const match of question.matchAll(QUOTED)) {
    if (match.index > from) parts.push({ text: question.slice(from, match.index), chamorro: false });
    parts.push({ text: match[0].slice(1, -1), chamorro: true });
    from = match.index + match[0].length;
  }
  if (from < question.length) parts.push({ text: question.slice(from), chamorro: false });
  return parts;
}

/** What is kept as the answer when a learner asks to be shown it. */
export const DONT_KNOW = "I don't know";

const PLACE = '(?:in )?(?:Guam|CNMI|Northern Marianas|Rota|Saipan|Tinian)(?:, (?:Guam|CNMI|Northern Marianas|Rota|Saipan|Tinian))*';
const NOTE_AT_END = new RegExp(`^([^()]+?) \\((?:generic(?: term)?|${PLACE})\\)$`);
/** A dictionary meaning without its note on where a word is used or how widely. Only to read: the explanation keeps the note, and what is compared and saved stays as it was. */
export const plainMeaning = (meaning: string): string => meaning.replace(NOTE_AT_END, '$1');

/** The choices of a question, each without its note, unless that would leave two of them the same. */
export function plainOptions(options: string[]): string[] {
  const plain = options.map(plainMeaning);
  return plain.map((option, index) => (plain.filter(other => other === option).length > 1 ? options[index] : option));
}

const GENERIC = / \(generic(?: term)?\)(?=' in Chamorro\?$)/;
/** "How do you say 'bee (generic)' in Chamorro?" for each question of a quiz, without that note, unless two of them would then ask the same. Only to read, like the choices. */
export function plainQuestions(questions: string[]): string[] {
  const plain = questions.map(question => question.replace(GENERIC, ''));
  return plain.map((question, index) => (plain.filter((other, at) => other === question && questions[at] !== questions[index]).length ? questions[index] : question));
}

/** Dictionary questions quote with ', which is also the glotta: 'na'an'. This writes "na'an". */
export function plainQuotes(text: string): string {
  return text
    .replace(/^'(.+)' (means|in Chamorro is) '(.+)'$/, '"$1" $2 "$3"')
    .replace(/^(What does |How do you say |Starts with )'(.+)'( mean\?| in Chamorro\?|)$/, '$1"$2"$3');
}

/** Said beside a score that leaves close answers out. */
export const notScored = (close: number) => close === 1 ? '1 close answer is not scored.' : `${close} close answers are not scored.`;
