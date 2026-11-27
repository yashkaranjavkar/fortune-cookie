import React, { useState, useEffect, useRef } from 'react';
import TimerDial from './TimerDial';
import { playSound } from '../sounds';
import { urlParts, findLink } from '../utils/urlParts';
import usePageVisible from '../utils/usePageVisible';
import { useMascotTrigger } from '../config/mascotTriggers';
import { track, startTimer } from '../analytics';
import { useScreenCovered } from '../utils/screenCover';
import './MarkingScreen.css';

// Hand-drawn highlighter icon, matching the line-icon style used elsewhere in the app
const HighlighterIcon = () => (
  <svg className="marking-instruction-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M13.5 3.5 L20.5 10.5 L11 20 L4 20 L4 13 Z" />
    <path d="M11 20 L4 13" />
    <path d="M9 6 L18 15" />
  </svg>
);

// The player marks a fortune by tapping parts of its link (utils/urlParts.js) rather
// than dragging over any stretch of text - or by marking its sentence (the words around
// the link, as one piece), for a fortune whose link is real but whose sentence has
// nothing to do with that website. A link mark is one unbroken run of parts,
// range = { from, to } (part indexes), or null:
//   - tap an unmarked part next to the run: the run grows to take it in
//   - tap the first or last part of the run: it drops out (the last one clears it)
//   - tap anywhere else: the mark starts again from that part
export function pickPart(range, k) {
  if (!range) return { from: k, to: k };
  const { from, to } = range;
  if (k === from - 1) return { from: k, to };
  if (k === to + 1) return { from, to: k };
  if (k === from && k === to) return null;
  if (k === from) return { from: from + 1, to };
  if (k === to) return { from, to: to - 1 };
  return { from: k, to: k };
}

// The mark as the rest of the game keeps it: { text, start, kind } within the fortune's
// text. kind 'link' - a run of the link's parts; kind 'sentence' - the sentence itself
// (everything but the link: for a real link in a sentence that has nothing to do with
// that website, the sentence is what's wrong - see markTargetOf in fortuneGrading.js).
// A sentence mark is kept as the whole text, starting at 0.
function markOf(fortune, range, sentence) {
  if (sentence) return { text: fortune.text, start: 0, kind: 'sentence' };
  const link = range && findLink(fortune);
  if (!link) return null;
  const parts = urlParts(link.url);
  const first = parts[range.from];
  const last = parts[range.to];
  if (!first || !last) return null;
  return { text: link.url.slice(first.start, last.end), start: link.start + first.start, kind: 'link' };
}

