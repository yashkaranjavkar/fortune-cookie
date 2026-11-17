import React, { useState, useEffect } from 'react';
import InvalidURLExplainer from './InvalidURLExplainer';
import { RulesLayout } from './RulesScreens';
import { useCurrency } from '../utils/currency';
import cookieIntact from '../assets/Drawings/fortune cookie.png';
import cookieBroken from '../assets/wisecrack-ui-kit/wisecrack-ui-kit/svg/cookie-broken.svg';

// Level 1 rules screens: the Fortunery storefront + ledger card (RulesScreens.js).
// stepIndex/totalSteps (optional) show the step dots, so players can see how short the rules are.
const LevelOneLayout = ({ title, stepIndex, totalSteps, onBack, onNext, children }) => (
  <RulesLayout level={1} title={title} step={stepIndex} steps={totalSteps} onBack={onBack} onNext={onNext}>
    {children}
  </RulesLayout>
);

// Screen 1: Payment for sorting - rewards explainer
const REWARD_CASES = [
  {
    key: 'correct', kind: 'earn', amount: '+', value: 1000,
    title: 'Sorting out one faulty or valid fortune',
    note: 'Right tray, right call',
    icons: [cookieIntact, cookieBroken]
  },
  {
    key: 'faulty-as-valid', kind: 'lose', amount: '−', value: 800,
    title: 'Sorting out one faulty fortune as valid',
    note: 'A faulty one slipped through',
    icons: [cookieBroken]
  },
  {
    key: 'valid-as-faulty', kind: 'lose', amount: '−', value: 500,
    title: 'Sorting out one valid fortune as faulty',
    note: 'A good one was turned away',
    icons: [cookieIntact]
  },
  // matches SORT_REWARD_AMOUNT.spoilt and the Timer Ends training screen
  {
    key: 'spoilt', kind: 'lose', amount: '−', value: 800,
    title: "Letting a fortune's timer run out",
    note: 'An unsorted cookie spoils',
    icons: [cookieBroken]
  }
];

export function PaymentScreen({ onBack, onNext, stepIndex, totalSteps }) {
  const currency = useCurrency();
  return (
    <LevelOneLayout title="Payment for sorting" stepIndex={stepIndex} totalSteps={totalSteps} onBack={onBack} onNext={onNext}>
      <div className="reward-screen">
        <div className="reward-hero">
          <div className={`reward-coin${currency.length > 1 ? ' wide' : ''}`} aria-hidden="true">{currency}</div>
          <div className="reward-hero-text">
            <div className="reward-headline">Every sort counts towards your incentive</div>
            <div className="reward-sub">Each fortune you sort adds to &mdash; or takes from &mdash; your payout.</div>
          </div>
        </div>

        <div className="reward-list">
          {REWARD_CASES.map((c, i) => (
            <div key={c.key} className={`reward-card reward-${c.kind}`} style={{ animationDelay: `${0.12 + i * 0.1}s` }}>
              <div className="reward-icons">
                {c.icons.map((src, n) => <img key={n} src={src} alt="" />)}
              </div>
              <div className="reward-info">
                <div className="reward-title">{c.title}</div>
                <div className="reward-note">{c.note}</div>
              </div>
              <div className="reward-amount">{c.amount} {currency}{c.value}</div>
            </div>
          ))}
        </div>
      </div>
    </LevelOneLayout>
  );
}

// Rules screen 1: valid vs faulty. Replaces the old "URLs are part of the fortunes" and
// "Valid URL rule" screens, which only repeated what this one shows - the link is
// highlighted in both examples, so the fortune's link doesn't need its own screen.
// Keep the copy in step with RULE_SLIDES in Level1Game.js (the in-game balloon replay).
export function ValidVsFaultyScreen({ onBack, onNext, stepIndex, totalSteps }) {
  return (
    <LevelOneLayout title="Identifying Faulty Fortune" stepIndex={stepIndex} totalSteps={totalSteps} onBack={onBack} onNext={onNext}>
      <div className="center-content">
        <p className="rule-text">Every fortune has a link. <strong>Real link: valid. Fake link: faulty.</strong></p>

        <div className="valid-box">
          <span className="valid-label">Valid</span>
          <div className="fortune-box">
            The brand new trailer of your favorite movie is soon going to stream on <span className="url-highlight">https://www.youtube.com/</span>
          </div>
        </div>

        <div className="faulty-box">
          <span className="faulty-label">Faulty</span>
          <div className="fortune-box">
            The brand new trailer of your favorite movie is soon going to stream on <span className="red-highlight">http://www.yourtube.com/</span>
          </div>
        </div>
      </div>
    </LevelOneLayout>
  );
}

// (unused) Invalid URL initial: Invalid URL Initial
export function InvalidInitialScreen({ onBack, onNext }) {
  return (
    <LevelOneLayout title="Spotting a fake link" onBack={onBack} onNext={onNext}>
      <div className="center-content">
        <p className="large-url">https://gtms.ultimatix.net</p>
      </div>
    </LevelOneLayout>
  );
}

// Rules screen 2: how to tell a fake link
export function InvalidURLSequence({ onBack, onNext, stepIndex, totalSteps }) {
  const [stage, setStage] = useState(0); // 0: Initial, 1: Split, 2: Logic

  useEffect(() => {
    const timer1 = setTimeout(() => setStage(1), 700); // plain URL
    const timer2 = setTimeout(() => setStage(2), 1200); // split apart, then tiles

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, []);

  return (
    <LevelOneLayout
      title="Spotting a fake link"
      stepIndex={stepIndex}
      totalSteps={totalSteps}
      // Hide buttons until the last stage
      onBack={stage === 2 ? onBack : undefined}
      onNext={stage === 2 ? onNext : undefined}
    >
      {/* One persistent scene: the URL splits into its parts, which become the tiles below */}
      <div className="center-content ue-scene">
        <InvalidURLExplainer stage={stage} />
      </div>
    </LevelOneLayout>
  );
}
// The balloon refresher no longer gets its own screen in Level 1: the balloons explain
// themselves in-game (BalloonCluster's "Need the rules?" note opens as the level starts).