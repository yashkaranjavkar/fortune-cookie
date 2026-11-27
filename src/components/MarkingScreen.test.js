// The Marking Bench: a player can mark a fortune's sentence (for a real link in an
// unrelated sentence) as well as parts of its link, and grading gets which one it was.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MarkingScreen from './MarkingScreen';
import { FORTUNE_POOL } from '../data/fortunePool';
import { gradeFortuneMarking } from '../utils/fortuneGrading';

jest.mock('../sounds', () => ({ playSound: jest.fn() }));
jest.mock('../analytics', () => ({ track: jest.fn(), startTimer: () => () => 0 }));
jest.mock('../config/mascotTriggers', () => ({ useMascotTrigger: () => () => {} }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const dealt = (type) => ({ ...FORTUNE_POOL.find(f => f.type === type), isPhishy: type !== 'legit_related' && type !== 'sus_warned' });

let container;
let root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderBench(items) {
  const onNext = jest.fn();
  act(() => root.render(<MarkingScreen faultyItems={items} onNext={onNext} />));
  return onNext;
}
const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const button = (label) => [...container.querySelectorAll('button')].find(b => b.textContent.includes(label));

test('the sentence can be marked, by tapping it or with the button, and grades correct', () => {
  const fortune = dealt('legit_unrelated');
  const onNext = renderBench([fortune]);

  // tapping the words around the link marks both sides of it
  const sentence = container.querySelectorAll('.mark-sentence');
  expect(sentence.length).toBeGreaterThan(0);
  click(sentence[0]);
  container.querySelectorAll('.mark-sentence').forEach(s => expect(s.classList.contains('marked')).toBe(true));
  expect(button('Sentence marked').getAttribute('aria-pressed')).toBe('true');

  click(button('Next'));
  const [data] = onNext.mock.calls[0][0];
  expect(data.markedKind).toBe('sentence');
  expect(gradeFortuneMarking(data.fullText, data, data.markedText)).toBe('correct');
});

test('marking the link instead clears the sentence (one mark per fortune)', () => {
  const onNext = renderBench([dealt('sus_related')]);
  click(button('Mark the sentence'));
  expect(container.querySelector('.mark-sentence.marked')).not.toBeNull();

  container.querySelectorAll('.mark-part').forEach(p => click(p)); // each tap grows the run
  expect(container.querySelector('.mark-sentence.marked')).toBeNull();
  expect(container.querySelectorAll('.mark-part.marked').length).toBe(container.querySelectorAll('.mark-part').length);

  click(button('Next'));
  const [data] = onNext.mock.calls[0][0];
  expect(data.markedKind).toBe('link');
  expect(gradeFortuneMarking(data.fullText, data, data.markedText)).toBe('correct');
});

test('"Nothing wrong" clears a sentence mark', () => {
  renderBench([dealt('legit_unrelated')]);
  click(button('Mark the sentence'));
  click(button('Nothing wrong'));
  expect(container.querySelector('.mark-sentence.marked')).toBeNull();
  expect(button('Mark the sentence').getAttribute('aria-pressed')).toBe('false');
});
