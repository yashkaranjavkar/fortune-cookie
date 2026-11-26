import React, { useState, useEffect, useRef } from 'react';
import SortTray from './SortTray';
import DeliveryTransition, { DELIVERY_MS } from './DeliveryTransition';
import usePointerDrag from '../utils/usePointerDrag';
import usePageVisible from '../utils/usePageVisible';
import FortuneFocus from './FortuneFocus';
import BalloonCluster from './BalloonCluster';
import RulesOverlay from './RulesOverlay';
import InvalidURLExplainer from './InvalidURLExplainer';
import { pickLevel2Fortune } from '../utils/level2Fortunes';
import { useFortunePlan } from '../utils/fortunePlan';
import { HINT_TIMER } from '../config/fortuneBlueprint';
import { playSound } from '../sounds';
import { useMascotTrigger } from '../config/mascotTriggers';
import useSortingTracker from '../analytics/useSortingTracker';
import './DomeFocus.css';
import './SampleFortune.css';
import './Level2GameInstructions.css';

import domeClosed from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/dome-covered.svg';
import domeLifted from '../assets/dome-lifted-cookie.svg';
import domeSpent from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/dome-spent.svg';
import brokenCookie from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/cookie-broken.svg';

// The rules taught in this level's own instructions, revisitable mid-game.
const RULE_SLIDES = [
  {
    title: 'Identifying Faulty Fortune',
    content: (
      <>
        <p className="l1-rules-text">A fortune is valid only if <strong>the link is real</strong> and <strong>the fortune is about that website</strong>.</p>

        <div className="l1-rules-box valid">
          <span className="l1-rules-box-label valid">Valid</span>
          <div className="l1-rules-fortune-box">
            The brand new trailer of your favorite movie is soon going to stream on https://www.youtube.com/
          </div>
        </div>

        <div className="l1-rules-box faulty">
          <span className="l1-rules-box-label faulty">Faulty</span>
          <div className="l1-rules-fortune-box">
            Your favorite artist has uploaded their new album on <span className="l1-rules-highlight">http://www.youtube.corn/</span>
          </div>
        </div>

        <div className="l1-rules-box faulty">
          <span className="l1-rules-box-label faulty">Faulty</span>
          <div className="l1-rules-fortune-box">
            You will make your payments safer with the help of <span className="l1-rules-highlight">https://www.youtube.com/</span>
          </div>
        </div>
      </>
    )
  },
  {
    title: 'Spotting a fake link',
    content: <InvalidURLExplainer stage={2} />
  }
];

