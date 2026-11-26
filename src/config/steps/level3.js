import React from 'react';
import Level3Game from '../../components/Level3Game';
import MarkingScreen from '../../components/MarkingScreen';
import LoaderScreen from '../../components/LoaderScreen';
import LevelDoneScreen from '../../components/LevelDoneScreen';
import { PaymentScreen } from '../../components/LevelOneInstructions';
import {
  TorchInspectScreen,
  StartMarkingScreen,
  BatchResultsScreen
} from '../../components/Level2Instructions';
import {
  ValidVsFaultyThreeScreen,
  InvalidURLThreeSequence
} from '../../components/Level3GameInstructions';
import { walkStep, roomIntroStep } from './transitionSteps';
import { practiceReturnSteps, recordGate, levelDoneGate } from './practiceSteps';

// Level 3's screen order: rules -> 6-cookie sorting game -> mark -> inspect -> results.
// Reorder, insert, or remove entries here to change the flow - nothing else references
// a step by position, only by its `key`.
//
// Scored like Level 2: the batch payout (sorting + marking) decides the incentive.
export const LEVEL3_STEPS = [
  // Three rules screens (was seven), like Part 1: valid vs faulty (with this part's new
  // warning rule) -> how to spot a fake link -> payment. The order is announced on the
  // production line's room intro below; the balloons introduce themselves in-game.
  { key: 'validVsFaulty', render: (ctx, nav) => <ValidVsFaultyThreeScreen onNext={nav.next} stepIndex={0} totalSteps={3} /> },
  { key: 'invalidUrlSeqThree', render: (ctx, nav) => <InvalidURLThreeSequence onBack={nav.back} onNext={nav.next} stepIndex={1} totalSteps={3} /> },
  { key: 'payment', render: (ctx, nav) => <PaymentScreen onBack={nav.back} onNext={nav.next} stepIndex={2} totalSteps={3} /> },

  walkStep('walkToLine', 'briefing', 'line2', 'Farewell Party'),
  // Part 2 plays on Line 2 (Part 1 is on Line 1); its own line, since Line 2's stock
  // one-liner talks about five domes
  roomIntroStep('enterLine', 'line2', 'Farewell Party', {
    blurb: 'Farewell party order: 600 cookies. Spot the faulty fortunes in these 6 samples.',
    duration: 4600,
  }),

  // practice round 2 only: back to the line (src/config/steps/practiceSteps.js)
  ...practiceReturnSteps('line2'),

  {
    key: 'game',
    cursor: 'glove',
    render: (ctx, nav) => (
      <Level3Game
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

  walkStep('walkToMarking', 'line2', 'marking', 'Farewell Party'),
  roomIntroStep('enterMarking', 'marking', 'Farewell Party'),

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

  { key: 'torchInspect', cursor: 'glove', render: (ctx, nav) => <TorchInspectScreen markedFortunes={ctx.markedFortunes} onNext={(finalScore) => { ctx.setInspectionScore(finalScore); nav.next(); }} /> },
  walkStep('walkToDispatch', 'inspection', 'results', 'Farewell Party'),
  // only reached by the jump above (an empty Faulty tray): straight from the line
  { ...walkStep('walkToDispatchEmpty', 'line2', 'results', 'Farewell Party'), skip: (ctx) => ctx.faultyItems.length > 0 },
  roomIntroStep('enterDispatch', 'results', 'Farewell Party'),
  {
    key: 'results',
    render: (ctx, nav) => (
      <BatchResultsScreen
        markedFortunes={ctx.markedFortunes}
        approvedItems={ctx.approvedItems}
        total={6} /* fortunes dealt (Level3Game TOTAL): unsorted ones are charged as spoilt */
        onNext={(finalSortingScore) => { ctx.setSortingScore(finalSortingScore); recordGate(ctx, 6); nav.next(); }}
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
          total={6}
          incentive={ctx.sortingScore + ctx.inspectionScore}
          maxIncentive={(ctx.faultyItems.length + ctx.approvedItems.length + ctx.faultyItems.length) * 1000}
          /* no Replay: it dealt the same six fortunes again, so a second go scored on memory */
          note={done.note}
          onNext={done.onNext}
          nextLabel={done.nextLabel}
        />
      );
    }
  },
];
