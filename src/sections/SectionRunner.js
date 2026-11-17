import React, { useRef, useState } from 'react';
import { useScreenCovered, ScreenCoveredContext, PopupContext } from '../utils/screenCover';
import { useScreen, track } from '../analytics';
import { useStageCursor } from '../utils/cursor';

// Generic runner for a section's ordered step list (see src/config/steps/*.js for the
// actual configs). Each step is:
//   { key, skip?: (ctx) => bool, cursor?: 'glove' | 'highlighter' | 'torch' | 'pen', render: (ctx, nav) => JSX }
// `cursor` switches the mouse cursor while that step is on screen (src/utils/cursor.js);
// without one, the normal arrow is used.
// `ctx` is whatever the section passes in as `context` - its own local state/setters
// plus anything from its own props (onComplete, ...). `nav` exposes
// next/back/goto so a step's render function moves through the list by name instead
// of a hardcoded index - reordering, inserting, or deleting entries in the steps
// array never requires touching any other step's render function.
//
// `revealsNext: true` (the "Now entering" room cards) also loads the step after it
// underneath, so the card can open up into it; that step then simply stays on screen
// (same instance - nothing restarts) once the card hands over.
//
// `popupOverNext: true` does the same, but the step itself is shown as a pop-up (just
// its card) over that next screen, which waits underneath - its timers don't start -
// until the pop-up is dismissed.
//
// Analytics: each step is its own screen (time on it is measured automatically), and
// Back / jumps are recorded.
export default function SectionRunner({ steps, context }) {
  const isSkipped = (i) => !!(steps[i].skip && steps[i].skip(context));

  const [index, setIndex] = useState(() => {
    let i = 0;
    while (i < steps.length && isSkipped(i)) i++;
    return i;
  });

  const current = steps[index];
  const covered = useScreenCovered();
  useScreen(current ? current.key : null);
  useStageCursor(current ? current.cursor : null);

  const nextIndex = (i) => {
    let n = i + 1;
    while (n < steps.length && isSkipped(n)) n++;
    return n < steps.length ? n : i;
  };

  // One move per click: a second next / back / jump within a moment of the last one is
  // the tail of a double-click, landing on the new screen's button in the same spot
  const lastMove = useRef(0);
  const mayMove = () => {
    const now = performance.now();
    if (now - lastMove.current < 350) return false;
    lastMove.current = now;
    return true;
  };

  const nav = {
    next: () => { if (mayMove()) setIndex(nextIndex); },
    // Back also passes over `passThrough` steps (the factory-walk transitions) -
    // stepping back onto one would just replay the walk and bounce forward again.
    back: () => {
      let n = index - 1;
      while (n >= 0 && (isSkipped(n) || steps[n].passThrough)) n--;
      if (n < 0 || !mayMove()) return;
      track('nav_back', { from: steps[index].key, to: steps[n].key });
      setIndex(n);
    },
    // Jumps straight to a step by key, e.g. for a "skip ahead" shortcut or an
    // onReplay that restarts the section from its first screen. The target step
    // itself is rendered as-is (its own skip, if any, is never expected to be true
    // for a step something explicitly jumps to by name).
    goto: (key, reason) => {
      const target = steps.findIndex(s => s.key === key);
      if (target === -1 || !mayMove()) return;
      track('nav_jump', {
        from: current ? current.key : null,
        to: key,
        reason: reason || (target < index ? 'replay' : 'skip_ahead'),
      });
      setIndex(target);
    },
  };

  if (!current) return null;
  const under = (current.revealsNext || current.popupOverNext) ? nextIndex(index) : index;
  // the same wrapper either way, so the step underneath carries straight on (same
  // instance) once it's the current step - it just stops being "covered"
  const show = (i, isCovered, isPopup) => (
    <React.Fragment key={steps[i].key}>
      <ScreenCoveredContext.Provider value={isCovered}>
        <PopupContext.Provider value={isPopup}>{steps[i].render(context, nav)}</PopupContext.Provider>
      </ScreenCoveredContext.Provider>
    </React.Fragment>
  );
  return (
    <>
      {under !== index && show(under, true, false)}
      {show(index, covered, !!current.popupOverNext)}
    </>
  );
}
