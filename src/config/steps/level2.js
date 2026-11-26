import React from 'react';
import { track } from '../../analytics';
import Level2Game from '../../components/Level2Game';
import MarkingScreen from '../../components/MarkingScreen';
import LoaderScreen from '../../components/LoaderScreen';
import LevelDoneScreen from '../../components/LevelDoneScreen';
import { PaymentScreen } from '../../components/LevelOneInstructions';
import {
  ThirtySecondsScreen,
  TorchInspectScreen,
  PaymentInspectionScreen,
  StartMarkingScreen,
  BatchResultsScreen,
  MARK_LINK,
  MARK_LINK_SAMPLE
} from '../../components/Level2Instructions';
import {
  ValidVsFaultyTwoScreen,
  InvalidURLSequenceTwo
} from '../../components/Level2GameInstructions';
import { walkStep, roomIntroStep } from './transitionSteps';
import { practiceReturnSteps, firstRoundOnly, recordGate, levelDoneGate } from './practiceSteps';

// Level 2's screen order: rules -> 5-cookie sorting game -> mark -> inspect -> results.
// Reorder, insert, or remove entries here to change the flow - nothing else references
// a step by position, only by its `key`.
//
// The 30-seconds screen's "Skip" button jumps straight to 'marking', bypassing the
// payment-rules/start screens in between.
export const LEVEL2_STEPS = [
  // Three rules screens (was seven): valid vs faulty -> how to spot a fake link -> payment.
  // The farewell-party order is announced on the production line's room intro below, and
  // the balloons introduce themselves in-game, so neither needs a screen of its own.
  { key: 'validVsFaulty', render: (ctx, nav) => <ValidVsFaultyTwoScreen onNext={nav.next} stepIndex={0} totalSteps={3} /> },
  { key: 'invalidUrlSeq', render: (ctx, nav) => <InvalidURLSequenceTwo onBack={nav.back} onNext={nav.next} stepIndex={1} totalSteps={3} /> },
  { key: 'payment', render: (ctx, nav) => <PaymentScreen onBack={nav.back} onNext={nav.next} stepIndex={2} totalSteps={3} /> },

  walkStep('walkToLine', 'briefing', 'line1', 'Farewell Party'),
  roomIntroStep('enterLine', 'line1', 'Farewell Party', {
    blurb: 'Farewell party order: 500 cookies. Spot the faulty fortunes in these 5 samples.',
    duration: 4600,
  }),

  // practice round 2 only: back to the line (src/config/steps/practiceSteps.js)
  ...practiceReturnSteps('line1'),

  {
    key: 'game',
    cursor: 'glove',
    render: (ctx, nav) => (
      <Level2Game
        onComplete={(items, approved) => {
          ctx.setFaultyItems(items);
          ctx.setApprovedItems(approved);
          ctx.setMarkedFortunes([]); // a fresh round - nothing from an earlier (replayed) one
          ctx.setInspectionScore(0);
          // Nothing in the Faulty tray: there is nothing to mark or inspect, so the
          // player goes straight to the Dispatch Desk
          if (items.length) nav.next();
          else nav.goto('walkToDispatchEmpty', 'nothing_to_mark');
        }}
      />
    )
  },

  walkStep('walkToMarking', 'line1', 'marking', 'Farewell Party'),
  roomIntroStep('enterMarking', 'marking', 'Farewell Party'),

  {
    key: 'thirtySeconds',
    skip: firstRoundOnly, // seen in round 1
    render: (ctx, nav) => (
      <ThirtySecondsScreen
        faultyCount={ctx.faultyItems.length}
        instruction={MARK_LINK}
        sample={MARK_LINK_SAMPLE}
        onNext={nav.next}
        onBack={nav.back}
        onSkip={() => { track('marking_intro_skipped', { level: 'level2' }); nav.goto('marking'); }}
      />
    )
  },

  { key: 'paymentInspection', skip: firstRoundOnly, render: (ctx, nav) => <PaymentInspectionScreen onNext={nav.next} /> },
  { key: 'startMarking', popupOverNext: true, render: (ctx, nav) => <StartMarkingScreen faultyCount={ctx.faultyItems.length} onNext={nav.next} /> },

  {
    key: 'marking',
    cursor: 'highlighter',
    render: (ctx, nav) => (
      <MarkingScreen faultyItems={ctx.faultyItems} onNext={(data) => { ctx.setMarkedFortunes(data); nav.next(); }} />
    )
  },

  // The walk to the Inspection Room below replaces the old "Going for inspection..."
  // loader - uncomment this line to bring it back.
  //{ key: 'loader', render: (ctx, nav) => <LoaderScreen faultyItems={ctx.faultyItems} onComplete={nav.next} /> },
  walkStep('walkToInspection', 'marking', 'inspection', 'Farewell Party'),
  roomIntroStep('enterInspection', 'inspection', 'Farewell Party'),

  {
    key: 'torchInspect',
    cursor: 'glove',
    render: (ctx, nav) => (
      <TorchInspectScreen
        markedFortunes={ctx.markedFortunes}
        onNext={(finalScore) => { ctx.setInspectionScore(finalScore); nav.next(); }}
      />
    )
  },
  walkStep('walkToDispatch', 'inspection', 'results', 'Farewell Party'),
  // only reached by the jump above (an empty Faulty tray): straight from the line
  { ...walkStep('walkToDispatchEmpty', 'line1', 'results', 'Farewell Party'), skip: (ctx) => ctx.faultyItems.length > 0 },
  roomIntroStep('enterDispatch', 'results', 'Farewell Party'),
  // sorting + marking scores for the whole batch, on one screen
  {
    key: 'results',
    render: (ctx, nav) => (
      <BatchResultsScreen
        markedFortunes={ctx.markedFortunes}
        approvedItems={ctx.approvedItems}
        total={5} /* fortunes dealt (Level2Game TOTAL): unsorted ones are charged as spoilt */
        onNext={(finalSortingScore) => { ctx.setSortingScore(finalSortingScore); recordGate(ctx, 5); nav.next(); }}
      />
    )
  },

  {
    key: 'levelDone',
    // after the practice gate: on to the final trays, or (not yet ready) one more round
    render: (ctx, nav) => {
      const done = levelDoneGate(ctx, nav);
      return (
        <LevelDoneScreen
          batchName="Farewell Party batch"
          sorted={ctx.faultyItems.length + ctx.approvedItems.length}
          total={5}
          incentive={ctx.sortingScore + ctx.inspectionScore}
          maxIncentive={(ctx.faultyItems.length + ctx.approvedItems.length + ctx.faultyItems.length) * 1000}
          /* no Replay: it dealt the same five fortunes again, so a second go scored on memory */
          note={done.note}
          onNext={done.onNext}
          nextLabel={done.nextLabel}
        />
      );
    }
  },
];
