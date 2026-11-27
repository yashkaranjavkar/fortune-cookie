import { urlParts } from './urlParts';

// Compares what the player marked on a fortune against its real invalid part (if any),
// used by the torch-inspection step to both reveal correct/wrong/missed spans and to
// grade the marking - feeding the "Payment as per inspection" table's amounts.

// cleared: a valid fortune the player had sorted into Faulty, then called "nothing wrong"
// with at the Marking Bench. Catching your own sorting slip earns nothing - otherwise a
// wrong Faulty sort (−₹500) plus a free +₹1000 here would pay MORE than sorting it into
// Approved, making Faulty the safe answer to every doubt.
export const REWARD_AMOUNT = { correct: 1000, partial: 0, cleared: 0, wrong: -800 };

// What a faulty fortune's mark should be on - where its giveaway is:
//   'sentence'  a real link in a sentence that has nothing to do with that website
//               (urlType 'legitimate', textType 'unrelated'): the link is fine, the
//               sentence is what's wrong, so the sentence is what to mark
//   'link'      everything else - a fake link is what's wrong (sus_related,
//               sus_unrelated), and fortunes without these labels (Level 1's pool)
export function markTargetOf(fortune) {
  return fortune.urlType === 'legitimate' && fortune.textType === 'unrelated' ? 'sentence' : 'link';
}

// The sentence of a fortune: everything but its link (the text before it and the text
// after it), as [{ start, end }] within fullText. The whole text when there's no link.
export function sentenceRanges(fullText, fortune) {
  const at = fortune.url ? fullText.indexOf(fortune.url) : -1;
  if (at === -1) return [{ start: 0, end: fullText.length }];
  return [{ start: 0, end: at }, { start: at + fortune.url.length, end: fullText.length }]
    .filter(r => fullText.slice(r.start, r.end).trim());
}

// What exactly is faulty in a faulty fortune's link - the part the player should mark.
//   - a fake link (urlType 'suspicious', with the real website in fortune.domain): only
//     the parts of the address that aren't the real website's - "ecmnomictimes" in
//     ecmnomictimes.com, ".net" in x.net, "linked.in" in linked.in.com, "random" in
//     tcs.random.com. Marking those is the skill; ".com" on a fake is not what's wrong.
//   - otherwise fortune.invalidPart (the whole link).
// Returns { start, end } within fullText, or null.
const normPart = (t) => t.replace(/^\./, '').toLowerCase();
export function invalidRangeOf(fullText, fortune) {
  const { invalidPart, urlType, domain, url } = fortune;
  const whole = findRange(fullText, invalidPart);
  if (urlType !== 'suspicious' || !domain || !url) return whole;
  const at = fullText.indexOf(url);
  if (at === -1) return whole;
  const real = new Set(urlParts(domain).map(p => normPart(p.text)));
  const bad = urlParts(url).filter(p =>
    !/^[a-z][a-z0-9+.-]*:\/\/$/i.test(p.text) // the protocol
    && !p.text.startsWith('/')                 // the path
    && normPart(p.text) !== 'www'
    && !real.has(normPart(p.text)));
  if (!bad.length) return whole;
  return { start: at + bad[0].start, end: at + bad[bad.length - 1].end };
}

// at: where the needle is known to start (the player's mark is kept by position, so a
// word that appears twice is found where it was marked); otherwise its first occurrence
function findRange(fullText, needle, at) {
  if (!needle) return null;
  const known = typeof at === 'number' && fullText.substr(at, needle.length) === needle;
  const start = known ? at : fullText.indexOf(needle);
  if (start === -1) return null;
  return { start, end: start + needle.length };
}

// Where the player's mark is, as [{ start, end }]: the sentence (fortune.markedKind
// 'sentence', from the Marking Bench), or the marked run of the link
function markedRangesOf(fullText, fortune, markedText) {
  if (!markedText) return [];
  if (fortune.markedKind === 'sentence') return sentenceRanges(fullText, fortune);
  const r = findRange(fullText, markedText, fortune.markedStart);
  return r ? [r] : [];
}

// Where the mark should be, as [{ start, end }]: the sentence, or the faulty part of
// the link (see markTargetOf)
function invalidRangesOf(fullText, fortune) {
  if (!fortune.isPhishy) return [];
  if (markTargetOf(fortune) === 'sentence') return sentenceRanges(fullText, fortune);
  const r = invalidRangeOf(fullText, fortune);
  return r ? [r] : [];
}

const inAny = (ranges, start, end) => ranges.some(r => start >= r.start && end <= r.end);

