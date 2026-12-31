/** The separate short meanings in a dictionary definition: "noun. water; liquid." gives water, liquid. */
export function glosses(definition: string): string[] {
  return definition
    .replace(/^(?:noun|verb|adjective|adverb|n|v|adj|adv|int|vi|vt)\.\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[;,.]/)
    .map(part => part.trim().toLowerCase().replace(/^(?:a|an|the|to) /, ''))
    .filter(Boolean);
}

/** A dictionary meaning in two parts, nothing left out: "read (antipassive); also pray" is "read", then "(antipassive); also pray". */
export function shortMeaning(meaning: string): { main: string; rest: string } {
  let depth = 0;
  let end = meaning.length;
  for (let at = 0; at < meaning.length; at += 1) {
    if (meaning[at] === '(') depth += 1;
    else if (meaning[at] === ')') depth -= 1;
    else if (depth === 0 && (meaning[at] === ';' || (meaning[at] === ',' && meaning[at + 1] === ' '))) { end = at; break; }
  }
  const first = meaning.slice(0, end);
  const main = first.replace(/\s*\([^()]*\)$/, '').trim();
  if (!main) return { main: meaning, rest: '' };
  const note = first.slice(first.indexOf(main) + main.length).trim();
  const after = meaning.slice(end);
  return { main, rest: note ? `${note}${after}` : after.replace(/^[;,]\s*/, '') };
}

const COLORS: Record<string, string> = {
  red: '#c9302c', yellow: '#f5c332', blue: '#2b6cb8', green: '#3c8a4e', white: '#ffffff', black: '#1c1512',
  brown: '#7a4a2b', gray: '#8b8b8b', grey: '#8b8b8b', pink: '#ef9bb4', orange: '#ee8130', purple: '#7a4fa3',
};
const NEAR: Record<string, string> = {
  whitish: '#f1ede4', blackish: '#4a433f', blueish: '#a9c6e3', bluish: '#a9c6e3', grayish: '#c6c6c4', greyish: '#c6c6c4', purplish: '#c3addb',
  greenish: '#a9cfae', brownish: '#b8937a', reddish: '#e29a92', yellowish: '#f8e3a0',
};

/** A real sample for a color word: "green (color)" is green, "grayish, containing gray color" a pale gray. */
export function colorSample(definition: string): string | undefined {
  const [first = ''] = glosses(definition.replace(/\bcolor\b/gi, ' '));
  return COLORS[first] ?? NEAR[first];
}
