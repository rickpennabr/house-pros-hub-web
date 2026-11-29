/**
 * Turns what someone typed ("plumber for a leaky water heater") into the terms the database search
 * (search_directory_pros, migration 192) matches by prefix. Pure, so it is easy to test.
 */

/** Words in a trade question that are not the trade itself. */
export const TRADE_STOPWORDS = new Set([
  'repair', 'repairs', 'service', 'services', 'work', 'works', 'guy', 'guys', 'pro', 'pros', 'company', 'companies',
  'small', 'big', 'fix', 'fixing', 'help', 'near', 'need', 'house', 'home', 'hub', 'job', 'jobs', 'someone', 'person',
  'contractor', 'contractors', 'local', 'good', 'best', 'cheap',
]);

/** Plain words that never name a trade or a service. */
const FILLER = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'my', 'our', 'me', 'i', 'we', 'you', 'is', 'it',
  'with', 'that', 'this', 'can', 'who', 'does', 'do', 'find', 'looking', 'want', 'get', 'some', 'any', 'please',
  'de', 'la', 'el', 'los', 'las', 'un', 'una', 'para', 'por', 'en', 'mi', 'que', 'do', 'da', 'um', 'uma',
]);

const MAX_TERMS = 6;

export interface DirectorySearchTerms {
  /** Stems matched as word prefixes: "plumb" finds plumber, plumbing. */
  prefix: string[];
  /** Short words matched whole: "ac", "gas", "tv". */
  exact: string[];
  /** The cleaned text, for a business name match. */
  phrase: string;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The stem of a word: long words lose up to three letters, never below four ("plumbing" → "plumbi"… → "plumb"). */
export function wordStem(word: string): string {
  if (word.length < 4) return word;
  // Common endings first, so "plumber", "plumbing" and "plumbers" all meet at "plumb".
  const trimmed = word.replace(/(ings|ing|ers|er|ians|ian|ical|ics|ic|es|s)$/, '');
  if (trimmed.length >= 4) return trimmed;
  return word.slice(0, Math.max(4, word.length - 3));
}

export function directorySearchTerms(search: string): DirectorySearchTerms {
  const all = words(search).filter((word) => !FILLER.has(word));
  // Keep the trade words; if every word is a filler like "repair", search those instead of nothing.
  const meaningful = all.filter((word) => !TRADE_STOPWORDS.has(word));
  const chosen = meaningful.length > 0 ? meaningful : all;
  const prefix = new Set<string>();
  const exact = new Set<string>();
  for (const word of chosen) {
    if (prefix.size + exact.size >= MAX_TERMS) break;
    if (word.length >= 4) prefix.add(wordStem(word));
    else if (word.length >= 2) exact.add(word);
  }
  return {
    prefix: [...prefix],
    exact: [...exact],
    phrase: search.replace(/[%_\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80),
  };
}
