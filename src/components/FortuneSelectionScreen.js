import React, { useState, useEffect, useRef } from 'react';
import { playSound } from '../sounds';
import { track } from '../analytics';
import cookieIntact from '../assets/Drawings/fortune cookie.png';
import cookieBroken from '../assets/Drawings/fortune break.png';

// One opened bunch of a tray test: the player picks every faulty fortune - or, when the
// bunch asks for them, every valid one.
//   fortunes: fortune objects from the part's fortune plan ({ id, type, attack, text, ... })
//             - plain strings still work
//   test:     'pretest' | 'posttest', for analytics
//   ask:      'faulty' | 'valid' - what to pick (PART_BLUEPRINTS[part].test.asks)
const textOf = (f) => (typeof f === 'string' ? f : f.text);

export default function FortuneSelectionScreen({ trayNumber, bunchNumber, fortunes, test, ask = 'faulty', onSubmit }) {
  const askValid = ask === 'valid';
  const [phase, setPhase] = useState('breaking'); // breaking -> cracked -> fortunes
  const [selected, setSelected] = useState([]);
  const shownAt = useRef(null); // when the fortunes appeared, for decision time

  useEffect(() => {
    const timer1 = setTimeout(() => {
      setPhase('cracked');
      playSound('cookie-crack');
    }, 800);

    const timer2 = setTimeout(() => {
      setPhase('fortunes');
      shownAt.current = performance.now();
    }, 1400);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  const toggleSelection = (index) => {
    if (selected.includes(index)) {
      setSelected(selected.filter(i => i !== index));
    } else {
      setSelected([...selected, index]);
    }
    playSound('select');
  };

  const handleNext = () => {
    track('tray_fortunes_selected', {
      test: test || null,
      tray: trayNumber,
      bunch: bunchNumber,
      ask,
      selected: selected.map(i => textOf(fortunes[i])),
      selected_count: selected.length,
      // what was shown, and what was picked, by fortune id / type / URL attack
      shown: fortunes.map(f => (typeof f === 'string' ? { text: f } : { id: f.id, type: f.type, attack: f.attack, domain: f.domain || null, familiar: Boolean(f.familiar), faulty: f.isPhishy })),
      selected_ids: selected.map(i => fortunes[i].id || null),
      correct_count: fortunes.filter((f, i) => typeof f !== 'string' && selected.includes(i) === (askValid ? !f.isPhishy : f.isPhishy)).length,
      decision_ms: shownAt.current ? Math.round(performance.now() - shownAt.current) : null,
    });
    onSubmit(selected);
    setSelected([]);
    playSound('toast');
  };

  return (
    <div className="fortune-selection-screen">
      <div className="fortune-header">
       <div className="tray-label">
         TRAY NO.<br/>
         <span className="tray-num">
           {trayNumber === 0 ? 'one' : trayNumber === 1 ? 'two' : 'three'}
         </span>
      </div>
      {/* Both kinds of question look exactly alike - only the key word changes, in the
          same bold either way - so the "pick the valid ones" bunch isn't singled out */}
      <div className="instruction">
          Identify which is(are) the <strong>{askValid ? 'Valid' : 'Faulty'}</strong> Fortune(s) among the following. There can be several, or none
      </div>
    </div>

      <div className="fortune-list">
        {fortunes.map((fortune, index) => (
          <div 
            key={index} 
            className={`fortune-row ${selected.includes(index) ? 'selected' : ''}`}
            onClick={() => phase === 'fortunes' && toggleSelection(index)}
          >
            {/* The cookie stays in the exact same spot for breaking and fortunes */}
            <div className="fortune-cookie">
              <img 
                src={phase === 'breaking' ? cookieIntact : cookieBroken} 
                className={`breaking-cookie-img ${phase === 'cracked' ? 'cracked' : ''}`} 
                alt="Broken Cookie" 
              />
            </div>
            
            {/* The paper strip is hidden (opacity: 0) during breaking, then slides in */}
            <div className={`fortune-paper ${phase !== 'fortunes' ? 'hidden' : ''}`}>
              {phase === 'fortunes' ? textOf(fortune) : ''}
            </div>
          </div>
        ))}
      </div>

      {/* Button only appears when fortunes are ready */}
      {phase === 'fortunes' && (
        // Submitting with nothing picked is allowed ("None of these"): a Next that stayed
        // locked until something was picked told players every bunch has at least one
        <button className="next-btn" onClick={handleNext}>
          {selected.length ? 'Next' : `None ${askValid ? 'are valid' : 'are faulty'}`}
        </button>
      )}
    </div>
  );
}

