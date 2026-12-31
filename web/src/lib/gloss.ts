/** The separate short meanings in a dictionary definition: "noun. water; liquid." gives water, liquid. */
export function glosses(definition: string): string[] {
  return definition
    .replace(/^(?:noun|verb|adjective|adverb|n|v|adj|adv|int|vi|vt)\.\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .split(/[;,.]/)
    .map(part => part.trim().toLowerCase().replace(/^(?:a|an|the|to) /, ''))
    .filter(Boolean);
}

/** The meaning to look for other words by, when it is short enough to be one. */
export function mainGloss(definition: string): string {
  const [first = ''] = glosses(definition);
  return first.length >= 3 && first.split(/\s+/).length <= 2 ? first : '';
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
