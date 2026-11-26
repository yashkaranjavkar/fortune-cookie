import React, { useMemo, useRef, useState } from 'react';
import TraySelectionScreen from '../components/TraySelectionScreen';
import { BUNCHES_PER_TRAY } from '../config/fortuneBlueprint';
import { markPretestTaken } from '../utils/progress';
import FortuneSelectionScreen from '../components/FortuneSelectionScreen';
import { track } from '../analytics';
import { useFortunePlan, buildPartPlan, gradeBunch, recordTestResult, bunchAsk } from '../utils/fortunePlan';
import { compareTests } from '../utils/skillScoring';
import { recordProfileTest, lastPretest } from '../utils/playerProfile';

// a test saved in the profile, in the shape compareTests reads
const toResult = (saved) => (saved ? { skills: saved.skills, balancedAccuracy: saved.balanced_accuracy } : null);

// share of correct answers per fortune type / URL attack / text type / URL type /
// website / familiarity, for the summary event
function breakdown(rows, key) {
  const out = {};
  rows.forEach((r) => {
    const k = r[key];
    if (!k) return;
    out[k] = out[k] || { answered: 0, correct: 0 };
    out[k].answered += 1;
    if (r.correct) out[k].correct += 1;
  });
  return out;
}

// The tray / 2-bunch-per-tray fortune-picking minigame, used both inside Training (as
// the part's PRE-TEST) and standalone as the "final trays" section (its POST-TEST).
// The fortunes come from the part's fortune plan (src/utils/fortunePlan.js), so the
// two tests have the same layout and mix of fortune types but different fortunes.
// Each bunch is graded as it's submitted, and the whole test's score is kept on the
// plan (it can unlock the next part) and sent to analytics.
//   test: 'pretest' | 'posttest'
export default function TraySortingSection({ onComplete, test = 'pretest' }) {
  const shared = useFortunePlan();
  // outside a part (shouldn't happen in the game) deal a Part 1 plan of its own
  const plan = useMemo(() => shared || buildPartPlan('part1'), [shared]);
  const trays = plan[test];
  const trayCount = trays.length;
  const rows = useRef([]);
  const [gamePhase, setGamePhase] = useState('selection');
  const [trayIndex, setTrayIndex] = useState(0);
  const [bunchIndex, setBunchIndex] = useState(0);
  const [brokenBunches, setBrokenBunches] = useState([]);

  const handleSelectBunch = (bunch) => {
    track('tray_bunch_opened', { tray: trayIndex, bunch, bunches_opened: brokenBunches.length + 1 });
    setBunchIndex(bunch);
    setBrokenBunches(prev => [...prev, bunch]);
    setGamePhase('fortune');
  };

  // the bunch on screen: the tray's first opened bunch gets its first set of fortunes,
  // the second its second, whichever cookie bunch the player clicked
  const fortunes = trays[trayIndex][Math.max(0, brokenBunches.length - 1)] || [];
  // what this bunch asks for - the faulty fortunes or the valid ones, one of each per tray
  // (PART_BLUEPRINTS[part].test.asks, in the order the bunches are opened)
  const ask = bunchAsk(plan, trayIndex * BUNCHES_PER_TRAY + Math.max(0, brokenBunches.length - 1));

  const handleSubmitFortunes = (selectedIndexes) => {
    rows.current.push(...gradeBunch(fortunes, selectedIndexes, ask).map(r => ({ ...r, tray: trayIndex })));
    if (brokenBunches.length < 2) {
      setGamePhase('selection');
    } else if (trayIndex < trayCount - 1) {
      setTrayIndex(trayIndex + 1);
      setBunchIndex(0);
      setBrokenBunches([]);
      setGamePhase('selection');
    } else {
      // compared with this attempt's pre-test, or - a replay that skipped it - the
      // player's last pre-test of this part (read before this test is added)
      const before = test === 'posttest'
        ? (plan.results.pretest || toResult(lastPretest(plan.player, plan.part)))
        : null;
      const result = recordTestResult(plan, test, rows.current);
      // a later start of this part skips its pre-test (progress.js)
      if (test === 'pretest' && plan.part) markPretestTaken(plan.part, plan.player);
      // pooled into the player's profile (playerProfile.js)
      const profile = recordProfileTest(plan.player, {
        part: plan.part, test, piles: result.piles, skills: result.skills,
        balancedAccuracy: result.balancedAccuracy, interests: plan.interests,
      });
      const comparison = compareTests(before, result);
      if (comparison) result.comparison = comparison;
      track('tray_test_complete', {
        test,
        part: plan.part,
        answered: result.answered,
        correct: result.correct,
        accuracy: result.accuracy,
        balanced_accuracy: result.balancedAccuracy,
        attempt: plan.attempt || null,
        by_type: breakdown(rows.current, 'type'),
        by_attack: breakdown(rows.current, 'attack'),
        by_text_type: breakdown(rows.current, 'text_type'),
        by_url_type: breakdown(rows.current, 'url_type'),
        by_domain: breakdown(rows.current, 'domain'),
        by_familiarity: breakdown(rows.current, 'familiarity'),
        by_ask: breakdown(rows.current, 'ask'),
        // framework M5: the three skills from this test alone, and its piles
        skills: result.skills,
        piles: result.piles,
        // post-test only: the change from the pre-test
        skill_change: comparison ? comparison.skill_change : null,
        normalised_gain: comparison ? comparison.normalised_gain : null,
        // the player's profile after this test (all their tests pooled)
        profile_skills: profile.skills,
        weakest_skill: profile.weakest,
        tests_pooled: profile.tests.length,
      });
      onComplete();
    }
  };

  return (
    <>
      {gamePhase === 'selection' && (
        <TraySelectionScreen
          title={test === 'posttest' ? 'Loading Bay' : 'Training Zone'}
          trayNumber={trayIndex}
          totalTrays={trayCount}
          brokenBunches={brokenBunches}
          cookiesPerBunch={trays[trayIndex][0].length}
          onSelectBunch={handleSelectBunch}
        />
      )}
      {gamePhase === 'fortune' && (
        <FortuneSelectionScreen
          trayNumber={trayIndex}
          bunchNumber={bunchIndex}
          fortunes={fortunes}
          test={test}
          ask={ask}
          onSubmit={handleSubmitFortunes}
        />
      )}
    </>
  );
}
