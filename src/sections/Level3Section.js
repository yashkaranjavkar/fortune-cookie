import React, { useState } from 'react';
import SectionRunner from './SectionRunner';
import { useFortunePlan } from '../utils/fortunePlan';
import { startPracticeRound } from '../utils/practice';
import { LEVEL3_STEPS } from '../config/steps/level3';

// Level 3: rules -> 6-cookie sorting game -> mark -> inspect -> results. The actual
// screen order lives in src/config/steps/level3.js.
export default function Level3Section({ onComplete }) {
  const [faultyItems, setFaultyItems] = useState([]);
  const [approvedItems, setApprovedItems] = useState([]);
  const [markedFortunes, setMarkedFortunes] = useState([]);
  const [inspectionScore, setInspectionScore] = useState(0);
  const [sortingScore, setSortingScore] = useState(0);
  // Practice (framework M6, src/utils/practice.js): round 1 is dealt around the player's
  // weakest skill as the level starts; a player not yet ready after it plays round 2
  const plan = useFortunePlan();
  const [round, setRound] = useState(() => { startPracticeRound(plan, 1); return 1; });
  const [gate, setGate] = useState(null); // the last round's gate (practiceGate)

  const context = {
    onComplete,
    faultyItems, setFaultyItems,
    approvedItems, setApprovedItems,
    markedFortunes, setMarkedFortunes,
    inspectionScore, setInspectionScore,
    sortingScore, setSortingScore,
    plan, round, setRound, gate, setGate,
  };

  return <SectionRunner steps={LEVEL3_STEPS} context={context} />;
}
