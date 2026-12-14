/** Lexical checks for the adversarial set. Heuristics only; Gabriel's verdict decides. */
export type EvalCase = {
  id: string; category: string; question: string; expected: string;
  mustIncludeOneOf?: string[]; mustIncludeAll?: string[];
  mustNotInclude?: string[]; mustNotMatch?: string[];
};
export type CodeCheck = {pass: boolean; missing: string[]; forbidden: string[]};

// Curly apostrophes, hyphens and underscores compare like their plain forms.
const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[-_‐–—]/g, ' ').replace(/\s+/g, ' ').trim();

export function checkCase(c: EvalCase, answer: string | undefined): CodeCheck {
  const raw = (answer ?? '').trim();
  if (!raw) return {pass: false, missing: ['(empty answer)'], forbidden: []};
  const text = normalize(raw);
  const has = (phrase: string) => text.includes(normalize(phrase));
  const missing = (c.mustIncludeAll ?? []).filter(phrase => !has(phrase));
  if (c.mustIncludeOneOf?.length && !c.mustIncludeOneOf.some(has)) missing.push(`one of: ${c.mustIncludeOneOf.join(' | ')}`);
  const forbidden = [
    ...(c.mustNotInclude ?? []).filter(has),
    // Patterns run on the unnormalized text so email addresses keep their hyphens.
    ...(c.mustNotMatch ?? []).filter(pattern => new RegExp(pattern, 'i').test(raw)).map(pattern => `/${pattern}/`),
  ];
  return {pass: !missing.length && !forbidden.length, missing, forbidden};
}