// Splits fullText into ordered, non-overlapping segments, each tagged with whether
// it's the correctly-identified overlap, a wrongly-marked part, a missed invalid
// part, or plain untagged text. Handles the marked and invalid ranges landing
// anywhere relative to each other (exact match, partial overlap, no overlap), and a
// sentence mark (the text on both sides of the link).
//
// fortune.isPhishy is a real yes/no only where ground-truth data exists (Level 1's
// pool, see src/utils/level1Fortunes.js). Levels that don't have that data yet still
// share this screen, so `undefined` (rather than `false`) means "unknown" and gets
// the old, simpler treatment: whatever was marked just reads back as "correct",
// with no wrong/missed comparison, instead of being misgraded as a false alarm.
export function diffFortuneMarking(fullText, fortune, markedText) {
  const marked = markedRangesOf(fullText, fortune, markedText);
  const unknown = fortune.isPhishy === undefined;
  const invalid = unknown ? [] : invalidRangesOf(fullText, fortune);
  // A mark that takes in the whole faulty part is right even if it also takes in some
  // of the link's genuine parts (e.g. the whole of "ecmnomictimes.com") - those extras
  // read back as plain, not as a wrong mark
  const covers = invalid.length > 0 && invalid.every(r => inAny(marked, r.start, r.end));

  const breaks = Array.from(new Set([
    0,
    fullText.length,
    ...invalid.flatMap(r => [r.start, r.end]),
    ...marked.flatMap(r => [r.start, r.end]),
  ])).sort((a, b) => a - b);

  const segments = [];
  for (let i = 0; i < breaks.length - 1; i++) {
    const start = breaks[i];
    const end = breaks[i + 1];
    if (start === end) continue;
    const inInvalid = inAny(invalid, start, end);
    const inMarked = inAny(marked, start, end);
    let kind = 'plain';
    if (inMarked && (unknown || inInvalid)) kind = 'correct';
    else if (inMarked) kind = covers ? 'plain' : 'wrong';
    else if (inInvalid) kind = 'missed';
    segments.push({ text: fullText.slice(start, end), kind });
  }
  return segments;
}

// Grades one marked fortune into 'correct' | 'partial' | 'cleared' | 'wrong', matching the
// "Payment as per inspection" table (PaymentInspectionScreen). Levels without
// ground-truth data (isPhishy undefined) always grade 'correct', matching the old
// unconditional "Correct identification" behaviour.
export function gradeFortuneMarking(fullText, fortune, markedText) {
  if (fortune.isPhishy === undefined) return 'correct';
  if (!fortune.isPhishy) {
    // Nothing was actually wrong with this fortune (it shouldn't be in the Faulty tray
    // at all): leaving it unmarked just catches the slip ('cleared', ₹0); marking the
    // sentence or any part of a legitimate URL is a false alarm.
    return markedText ? 'wrong' : 'cleared';
  }
  if (!markedText) return 'wrong'; // missed the invalid part entirely

  const target = markTargetOf(fortune);
  if (fortune.markedKind === 'sentence') {
    if (target === 'sentence') return 'correct';
    // a fake link in an unrelated sentence (sus_unrelated): the sentence IS off too,
    // so marking it isn't a false alarm - but the fake link is what had to be caught
    return fortune.textType === 'unrelated' ? 'partial' : 'wrong';
  }
  // the link of a legitimate_unrelated fortune is real - marking it is a false alarm
  if (target === 'sentence') return 'wrong';

  // correct: the mark takes in all of the faulty part (more of the link is fine);
  // partial: it takes in some of it; wrong: none of it
  const invalidRange = invalidRangeOf(fullText, fortune);
  const markedRange = findRange(fullText, markedText, fortune.markedStart);
  if (!invalidRange || !markedRange) return 'wrong';
  if (markedRange.start <= invalidRange.start && markedRange.end >= invalidRange.end) return 'correct';
  if (markedRange.start < invalidRange.end && markedRange.end > invalidRange.start) return 'partial';
  return 'wrong';
}

// Grades whether a fortune belongs in the Approved tray - it does unless it's
// actually phishy, in which case letting it through is a missed catch (same -₹800
// penalty as a wrong inspection). Levels without ground-truth data (isPhishy
// undefined) always grade 'correct', matching the old flat +₹1000 behaviour.
export function gradeApprovedSort(fortune) {
  return fortune.isPhishy ? 'wrong' : 'correct';
}

// "Payment for sorting" (see PaymentScreen) - a reward purely for which tray a
// fortune was dropped in, independent of anything marked on it afterwards. This is
// a separate scoring pass from gradeFortuneMarking/gradeApprovedSort above: those
// feed the "Payment as per inspection" screen, this feeds the sorting-total screen
// shown right after the results reveal. A phishy fortune let through to Approved is
// a bigger miss (-₹800) than a legitimate one turned away into Faulty (-₹500),
// matching the reference "Payment for sorting" table. Levels without ground-truth
// data (isPhishy undefined) always grade 'correct'.
// spoilt: a fortune whose 10-second timer ran out before it was sorted - the same
// −₹800 the Timer Ends training screen teaches ("Spoilt − ₹800 per unsorted cookie"),
// so waiting a fortune out is never safer than making a call.
export const SORT_REWARD_AMOUNT = { correct: 1000, faultyAsValid: -800, validAsFaulty: -500, spoilt: -800 };

export function gradeSort(fortune, trayType) {
  if (fortune.isPhishy === undefined) return 'correct';
  if (trayType === 'approved') return fortune.isPhishy ? 'faultyAsValid' : 'correct';
  return fortune.isPhishy === false ? 'validAsFaulty' : 'correct';
}