// The words around the link: tapping them marks (or unmarks) the whole sentence. A span
// rather than a button, so a long sentence still wraps like the rest of the text.
function SentencePart({ text, on, onToggle }) {
  if (!text) return null;
  return (
    <span
      className={`mark-sentence${on ? ' marked' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={on}
      aria-label={on ? 'Unmark the sentence' : 'Mark the sentence'}
      onClick={onToggle}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
      data-sound="none"
    >
      {text}
    </span>
  );
}

// A fortune with its link split into tappable parts, and its sentence tappable as one
// piece. A fortune with no link in it is all sentence.
function MarkableFortune({ fortune, range, sentence, onPick, onSentence }) {
  const text = fortune.text;
  const link = findLink(fortune);
  if (!link) return <SentencePart text={text} on={sentence} onToggle={onSentence} />;
  const parts = urlParts(link.url);
  return (
    <>
      <SentencePart text={text.slice(0, link.start)} on={sentence} onToggle={onSentence} />
      <span className="mark-url">
        {parts.map((p, k) => {
          const on = !!range && k >= range.from && k <= range.to;
          return (
            <button
              key={k}
              type="button"
              className={`mark-part${on ? ' marked' : ''}${on && k === range.from ? ' run-start' : ''}${on && k === range.to ? ' run-end' : ''}`}
              aria-pressed={on}
              aria-label={`${on ? 'Unmark' : 'Mark'} "${p.text}"`}
              onClick={() => onPick(k)}
              data-sound="none"
            >
              {p.text}
            </button>
          );
        })}
      </span>
      <SentencePart text={text.slice(link.start + link.url.length)} on={sentence} onToggle={onSentence} />
    </>
  );
}

export default function MarkingScreen({ faultyItems, onNext }) {
  const itemCount = faultyItems.length;
  const [timer, setTimer] = useState(30);
  // which parts of each fortune's link are marked: { from, to } | null (see pickPart)
  const [ranges, setRanges] = useState(new Array(itemCount).fill(null));
  // whether each fortune's sentence is marked instead (a fortune has one mark: the
  // sentence, or a run of its link - marking one clears the other)
  const [sentences, setSentences] = useState(new Array(itemCount).fill(false));
  // the same marks as { text, start, kind } in the fortune's text, for grading and analytics
  const highlights = ranges.map((r, i) => markOf(faultyItems[i], r, sentences[i]));
  // "Nothing wrong with this one": for a fortune that shouldn't have gone into the
  // Faulty tray - it counts as dealt with, with nothing marked
  const [cleared, setCleared] = useState(new Array(itemCount).fill(false));
  const fireMascot = useMascotTrigger();
  const markTimer = useRef(startTimer());
  const timeLeftRef = useRef(30);
  timeLeftRef.current = timer;

  // The interval below is set up once on mount, so it closes over whatever
  // handleSubmit/highlights looked like at that moment - this ref always points at
  // the latest handleSubmit so the auto-submit-at-zero below never fires with stale
  // (empty) marking data.
  const handleSubmitRef = useRef(() => {});

  // The countdown starts once the screen is actually showing - not while it's still
  // behind the "Now entering" card that opens up into it - and pauses while the game's
  // tab isn't on screen
  const covered = useScreenCovered();
  const pageVisible = usePageVisible();
  const started = useRef(false);
  useEffect(() => {
    if (covered || !pageVisible) return undefined;
    if (!started.current) { started.current = true; markTimer.current = startTimer(); }
    const interval = setInterval(() => {
      setTimer(prev => {
        if (prev - 1 <= 5 && prev - 1 > 0) playSound('timer-tick');
        return Math.max(0, prev - 1);
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [covered, pageVisible]); // eslint-disable-line
  // Time's up: submitted from here, not from inside the state update above - setting the
  // mascot's state there is what React warned about ("Cannot update a component while
  // rendering a different component")
  const timedOut = useRef(false);
  useEffect(() => {
    if (timer !== 0 || timedOut.current) return;
    timedOut.current = true;
    playSound('time-up');
    playSound('toast');
    fireMascot('markingTimeUp');
    handleSubmitRef.current(true);
  }, [timer]); // eslint-disable-line

  // Tapping a part of a fortune's link marks or unmarks it (see pickPart)
  const handlePick = (index, k) => {
    // a link mark replaces a sentence mark: start the run afresh from this part
    const next = pickPart(sentences[index] ? null : ranges[index], k);
    const before = highlights[index];
    const after = markOf(faultyItems[index], next, false);
    if (after) {
      track('fortune_marked', {
        index,
        fortune: faultyItems[index].text,
        marked_text: after.text,
        marked_kind: 'link',
        replaced: before ? before.text : null,
        start: after.start,
        parts: [next.from, next.to],
        time_into_marking_ms: markTimer.current(),
      });
      playSound('select');
    } else {
      track('fortune_mark_removed', { index, fortune: faultyItems[index].text, removed_text: before ? before.text : null });
      playSound('highlight-remove');
    }
    setRanges(prev => prev.map((r, i) => (i === index ? next : r)));
    setSentences(prev => prev.map((s, i) => (i === index ? false : s)));
    if (next) setCleared(prev => prev.map((c, i) => (i === index ? false : c)));
  };

  // Marking the sentence: for a fortune whose link is real but whose sentence has
  // nothing to do with that website. Replaces any link mark; tapping again clears it.
  const toggleSentence = (index) => {
    const on = !sentences[index];
    const before = highlights[index];
    if (on) {
      track('fortune_marked', {
        index,
        fortune: faultyItems[index].text,
        marked_text: faultyItems[index].text,
        marked_kind: 'sentence',
        replaced: before ? before.text : null,
        start: 0,
        time_into_marking_ms: markTimer.current(),
      });
      playSound('select');
    } else {
      track('fortune_mark_removed', { index, fortune: faultyItems[index].text, removed_text: before ? before.text : null, marked_kind: 'sentence' });
      playSound('highlight-remove');
    }
    setSentences(prev => prev.map((s, i) => (i === index ? on : s)));
    if (on) {
      setRanges(prev => prev.map((r, i) => (i === index ? null : r)));
      setCleared(prev => prev.map((c, i) => (i === index ? false : c)));
    }
  };

  const toggleCleared = (index) => {
    const on = !cleared[index];
    track('fortune_marked_nothing_wrong', { index, fortune: faultyItems[index].text, on, time_into_marking_ms: markTimer.current() });
    setCleared(prev => prev.map((c, i) => (i === index ? on : c)));
    if (on) {
      setRanges(prev => prev.map((r, i) => (i === index ? null : r)));
      setSentences(prev => prev.map((s, i) => (i === index ? false : s)));
    }
    playSound('select');
  };

  // Next stays locked until every fortune has a mark (or is called fine). If the timer
  // runs out first, whatever is marked (or not) is sent through as-is for inspection.
  const markedCount = highlights.filter((h, i) => h || cleared[i]).length;
  const allMarked = markedCount === itemCount;
  const handleSubmit = (autoSubmitted = false) => {
    const data = faultyItems.map((fortune, i) => ({
      fullText: fortune.text,
      markedText: highlights[i] ? highlights[i].text : null,
      markedStart: highlights[i] ? highlights[i].start : null,
      // 'link' | 'sentence' | null - grading needs to know which was marked
      markedKind: highlights[i] ? highlights[i].kind : null,
      calledFine: Boolean(cleared[i]),
      isPhishy: fortune.isPhishy,
      invalidPart: fortune.invalidPart,
      // the real website and the link as dealt: grading works out which part of a fake
      // link is the fake one from these (fortuneGrading.js invalidRangeOf)
      domain: fortune.domain || null,
      url: fortune.url || null,
      // why it's faulty, for the inspection's explanation
      urlType: fortune.urlType || null,
      textType: fortune.textType || null
    }));
    track('marking_submitted', {
      items: data.map(d => ({ fortune: d.fullText, marked_text: d.markedText || null, marked_kind: d.markedKind, called_fine: d.calledFine, is_phishy: typeof d.isPhishy === 'boolean' ? d.isPhishy : null, invalid_part: d.invalidPart || null })),
      marked_count: data.filter(d => d.markedText).length,
      item_count: data.length,
      auto_submitted: autoSubmitted === true,
      time_left_s: timeLeftRef.current,
      decision_ms: markTimer.current(),
    });
    onNext(data);
  };
  handleSubmitRef.current = handleSubmit;

  return (
    <div className="marking-screen">
      <div className="marking-header">
        <div className="tray-label faulty-label">Faulty Tray</div>
        <TimerDial value={timer} urgent={timer <= 5 && timer > 0} />
      </div>

      <div className="marking-instruction">
        <HighlighterIcon />
        Mark what&rsquo;s wrong: tap the faulty part of the link, or mark the sentence if it doesn&rsquo;t fit the website &mdash; or say there&rsquo;s nothing wrong
      </div>

      <div className="marking-list">
        {Array.from({ length: itemCount }).map((_, index) => (
          <div key={index} className="marking-row">
            <div className="fortune-paper">
              <MarkableFortune
                fortune={faultyItems[index]}
                range={ranges[index]}
                sentence={sentences[index]}
                onPick={(k) => handlePick(index, k)}
                onSentence={() => toggleSentence(index)}
              />
              {highlights[index] && (
                <span className="mark-hint">
                  {sentences[index] ? 'Tap the sentence again to unmark it' : 'Tap the marked parts again to unmark them'}
                </span>
              )}
            </div>
            <div className="marking-actions">
              <button
                type="button"
                className={`marking-none${sentences[index] ? ' on' : ''}`}
                aria-pressed={sentences[index]}
                onClick={() => toggleSentence(index)}
                data-sound="none"
              >
                {sentences[index] ? '✓ Sentence marked' : 'Mark the sentence'}
              </button>
              <button
                type="button"
                className={`marking-none${cleared[index] ? ' on' : ''}`}
                aria-pressed={cleared[index]}
                onClick={() => toggleCleared(index)}
                data-sound="none"
              >
                {cleared[index] ? '✓ Nothing wrong with this one' : 'Nothing wrong with this one'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Stays in view at the bottom while the list scrolls, but takes up its own space
          below the list - so no fortune can end up hidden behind the button */}
      <div className="marking-footer">
        {!allMarked && (
          <p className="marking-progress" aria-live="polite">
            Mark every fortune to continue &middot; {markedCount} of {itemCount} done
          </p>
        )}
        <button className={`next-btn${allMarked ? ' enabled' : ''}`} onClick={handleSubmit} disabled={!allMarked}>
          Next
        </button>
      </div>

    </div>
  );
}