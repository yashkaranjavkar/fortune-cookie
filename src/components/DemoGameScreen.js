import React, { useState, useEffect, useRef } from 'react';
import SortTray from './SortTray';
import usePointerDrag from '../utils/usePointerDrag';
import usePageVisible from '../utils/usePageVisible';
import { playSound } from '../sounds';
import { track } from '../analytics';
import { useMascotTrigger } from '../config/mascotTriggers';
import './DemoGameScreen.css';

import domeClosed from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/dome-covered.svg';
import domeLifted from '../assets/dome-lifted-cookie.svg';
import domeSpent from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/dome-spent.svg';
import brokenCookie from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/cookie-broken.svg';

const DEMO_SECONDS = 10;
const MAX_ATTEMPTS = 3;

// Practice fortunes - a mix of good and faulty links. One is picked at random each round.
// tray: where it belongs; why: the one-line reason shown once it's sorted, so a practice
// sort is never just "Sorted!" whichever tray it went into.
const DEMO_FORTUNE_DATA = [
  { text: "You are soon going to recieve your Mac mini delivery on https://aribba.corn.tcs-support", tray: 'faulty', why: 'A fake address - ".corn" where ".com" should be.' },
  { text: "Your favourite artist has uploaded a new album on https://www.youtube.com/ 🎵", tray: 'approved', why: 'The real YouTube - and albums are exactly what YouTube is for.' },
  { text: "A pleasant surprise awaits you when you track your parcel on https://www.amazon.com/orders", tray: 'approved', why: 'The real Amazon - and that is where you track parcels.' },
  { text: "Great news! Claim your free voucher at http://amazon.com.gift-rewards.co before it expires", tray: 'faulty', why: 'The site is really gift-rewards.co - "amazon.com" is just put in front of it.' },
  { text: "Consistency in practising algorithms on https://www.geeksforgeeks.org will lead to your dream job", tray: 'approved', why: 'The real GeeksforGeeks - and practising algorithms is what it is for.' },
  { text: "Your next holiday is one click away on https://www.makemytrip.com/holidays", tray: 'approved', why: 'The real MakeMyTrip - and it books holidays.' },
  { text: "Your salary slip is ready to view at https://hr-portal.tcs.payslip-login.net", tray: 'faulty', why: 'The site is really payslip-login.net - not TCS.' },
  { text: "Stay ahead of the news with today's headlines on https://www.bbc.com/news", tray: 'approved', why: 'The real BBC - and news is what it publishes.' },
];
const DEMO_FORTUNES = DEMO_FORTUNE_DATA.map(f => f.text);
const demoTruth = (text) => DEMO_FORTUNE_DATA.find(f => f.text === text);

function pickFortune(previous) {
  let next;
  do {
    next = DEMO_FORTUNES[Math.floor(Math.random() * DEMO_FORTUNES.length)];
  } while (next === previous && DEMO_FORTUNES.length > 1);
  return next;
}

