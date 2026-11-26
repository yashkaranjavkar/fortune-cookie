import React, { useEffect } from 'react';
import { useCurrency } from '../utils/currency';
import { playSound } from '../sounds';
import { track } from '../analytics';
import { useMascotTrigger } from '../config/mascotTriggers';
import { useFortunePlan } from '../utils/fortunePlan';
import { StoryScreen, SEAL_ICONS } from './FactoryFront';
import './LevelDoneScreen.css';

const StarIcon = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="var(--star-gold, #F7C948)" stroke="var(--biscuit-rim, #7A3E12)" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z" />
  </svg>
);

// The wisecrack kit's "Level done" panel (preview/Panels.html): a plum name plaque on a
// golden biscuit frame, a star row, the batch just finished, and how it went - shown
// once per level instead of the old generic medal screen.
//   maxIncentive: the most this round could have paid - the stars are the share earned
//   (3 from 80%, 2 from 40%, 1 for anything above nothing, none otherwise)
//   note: a line under the stats (the practice gate's - src/config/steps/practiceSteps.js)
export default function LevelDoneScreen({ batchName, sorted, total, incentive, maxIncentive: maxFromTrays, note, onReplay, onNext, nextLabel = 'Next level' }) {
  // The most the batch could have paid, from the fortunes actually dealt (a faulty one is
  // worth a sort + a mark, a valid one a sort) - not from where the player put them,
  // which made sending everything to Approved look like a perfect score
  const plan = useFortunePlan();
  const dealt = plan && plan.level && plan.level.length ? plan.level.slice(0, total || plan.level.length) : null;
  const maxIncentive = dealt ? dealt.reduce((n, f) => n + (f.isPhishy ? 2000 : 1000), 0) : maxFromTrays;
  const share = maxIncentive > 0 ? incentive / maxIncentive : (incentive > 0 ? 1 : 0);
  // kept on the plan for the "Part complete" card, which shows what the line earned
  useEffect(() => {
    if (plan && plan.results) plan.results.level = { incentive, maxIncentive, sorted, total };
  }, []); // eslint-disable-line
  const stars = incentive <= 0 || sorted === 0 ? 0 : share >= 0.8 ? 3 : share >= 0.4 ? 2 : 1;
  const praise = ['Batch closed, Inspector.', 'Room to improve, Inspector.', 'Good work, Inspector!', 'Great job, Inspector!'][stars];
  const currency = useCurrency();
  const fireMascot = useMascotTrigger();

  useEffect(() => {
    playSound('star-earn');
    playSound('level-done');
    fireMascot('levelComplete');
    track('level_complete', { batch: batchName, sorted, total, incentive, stars });
  }, []);

  return (
    <StoryScreen
      kicker="Level done"
      title={batchName}
      subtitle={praise}
      icon={SEAL_ICONS.star}
      centered
      onReplay={onReplay ? () => { track('level_replay', { batch: batchName }); onReplay(); } : undefined}
      onNext={onNext}
      nextLabel={nextLabel}
    >
      <div className="ld-stars" aria-label={`${stars} of 3 stars`}>
        {/* earned left to right; the rest stay faint */}
        {[44, 58, 44].map((size, i) => (
          <span key={i} style={{ opacity: i < stars ? 1 : 0.22, filter: i < stars ? 'none' : 'grayscale(1)' }}><StarIcon size={size} /></span>
        ))}
      </div>

      <div className="ld-stats">
        <div className="ld-stat">
          <span className="ld-stat-label">Samples sorted</span>
          <span className="ld-stat-value">{sorted} / {total}</span>
        </div>
        <div className="ld-stat">
          <span className="ld-stat-label">Incentive earned</span>
          <span className={`ld-stat-value ${incentive < 0 ? 'lost' : 'earned'}`}>
            {incentive < 0 ? '−' : '+'} {currency}{Math.abs(incentive)}
          </span>
          {maxIncentive > 0 && <span className="ld-stat-label">out of {currency}{maxIncentive}</span>}
        </div>
      </div>
      {note && <p className="ld-note">{note}</p>}
    </StoryScreen>
  );
}
