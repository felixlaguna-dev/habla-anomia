// Spanish syllables, stress and rhyme computed from spelling, following the
// orthographic conventions of the RAE: vowel sequences are classified by their
// letters, not by how a given speaker pronounces them (guion is one syllable).
//
// Every function takes a word or a whole name; anything that is not a letter
// separates words. Other languages' names get a best-effort answer, never an
// error.
//
// Not recoverable from spelling, and not attempted:
// - the prefix boundary of sub-ra-yar (computed su-bra-yar);
// - the second stress of adverbs in -mente that keep a written accent (fácilmente);
// - the stress of unadapted loans. They are stressed as if Spanish (rug-BY,
//   hoc-KEY, ket-CHUP, smart-WATCH, web-CAM), so their rhyme is not reliable.
//
// Callers must:
// - exclude identical and same-sounding words from rhyme exercises: `rhymes` is
//   true for vaca and baca;
// - not ask for the syllable count of a word with `hasAmbiguousSyllableCount`.

/** A letter, or a digraph that spells one sound. */
interface Unit {
  text: string;
  /** Lower case; vowels also lose their marks. */
  letter: string;
  /** Strong vowels never share a syllable; weak ones join a neighbour. Null for consonants. */
  vowel: 'strong' | 'weak' | null;
  accented: boolean;
}
type Syllable = Unit[];

