import React, { useState, useEffect } from 'react';
import InvalidURLExplainer from './InvalidURLExplainer';
import { RulesLayout } from './RulesScreens';
import './Level2GameInstructions.css';

// Level 2 (Part 1's level) rules screens: the Fortunery storefront + ledger card (RulesScreens.js).
// Three screens in all: valid vs faulty -> how to spot a fake link -> payment (LevelOneInstructions).
// The farewell-party order is announced on the room intro instead (config/steps/level2.js),
// and the balloons explain themselves in-game (BalloonCluster).
const L2Layout = ({ stepIndex, totalSteps, onBack, onNext, title, children }) => (
  <RulesLayout level={2} title={title} step={stepIndex} steps={totalSteps} onBack={stepIndex > 0 ? onBack : undefined} onNext={onNext}>
    {children}
  </RulesLayout>
);

// Rules screen 1: both checks on one screen, one example per way a fortune can go.
// Replaces the old "fortune parts", "context rule" and "invalid URL rule" screens.
// Keep the copy in step with RULE_SLIDES in Level2Game.js (the in-game balloon replay).
export function ValidVsFaultyTwoScreen({ onBack, onNext, stepIndex, totalSteps }) {
  return (
    <L2Layout stepIndex={stepIndex} totalSteps={totalSteps} title="Identifying Faulty Fortune" onBack={onBack} onNext={onNext}>
      <div className="center-content">
        <p className="rule-text">A fortune is valid only if <strong>the link is real</strong> and <strong>the fortune is about that website</strong>.</p>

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
              Your favorite artist has uploaded their new album on <span className="red-highlight">http://www.youtube.corn/</span>
              <span className="l2-why">Fake link: ".corn", not ".com".</span>
            </div>
          </div>

          <div className="faulty-box">
            <span className="faulty-label">Faulty</span>
            <div className="fortune-box">
              You will make your payments safer with the help of <span className="red-highlight">https://www.youtube.com/</span>
              <span className="l2-why">Real link, but YouTube has nothing to do with payments.</span>
            </div>
          </div>
        </div>
      </div>
    </L2Layout>
  );
}

// Rules screen 2: one continuous morph (URL -> split -> tiles), same as Level 1's
// InvalidURLSequence, instead of three separate screens the player has to click through.
export function InvalidURLSequenceTwo({ onBack, onNext, stepIndex, totalSteps }) {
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
    <L2Layout
      stepIndex={stepIndex}
      totalSteps={totalSteps}
      title="Spotting a fake link"
      onBack={stage === 2 ? onBack : undefined}
      onNext={stage === 2 ? onNext : undefined}
    >
      <div className="center-content ue-scene">
        <InvalidURLExplainer stage={stage} />
      </div>
    </L2Layout>
  );
}
