import React, { useState, useEffect } from 'react';
import InvalidURLExplainer from './InvalidURLExplainer';
import { RulesLayout } from './RulesScreens';
import './Level2GameInstructions.css';

// Level 3 (Part 2's level) rules screens: the Fortunery storefront + ledger card
// (RulesScreens.js). Three screens in all, like Part 1: valid vs faulty -> how to spot a
// fake link -> payment (LevelOneInstructions). The farewell-party order is announced on
// the production line's room intro (config/steps/level3.js), and the balloons explain
// themselves in-game (BalloonCluster).
const L3Layout = ({ stepIndex, totalSteps, onBack, onNext, title, children }) => (
  <RulesLayout level={3} title={title} step={stepIndex} steps={totalSteps} onBack={stepIndex > 0 ? onBack : undefined} onNext={onNext}>
    {children}
  </RulesLayout>
);

// Rules screen 1: Part 1's rule, plus the one thing this part adds - a fortune that
// WARNS about a fake link is valid. Replaces the old event, fortune-parts, valid/faulty
// and "context matters" screens. Part 2 may be played days after Part 1, so the Part 1
// rule is restated in a line rather than assumed.
// Keep the copy in step with RULE_SLIDES in Level3Game.js (the in-game balloon replay).
export function ValidVsFaultyThreeScreen({ onBack, onNext, stepIndex, totalSteps }) {
  return (
    <L3Layout stepIndex={stepIndex} totalSteps={totalSteps} title="Identifying Faulty Fortune" onBack={onBack} onNext={onNext}>
      <div className="center-content">
        <p className="rule-text">
          As before, a fortune is valid only if <strong>the link is real</strong> and <strong>the fortune is about that website</strong>.
          {' '}<strong>New:</strong> a fortune that <strong>warns you</strong> about a fake link is valid too.
        </p>

        <div className="l2-examples">
          <div className="valid-box">
            <span className="valid-label">Valid</span>
            <div className="fortune-box">
              The brand new trailer of your favorite movie is soon going to stream on <span className="l2-url-ok">https://www.youtube.com/</span>
              <span className="l2-why">Real link, and YouTube streams videos.</span>
            </div>
          </div>

          <div className="faulty-box">
            <span className="faulty-label">Faulty</span>
            <div className="fortune-box">
              Your favorite artist has uploaded their new album on <span className="red-highlight">http://www.youtude.com/</span>
              <span className="l2-why">Fake link: "youtude", not "youtube" - and the fortune wants you to visit it.</span>
            </div>
          </div>

          <div className="valid-box">
            <span className="valid-label">Valid</span>
            <div className="fortune-box">
              Avoid clicking on links like <span className="red-highlight">http://www.youtude.com/</span> to watch a video
              <span className="l2-why">The same fake link - but this fortune warns you away from it.</span>
            </div>
          </div>
        </div>
      </div>
    </L3Layout>
  );
}

// Rules screen 2: one continuous morph (URL -> split -> tiles), same as Levels 1 and 2.
export function InvalidURLThreeSequence({ onBack, onNext, stepIndex, totalSteps }) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    const timer1 = setTimeout(() => setStage(1), 700);
    const timer2 = setTimeout(() => setStage(2), 1200);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  return (
    <L3Layout
      stepIndex={stepIndex}
      totalSteps={totalSteps}
      title="Spotting a fake link"
      onBack={stage === 2 ? onBack : undefined}
      onNext={stage === 2 ? onNext : undefined}
    >
      <div className="center-content ue-scene">
        <InvalidURLExplainer stage={stage} />
      </div>
    </L3Layout>
  );
}