// An apostrophe belongs to its word: L'Hospitalet starts with "L'Hos".
const WORD = /[\p{L}\p{M}'’]+/gu;
const UNIT = /qu(?=[aeiouáéíóú])|gu(?=[eiéí])|ch|ll|rr|./giu;
const INSEPARABLE_ONSET = /^(?:[pbtdcgf]r|[pbcgf]l)$/;
const WRITTEN_ACCENT = /[\u0300\u0301]/;
const DIAERESIS = '\u0308';

/** Syllables in order, with the original letters and capitals: 'Pingüino' → ['Pin', 'güi', 'no']. */
export function syllabify(text: string): string[] {
  return parse(text).flat().map(textOf);
}

/**
 * What each syllable sounds like, spelled as in {@link rhymeOf}: hoja → ['o', 'ja'].
 * For comparing, not for display.
 */
export function syllableSounds(text: string): string[] {
  return parse(text).flat().map((syllable) =>
    syllable.map((unit, i) => soundOf(unit, syllable[i + 1])).join('')
  );
}

/** First syllable of a name, or '' if it has no letters. */
export function firstSyllable(text: string): string {
  return syllabify(text)[0] ?? '';
}

/** Spanish, Galician and Catalan articles that open a name: La Rioja, A Coruña, L'Hospitalet. */
const ARTICLE = /^\s*(?:(?:el|la|los|las|els|les|a|o)\s+|l['’])(?=\p{L})/iu;

/** A name without the article it opens with, which says nothing about the name. */
export function withoutArticle(name: string): string {
  return name.replace(ARTICLE, '');
}

/** Index into `syllabify(text)` of the stress that ends the phrase, or -1 if it has no syllables. */
export function stressedSyllableIndex(text: string): number {
  const words = parse(text);
  const last = words[words.length - 1];
  return last ? words.flat().length - last.length + stressOf(last) : -1;
}

/**
 * Sound of a word from its stressed vowel to the end, spelled so that equal
 * strings are consonant rhymes to a listener in Spain:
 * - spelling variants of one sound merge: b/v, c/qu/k, g/gu, g/j and c/z before
 *   e or i; h is silent; accents and ü are not sounds;
 * - ll and y merge, because most of Spain pronounces them alike;
 * - s and c/z stay apart (casa does not rhyme with caza).
 * Empty when the text has no vowel. A key for comparing, not text to display.
 */
export function rhymeOf(text: string): string {
  const word = parse(text).pop();
  if (!word) return '';
  const stress = stressOf(word);
  const stressedVowel = nucleusOf(word[stress]);
  if (!stressedVowel) return '';
  const units = word.slice(stress).flat();
  return units
    .slice(units.indexOf(stressedVowel))
    .map((unit, i, tail) => soundOf(unit, tail[i + 1]))
    .join('');
}

/**
 * Whether speakers may disagree with the written syllable count, because a rising
 * diphthong is commonly spoken as two syllables: radiador, piano, construir.
 * It errs towards true, except for ie and ue: they are nearly always one
 * syllable (puerta, diente), and spelling does not reveal the exceptions
 * (cliente, cruel). After the stress nobody splits them (farmacia).
 */
export function hasAmbiguousSyllableCount(text: string): boolean {
  return parse(text).some((word) =>
    word.slice(0, stressOf(word) + 1).some((syllable) => {
      const vowels = syllable.filter((unit) => unit.vowel);
      return vowels.some((unit, i) => {
        const next = vowels[i + 1];
        return unit.vowel === 'weak' && !!next && next.letter !== 'e' && next.letter !== 'y';
      });
    })
  );
}

/** Whether two words rhyme in full, from the stressed vowel on. */
export function rhymes(a: string, b: string): boolean {
  const rhyme = rhymeOf(a);
  return rhyme !== '' && rhyme === rhymeOf(b);
}

function parse(text: string): Syllable[][] {
  return (text.normalize('NFC').match(WORD) ?? []).map((word) => divide(toUnits(word)));
}

function toUnits(word: string): Unit[] {
  const texts = word.match(UNIT) ?? [];
  return texts.map((text, i) => {
    const lower = text.toLowerCase();
    const [base, ...marks] = lower.normalize('NFD');
    const isVowel =
      (text.length === 1 && 'aeiou'.includes(base)) ||
      // y is a vowel unless it opens a syllable: rey, but re-yes.
      (lower === 'y' && !/^[aeiou]/i.test(texts[i + 1]?.normalize('NFD') ?? ''));
    if (!isVowel) return { text, letter: lower, vowel: null, accented: false };
    // Catalan ï marks a vowel that stands apart (ra-ïm), which is what strong means here.
    const strong = 'aeo'.includes(base) || (base === 'i' && marks.includes(DIAERESIS));
    return {
      text,
      letter: base,
      vowel: strong ? 'strong' : 'weak',
      accented: WRITTEN_ACCENT.test(marks.join('')),
    };
  });
}

/** Split a word's units into syllables: find the vowel groups, then share out the consonants. */
function divide(units: Unit[]): Syllable[] {
  const starts = [0];
  let previous = -1; // last vowel seen
  units.forEach((unit, i) => {
    if (!unit.vowel) return;
    if (previous >= 0) {
      const between = units.slice(previous + 1, i);
      const silentH = between.length === 1 && between[0].letter === 'h';
      if (between.length > 0 && !silentH) starts.push(i - onsetLength(between));
      else if (isHiatus(units[previous], unit, units[i + 1])) starts.push(i - between.length);
    }
    previous = i;
  });
  return starts.map((start, i) => units.slice(start, starts[i + 1]));
}

/** How many of the consonants between two vowels open the second syllable. */
function onsetLength(consonants: Unit[]): number {
  const lastTwo = consonants.slice(-2).map((unit) => unit.letter).join('');
  return INSEPARABLE_ONSET.test(lastTwo) ? 2 : 1;
}

/** Whether two neighbouring vowels, with or without a silent h between them, may share a syllable. */
function canShare(a: Unit, b: Unit): boolean {
  if (a.vowel === 'strong' && b.vowel === 'strong') return false;
  if (a.letter === b.letter) return false;
  if (a.vowel === 'strong' && b.accented) return false;
  return !(b.vowel === 'strong' && a.accented);
}

/**
 * Whether vowel b starts a new syllable after vowel a. Three vowels share one
 * only as weak-strong-weak (buey), so a weak vowel that can join the vowel
 * after it does, and leaves the one before: ma-la-ui, pa-ra-no-ia, ca-ca-hue-te.
 */
function isHiatus(a: Unit, b: Unit, next: Unit | undefined): boolean {
  return !canShare(a, b) || (b.vowel === 'weak' && !!next?.vowel && canShare(b, next));
}

function stressOf(word: Syllable[]): number {
  const written = word.findIndex((syllable) => syllable.some((unit) => unit.accented));
  if (written >= 0) return written;
  const [beforeLast, last] = [undefined, ...word.flat()].slice(-2);
  // Final y counts as a consonant (con-voy), and so does a consonant group (ro-bots).
  const endsOpen = (unit?: Unit) => !!unit?.vowel && unit.letter !== 'y';
  const penultimate = endsOpen(last) || (/^[ns]$/.test(last?.letter ?? '') && endsOpen(beforeLast));
  return Math.max(0, word.length - (penultimate ? 2 : 1));
}

/** The vowel that carries a syllable; of two weak ones, the second (rui-do), but never a final y (muy). */
function nucleusOf(syllable: Syllable): Unit | undefined {
  const vowels = syllable.filter((unit) => unit.vowel);
  return (
    vowels.find((unit) => unit.accented) ??
    vowels.find((unit) => unit.vowel === 'strong') ??
    vowels.filter((unit) => unit.letter !== 'y').pop() ??
    vowels[0]
  );
}

const SOUNDS: Record<string, string> = { v: 'b', qu: 'k', gu: 'g', ll: 'y', h: '' };

function soundOf({ letter, vowel }: Unit, next: Unit | undefined): string {
  if (vowel) return letter === 'y' ? 'i' : letter;
  const beforeEOrI = !!next?.vowel && 'ei'.includes(next.letter);
  if (letter === 'c') return beforeEOrI ? 'z' : 'k';
  if (letter === 'g') return beforeEOrI ? 'j' : 'g';
  return SOUNDS[letter] ?? letter;
}

const textOf = (syllable: Syllable) => syllable.map((unit) => unit.text).join('');
