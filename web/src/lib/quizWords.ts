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