export default function DemoGameScreen({ onComplete }) {
  // idle -> revealed (cookie open, strip + timer) -> placed (strip dropped in a tray)
  //                                               -> wasted (timer ran out)
  const [phase, setPhase] = useState('idle');
  const [timer, setTimer] = useState(DEMO_SECONDS);
  const [fortuneText, setFortuneText] = useState('');
  const [placedIn, setPlacedIn] = useState(null); // 'approved' | 'faulty'
  const [attempts, setAttempts] = useState(1);
  // The strip (or the lifted dome, which picks up the same strip) is carried with the
  // pointer (closed-fist cursor) - see usePointerDrag. Letting go anywhere on a tray's
  // side of the screen puts it in that tray; letting go over the dome does nothing.
  const drag = usePointerDrag({
    onStart: () => playSound('slip-pickup'),
    onDrop: (tray) => handleDrop(tray),
  });
  const dragging = drag.dragging;
  const hoverTimeout = useRef(null);
  const intervalRef = useRef(null);
  const revealedAt = useRef(null);
  const fireMascot = useMascotTrigger();

  // Hovering the dome (short delay) lifts it: the cookie opens and a fortune strip appears
  const handleMouseEnter = () => {
    if (phase === 'idle') {
      hoverTimeout.current = setTimeout(() => {
        setFortuneText(prev => pickFortune(prev));
        setTimer(DEMO_SECONDS);
        setPhase('revealed');
        revealedAt.current = performance.now();
        playSound('dome-lift');
        fireMascot('domeRevealed');
      }, 300);
    }
  };

  const handleMouseLeave = () => {
    if (phase === 'idle') clearTimeout(hoverTimeout.current);
  };

  // A tap (or click) lifts the dome straight away - touch screens have no hover
  const handleTap = () => {
    if (phase !== 'idle') return;
    clearTimeout(hoverTimeout.current);
    setFortuneText(prev => pickFortune(prev));
    setTimer(DEMO_SECONDS);
    setPhase('revealed');
    revealedAt.current = performance.now();
    playSound('dome-lift');
    fireMascot('domeRevealed');
  };

  // Countdown while the strip is waiting to be sorted - paused while the game's tab
  // isn't on screen
  const pageVisible = usePageVisible();
  useEffect(() => {
    if (phase !== 'revealed' || !pageVisible) return undefined;
    intervalRef.current = setInterval(() => {
      setTimer(prev => {
        if (prev - 1 <= 3 && prev - 1 > 0) playSound('timer-tick');
        return Math.max(0, prev - 1);
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [phase, pageVisible]);
  // Time's up - handled here, not inside the state update above (which must not set the
  // mascot's state)
  useEffect(() => {
    if (timer !== 0 || phase !== 'revealed') return;
    clearInterval(intervalRef.current);
    drag.cancel(); // the strip is gone, so let go of it
    setPhase('wasted');
    playSound('time-up');
    playSound('cookie-break');
    fireMascot('fortuneWasted');
  }, [timer]); // eslint-disable-line

  useEffect(() => () => clearTimeout(hoverTimeout.current), []);

  // Keyboard: Enter or Space lifts the dome; left arrow = Faulty tray, right = Approved
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return;
      if (phase === 'revealed') {
        if (e.key === 'ArrowLeft') { e.preventDefault(); drag.cancel(); handleDrop('faulty'); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); drag.cancel(); handleDrop('approved'); }
      } else if (phase === 'idle' && (e.key === 'Enter' || e.key === ' ') && !(e.target.closest && e.target.closest('button, a, input'))) {
        e.preventDefault();
        clearTimeout(hoverTimeout.current);
        setFortuneText(prev => pickFortune(prev));
        setTimer(DEMO_SECONDS);
        setPhase('revealed');
        revealedAt.current = performance.now();
        playSound('dome-lift');
        fireMascot('domeRevealed');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleDrop = (tray) => {
    if (phase !== 'revealed') return;
    clearInterval(intervalRef.current);
    track('demo_fortune_sorted', {
      tray,
      fortune: fortuneText,
      attempt: attempts,
      decision_ms: revealedAt.current ? Math.round(performance.now() - revealedAt.current) : null,
    });
    setPlacedIn(tray);
    setPhase('placed');
    playSound('drop-approved');
    fireMascot('fortuneSorted');
  };

  const resetDemo = () => {
    clearInterval(intervalRef.current);
    clearTimeout(hoverTimeout.current);
    setTimer(DEMO_SECONDS);
    setPlacedIn(null);
    drag.cancel();
    setAttempts(prev => prev + 1);
    setPhase('idle');
  };

  const showTrays = phase === 'revealed' || phase === 'placed';
  const strip = (
    <div className="demo-fortune-strip">{fortuneText}</div>
  );

  return (
    <div className="demo-fullscreen">
      <div className="demo-title">Demonstration</div>
      <div className="demo-attempts">Practice round {attempts} of {MAX_ATTEMPTS}</div>

      <div
        className="demo-stage"
        data-drop-center="box"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={handleTap}
      >
        {phase === 'idle' && (
          <>
            <img src={domeClosed} alt="Closed Dome" className="dome-img" />
            <div className="demo-hover-text">Hover over or tap the food dome (or press Enter)</div>
          </>
        )}

        {/* Dome lifted, cookie open, fortune strip waiting to be dragged */}
        {phase === 'revealed' && (
          <div className="demo-lifted-stage">
            <div className={`timer-overlay${timer <= 3 ? ' urgent' : ''}`}>
              {timer < 10 ? `0${timer}` : timer}
            </div>
            <img src={domeLifted} alt="Lifted Dome" className="dome-img" draggable={false} {...drag.proxyProps('.demo-fortune-strip.draggable')} />
            <div
              className={`demo-fortune-strip draggable${dragging ? ' dragging' : ''}`}
              {...drag.handleProps}
            >
              {fortuneText}
            </div>
            {drag.ghost(<div className="demo-fortune-strip">{fortuneText}</div>)}
          </div>
        )}

        {/* Strip has been sorted - the opened cookie stays on the plate */}
        {phase === 'placed' && (
          <div className="demo-lifted-stage">
            <img src={domeSpent} alt="Emptied dome" className="dome-img" />
          </div>
        )}

        {phase === 'wasted' && (
          <div className="demo-wasted-stage">
            <div className="wasted-text">You wasted time</div>
            <img src={brokenCookie} alt="Broken Cookie" className="dome-img" />
          </div>
        )}
      </div>

      {showTrays && (
        <div className="demo-drop-zones">
          {['faulty', 'approved'].map(type => (
            <SortTray
              key={type}
              type={type}
              dragging={dragging}
              over={drag.over === type}
            >
              {placedIn === type && strip}
            </SortTray>
          ))}
        </div>
      )}

      {/* Right or wrong tray, and why - the practice teaches the call, not just the drag */}
      {phase === 'placed' && demoTruth(fortuneText) && (
        <div className={`demo-verdict ${placedIn === demoTruth(fortuneText).tray ? 'ok' : 'bad'}`} role="status">
          <strong>
            {placedIn === demoTruth(fortuneText).tray
              ? 'Right tray!'
              : `This one belongs in the ${demoTruth(fortuneText).tray === 'faulty' ? 'Faulty' : 'Approved'} tray.`}
          </strong>
          {' '}{demoTruth(fortuneText).why}
        </div>
      )}

      {(phase === 'placed' || phase === 'wasted') && attempts < MAX_ATTEMPTS && (
        <button className="demo-replay-btn" onClick={resetDemo}>Replay</button>
      )}

      <div className="demo-footer">
        {phase === 'placed' && (
          <button className="demo-next-btn" onClick={onComplete}>Next</button>
        )}
        <button className="demo-skip-btn" onClick={onComplete}>Skip &gt;&gt;&gt;</button>
      </div>
    </div>
  );
}
