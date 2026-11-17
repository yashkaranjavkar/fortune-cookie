import React from 'react';
import TraySortingSection from '../../sections/TraySortingSection';
import TrainingCompleteScreen from '../../components/TrainingCompleteScreen';
import DemoGameScreen from '../../components/DemoGameScreen';
import {
  ObjectiveScreen,
  // EventScreen,
  HowToInteractScreen,
  SortingIntroScreen,
  TimerEndScreen
} from '../../components/InstructionScreens';
import { walkStep, roomIntroStep } from './transitionSteps';
import { StoryScreen, SEAL_ICONS } from '../../components/FactoryFront';

// how-to-play screens: skipped for a player coming back for a later part
const returning = (ctx) => Boolean(ctx.returning);

// What a returning player sees in their place
const WelcomeBackScreen = ({ onNext }) => (
  <StoryScreen kicker="Training" title="Welcome back, Inspector" icon={SEAL_ICONS.dome} centered onNext={onNext}>
    <div className="story-content">
      <p className="ff-text">Same job as before: lift a dome, read the fortune, and drag it into the Faulty or the Approved tray before its 10 seconds run out.</p>
      <p className="ff-text">This batch has a new kind of fortune &mdash; the rules for it come next.</p>
    </div>
  </StoryScreen>
);

// The Training section's screen order. Reorder, insert, or remove entries here to
// change the flow. Back/replay targets that skip past a screen (e.g. the rules'
// "Back" returning straight to the tray minigame, or "replay" restarting the rules
// from their first screen) use nav.goto('key') so they keep working no matter where
// those steps end up in the array.
export const TRAINING_STEPS = [
  // the part's PRE-TEST (see src/config/fortuneBlueprint.js), presented as practice trays
  // (skipped when this browser already took this part's pre-test - see progress.js)
  { key: 'traySorting', cursor: 'glove', skip: (ctx) => ctx.skipPretest, render: (ctx, nav) => <TraySortingSection test="pretest" onComplete={nav.next} /> },

  { key: 'trainingComplete', skip: (ctx) => ctx.skipPretest, render: (ctx, nav) => <TrainingCompleteScreen onNext={nav.next} /> },

  walkStep('walkToBriefing', 'trainingFloor', 'briefing', 'Training'),
  roomIntroStep('enterBriefing', 'briefing', 'Training'),

  { key: 'objective', skip: returning, render: (ctx, nav) => <ObjectiveScreen onNext={nav.next} stepIndex={0} totalSteps={4} /> },
  // Level 1's "Office Birthday Party" event (400 cookies) isn't part of the game any more -
  // each part's own event screen comes with its level. Uncomment to bring it back (and
  // make the step numbers below 2-4 of 5 again).
  //{ key: 'event', render: (ctx, nav) => <EventScreen onNext={nav.next} onBack={nav.back} stepIndex={1} totalSteps={5} /> },
  { key: 'howToInteract', skip: returning, render: (ctx, nav) => <HowToInteractScreen onNext={nav.next} onBack={nav.back} stepIndex={1} totalSteps={4} /> },
  { key: 'sortingIntro', skip: returning, render: (ctx, nav) => <SortingIntroScreen onNext={nav.next} onBack={nav.back} stepIndex={2} totalSteps={4} /> },
  { key: 'timerEnd', skip: returning, render: (ctx, nav) => <TimerEndScreen onReplay={() => nav.goto('objective')} onNext={nav.next} onBack={nav.back} stepIndex={3} totalSteps={4} /> },

  // The demonstration happens right here in the Briefing Room - no walk.
  // Terminal step: hands off to the section's own onComplete instead of nav.next().
  { key: 'demoGame', skip: returning, cursor: 'glove', render: (ctx) => <DemoGameScreen onComplete={ctx.onComplete} /> },
  // a later part: one reminder screen instead of the five above (also a terminal step)
  { key: 'welcomeBack', skip: (ctx) => !ctx.returning, render: (ctx) => <WelcomeBackScreen onNext={ctx.onComplete} /> },
];