export default function Level2Game({ onComplete }) {
  // The part's fortune plan deals this round's fortunes (src/utils/fortunePlan.js), one
  // per dome in the order they're opened; outside a part, a random Level 2 fortune
  const plan = useFortunePlan();
  const nextFortune = (prev) => {
    const opened = prev.filter(x => x.fortune);
    return (plan && plan.level[opened.length]) || pickLevel2Fortune(opened.map(x => x.fortune.text));
  };
  const TOTAL = 5;

  const [domes, setDomes] = useState(
    Array.from({ length: TOTAL }, () => ({ status: 'closed' }))
  );
  const [activeDome, setActiveDome] = useState(null);
  // Fortune strips are carried with the pointer (closed-fist cursor) - see usePointerDrag
  const drag = usePointerDrag({
    onStart: () => playSound('slip-pickup'),
    onDrop: (tray) => handleDrop(tray),
    onMiss: () => handleDragEnd(),
  });
  const dragging = drag.dragging;
  const [timer, setTimer] = useState(10);
  const [sortedCount, setSortedCount] = useState(0);
  const [faultyItems, setFaultyItems] = useState([]);
  const [approvedItems, setApprovedItems] = useState([]);
  const [phase, setPhase] = useState('sorting'); // sorting, then transition (the delivery truck)

  const [poppedBalloons, setPoppedBalloons] = useState({ orange: false, pink: false, green: false });
  const [rulesOpen, setRulesOpen] = useState(false);
  const [ruleSlide, setRuleSlide] = useState(0);

  const hoverTimeout = useRef(null);
  const intervalRef = useRef(null);
  const fireMascot = useMascotTrigger();
  const stats = useSortingTracker('level2');

  // Analytics: a dome just opened
  useEffect(() => {
    if (activeDome !== null && domes[activeDome].status === 'open') stats.revealed(activeDome, domes[activeDome].fortune);
  }, [activeDome]); // eslint-disable-line

  // Countdown timer - paused (not reset) while the rules overlay is open, and while the
  // game's tab isn't on screen (usePageVisible)
  const pageVisible = usePageVisible();
  useEffect(() => {
    if (activeDome !== null && domes[activeDome].status === 'open' && !rulesOpen && pageVisible) {
      intervalRef.current = setInterval(() => {
        setTimer((prev) => {
          if (prev - 1 <= 3 && prev - 1 > 0) playSound('timer-tick');
          return Math.max(0, prev - 1);
        });
      }, 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [activeDome, rulesOpen, pageVisible]);
  // Time's up: handled here rather than inside the state update above, which must not
  // set other components' state (the mascot) - React warned about it
  useEffect(() => {
    if (timer === 0 && activeDome !== null && domes[activeDome].status === 'open') {
      clearInterval(intervalRef.current);
      handleWaste(activeDome);
    }
  }, [timer]); // eslint-disable-line

  const openDome = (index) => {
    const fortune = nextFortune(domes);
    setDomes(prev => prev.map((d, i) => i === index ? { ...d, status: 'open', fortune } : d));
    // a practice round with hints (src/utils/practice.js) gives a hinted fortune longer
    setTimer(fortune && fortune.hint ? HINT_TIMER : 10);
    setActiveDome(index);
    playSound('dome-lift');
    fireMascot('domeRevealed');
  };

  // Keyboard: Enter or Space lifts the next dome; with a fortune open, the left arrow
  // puts it in the Faulty tray and the right arrow in the Approved tray
  useEffect(() => {
    const onKey = (e) => {
      if (rulesOpen || phase !== 'sorting' || e.repeat) return;
      if (activeDome !== null) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); drag.cancel(); handleDrop('faulty'); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); drag.cancel(); handleDrop('approved'); }
      } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button, a, input'))) {
        const next = domes.findIndex(d => d.status === 'closed');
        if (next !== -1 && !hoverTimeout.current) { e.preventDefault(); openDome(next); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // re-bound every render, so it always sees the current round

  const handleMouseEnter = (index) => {
    // Only one dome may be mid-hover or open at a time - guard both against another
    // dome already being open (activeDome) and against a different dome's own 300ms
    // hover timer still pending (hoverTimeout.current).
    if (domes[index].status === 'closed' && activeDome === null && !hoverTimeout.current) {
      hoverTimeout.current = setTimeout(() => {
        hoverTimeout.current = null;
        openDome(index);
      }, 300);
    }
  };

  // A tap (or click) lifts a dome straight away - touch screens have no hover, and
  // a mouse player who clicks shouldn't have to wait for the hover delay
  const tapDome = (index) => {
    if (domes[index].status !== 'closed' || activeDome !== null) return;
    clearTimeout(hoverTimeout.current);
    hoverTimeout.current = null;
    openDome(index);
  };

  const handlePopBalloon = (key) => {
    stats.help(key, usesLeft - 1);
    setPoppedBalloons(prev => ({ ...prev, [key]: true }));
    setRuleSlide(0);
    setRulesOpen(true);
    playSound('balloon-pop');
    playSound('popup-open');
  };

  const handleMouseLeave = () => {
    clearTimeout(hoverTimeout.current);
    hoverTimeout.current = null;
  };

  const handleDrop = (trayType) => {
    const index = activeDome;
    if (index === null) return;
    clearInterval(intervalRef.current);
    stats.sorted(index, domes[index].fortune, trayType, timer);

    if (trayType === 'faulty') {
      setFaultyItems(prev => [...prev, domes[index].fortune]);
    } else {
      // Kept as the full fortune object (not just text) so a genuinely phishy
      // fortune that slipped through into Approved can still be graded wrong later.
      setApprovedItems(prev => [...prev, { ...domes[index].fortune }]);
    }

    setDomes(prev => prev.map((d, i) => i === index ? { ...d, status: trayType } : d));
    setActiveDome(null);
    playSound('drop-approved');
    fireMascot('fortuneSorted');

    const newCount = sortedCount + 1;
    setSortedCount(newCount);

    if (newCount === TOTAL) {
      setTimeout(() => {
        setDomes(prev => prev.map(d => ({ ...d, status: 'complete' })));
      }, 600);
    }
  };

  const handleWaste = (index, reason = 'timer') => {
    clearInterval(intervalRef.current);
    stats.timedOut(index, domes[index].fortune, reason);
    drag.cancel();
    setDomes(prev => prev.map((d, i) => i === index ? { ...d, status: 'wasted' } : d));
    setActiveDome(null);
    playSound('time-up');
    playSound('cookie-break');
    fireMascot('fortuneWasted');

    const newCount = sortedCount + 1;
    setSortedCount(newCount);

    if (newCount === TOTAL) {
      setTimeout(() => {
        setDomes(prev => prev.map(d => ({ ...d, status: 'complete' })));
      }, 600);
    }
  };

  const handleDragEnd = () => {
    if (activeDome !== null && domes[activeDome].status === 'open') {
      handleWaste(activeDome, 'dropped_outside_tray');
    }
  };

  // The delivery truck drives off, then the level moves on to marking
  const handleSortingNext = () => {
    stats.roundComplete(faultyItems, approvedItems);
    setPhase('transition');
    setTimeout(() => onComplete(faultyItems, approvedItems), DELIVERY_MS); // the truck drives off, then on to marking
  };

  const isComplete = sortedCount === TOTAL;
  const counterText = `${sortedCount}/${TOTAL}`;
  const usesLeft = Object.values(poppedBalloons).filter(Boolean).length < 3
    ? 3 - Object.values(poppedBalloons).filter(Boolean).length
    : 0;

  return (
    <div className="level1-game-screen">
      {activeDome !== null && <div className="dome-focus-backdrop" />}

      {!isComplete && (
        <BalloonCluster popped={poppedBalloons} onPop={handlePopBalloon} usesLeft={usesLeft} />
      )}

      {rulesOpen && (
        <RulesOverlay
          slides={RULE_SLIDES}
          slide={ruleSlide}
          onBack={() => setRuleSlide(s => Math.max(0, s - 1))}
          onNext={() => setRuleSlide(s => Math.min(RULE_SLIDES.length - 1, s + 1))}
          onClose={() => { setRulesOpen(false); playSound('popup-close'); }}
        />
      )}

      {/* ---------- PHASE 1: SORTING ---------- */}
      {phase === 'sorting' && (
        <>
          <div className="level1-game-layout">
            {/* Faulty Tray */}
            <SortTray type="faulty" items={faultyItems} dragging={dragging}
              over={drag.over === 'faulty'} />

            {/* 5 Domes Tray */}
            <div className="domes-tray domes-tray-5" data-drop-center>
              {domes.map((dome, index) => (
                <div
                  key={index}
                  className={`dome-slot ${dome.status}`}
                  onMouseEnter={() => handleMouseEnter(index)}
                  onClick={() => tapDome(index)}
                  onMouseLeave={handleMouseLeave}
                >
                  {dome.status === 'closed' && <img src={domeClosed} alt="Dome" className="dome-img" />}

                  {dome.status === 'open' && (
                    <>
                      <img src={domeLifted} alt="Dome Lifted" className="dome-img" draggable={false} {...drag.proxyProps('.fortune-focus-slip')} />
                      {/* the fortune itself is shown big in the middle of the screen */}
                      <FortuneFocus text={dome.fortune.text} hint={dome.fortune.hint} timer={timer} dragging={dragging} handleProps={drag.handleProps} />
                      {drag.ghost(<div className="fortune-drag fortune-slip fortune-focus-slip">{dome.fortune.text}</div>, 'compact')}
                    </>
                  )}

                  {(dome.status === 'faulty' || dome.status === 'approved') && (
                    <img src={domeSpent} alt="Emptied" className="dome-img emptied" />
                  )}

                  {dome.status === 'wasted' && (
                    <>
                      <div className="wasted-text">You wasted time</div>
                      <img src={brokenCookie} alt="Wasted" className="dome-img" />
                    </>
                  )}

                  {dome.status === 'complete' && <div className="completed-mark">✓</div>}
                </div>
              ))}
            </div>

            {/* Approved Tray */}
            <SortTray type="approved" items={approvedItems} dragging={dragging}
              over={drag.over === 'approved'} />
          </div>

          <div className="level1-footer">
            {!isComplete && <div className="counter-pill">{counterText}</div>}
            {isComplete && <button className="next-btn" onClick={handleSortingNext}>Next</button>}
          </div>
        </>
      )}

      {/* ---------- PHASE 2: TRANSITION (Truck drives away, faulty tray centers) ---------- */}
      {phase === 'transition' && (
        <DeliveryTransition faultyItems={faultyItems} approvedItems={approvedItems} domes={5} boardClass="domes-tray-5" />
      )}


    </div>
  );
}