import React from 'react';
import SectionRunner from './SectionRunner';
import { TRAINING_STEPS } from '../config/steps/training';
import { useFortunePlan } from '../utils/fortunePlan';

// Tray/fortune training minigame -> "training complete" -> sorting rules -> interactive
// demo. The actual screen order lives in src/config/steps/training.js.
export default function TrainingSection({ onComplete }) {
  // A later part's player has already been through the how-to-play screens and the
  // demonstration (Part 1's), so they get a one-screen reminder instead
  const plan = useFortunePlan();
  // skipPretest: this player (Employee ID) already took this part's pre-test (a replay or a
  // restart after a reload) - the Training trays and their "Training complete" are skipped
  const context = {
    onComplete,
    returning: Boolean(plan && plan.part && plan.part !== 'part1'),
    skipPretest: Boolean(plan && plan.skipPretest),
  };
  return <SectionRunner steps={TRAINING_STEPS} context={context} />;
}
