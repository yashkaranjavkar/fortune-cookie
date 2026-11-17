import React from 'react';
import {
  SupervisionIntroScreen,
  SupervisionInstructionsScreen,
  SupervisionChecklistScreen,
  SupervisionGreatWorkScreen,
  SupervisionLastBatchScreen
} from '../../components/SupervisionPhase';

// The Supervisor section's screen order. Reorder, insert, or remove entries here to
// change the flow.
export const SUPERVISOR_STEPS = [
  { key: 'intro', render: (ctx, nav) => <SupervisionIntroScreen onNext={nav.next} stepIndex={0} totalSteps={2} /> },
  { key: 'instructions', render: (ctx, nav) => <SupervisionInstructionsScreen onNext={nav.next} stepIndex={1} totalSteps={2} /> },
  {
    key: 'checklist',
    cursor: 'pen',
    render: (ctx, nav) => (
      <SupervisionChecklistScreen
        onNext={(result) => { ctx.setReview(result); nav.next(); }} // also recorded by analytics (supervisor_checklist_submitted)
      />
    )
  },
  { key: 'greatWork', render: (ctx, nav) => <SupervisionGreatWorkScreen review={ctx.review} onNext={nav.next} /> },
  // Terminal step: hands off to the section's own onComplete instead of nav.next().
  { key: 'lastBatch', render: (ctx) => <SupervisionLastBatchScreen onNext={ctx.onComplete} /> },
];
