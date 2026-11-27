// What counts as the right mark at the Marking Bench: the sentence for a real link in an
// unrelated sentence, the fake part of the link for a fake link.
import { FORTUNE_POOL } from '../data/fortunePool';
import { gradeFortuneMarking, diffFortuneMarking, markTargetOf, sentenceRanges, invalidRangeOf } from './fortuneGrading';
import { FORTUNE_TYPES } from '../config/fortuneBlueprint';

// A pool fortune as the Marking Bench hands it on (MarkingScreen's data), with a mark
function marked(type, mark) {
  const f = FORTUNE_POOL.find(x => x.type === type);
  const base = { ...f, fullText: f.text, isPhishy: FORTUNE_TYPES[type].faulty };
  if (mark === 'sentence') return { ...base, markedText: f.text, markedStart: 0, markedKind: 'sentence' };
  if (mark === 'url') return { ...base, markedText: f.url, markedStart: f.text.indexOf(f.url), markedKind: 'link' };
  return { ...base, markedText: null, markedStart: null, markedKind: null };
}
const grade = (d) => gradeFortuneMarking(d.fullText, d, d.markedText);

test('the giveaway of each faulty type', () => {
  expect(markTargetOf({ urlType: 'legitimate', textType: 'unrelated' })).toBe('sentence');
  expect(markTargetOf({ urlType: 'suspicious', textType: 'related' })).toBe('link');
  expect(markTargetOf({ urlType: 'suspicious', textType: 'unrelated' })).toBe('link');
  expect(markTargetOf({})).toBe('link'); // Level 1's pool has no labels
});

test('legitimate, unrelated: mark the sentence, not the (real) link', () => {
  expect(grade(marked('legit_unrelated', 'sentence'))).toBe('correct');
  expect(grade(marked('legit_unrelated', 'url'))).toBe('wrong');
  expect(grade(marked('legit_unrelated', null))).toBe('wrong');
});

test('suspicious, related: mark the link, not the sentence', () => {
  expect(grade(marked('sus_related', 'url'))).toBe('correct');
  expect(grade(marked('sus_related', 'sentence'))).toBe('wrong');
});

test('suspicious, unrelated: the link is the catch; the sentence alone is half of it', () => {
  expect(grade(marked('sus_unrelated', 'url'))).toBe('correct');
  expect(grade(marked('sus_unrelated', 'sentence'))).toBe('partial');
});

test('a valid fortune: marking the sentence is a false alarm', () => {
  expect(grade(marked('legit_related', 'sentence'))).toBe('wrong');
  expect(grade(marked('legit_related', null))).toBe('cleared');
});

test('the sentence is everything but the link', () => {
  const f = marked('legit_unrelated', 'sentence');
  const text = sentenceRanges(f.fullText, f).map(r => f.fullText.slice(r.start, r.end)).join('');
  expect(text).toBe(f.fullText.replace(f.url, ''));
});

test('the inspection reveal shows a sentence mark around the link', () => {
  // the sentence marked: the words around the link read correct, the link plain
  const r = marked('legit_unrelated', 'sentence');
  const right = diffFortuneMarking(r.fullText, r, r.markedText);
  expect(right.filter(x => x.kind === 'correct').map(x => x.text).join('')).toBe(r.fullText.replace(r.url, ''));
  expect(right.find(x => x.text === r.url).kind).toBe('plain');
  expect(right.some(x => x.kind === 'wrong' || x.kind === 'missed')).toBe(false);

  // the real link marked instead: the link reads wrong, the sentence missed
  const d = marked('legit_unrelated', 'url');
  const wrong = diffFortuneMarking(d.fullText, d, d.markedText);
  expect(wrong.find(s => s.kind === 'wrong').text).toBe(d.url);
  expect(wrong.filter(s => s.kind === 'missed').length).toBeGreaterThan(0);

  // a fake link's sentence marked: the sentence reads wrong, the fake part missed
  const s = marked('sus_related', 'sentence');
  const segs = diffFortuneMarking(s.fullText, s, s.markedText);
  const fake = invalidRangeOf(s.fullText, s);
  expect(segs.find(x => x.kind === 'missed').text).toBe(s.fullText.slice(fake.start, fake.end));
});
