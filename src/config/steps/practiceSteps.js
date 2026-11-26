import { track } from '../../analytics';
import { practiceGate, finishPracticeRound, startPracticeRound } from '../../utils/practice';
import { SKILLS } from '../../utils/skillScoring';
import { walkStep, roomIntroStep } from './transitionSteps';

// The practice gate's pieces of a level's step list (framework M6, src/utils/practice.js),
// shared by Level 2 (Part 1) and Level 3 (Part 2). The level section holds `round`,
// `gate` and the `plan` in its context.

// Round 2 starts back at the production line: these two steps only play then (put them
// straight before the 'game' step)
export const practiceReturnSteps = (lineStop) => [
  { ...walkStep('walkBackToLine', 'results', lineStop, 'Practice batch'), skip: (ctx) => ctx.round < 2 },
  {
    ...roomIntroStep('enterLineAgain', lineStop, 'Practice batch', {
      blurb: 'One more batch, with help: the first sample comes with its answer, the next two with a hint.',
      duration: 5200,
    }),
    skip: (ctx) => ctx.round < 2,
  },
];

// skip a rules screen the player already saw in round 1
export const firstRoundOnly = (ctx) => ctx.round > 1;

// On the results step: works out the gate for the round just played and records it
export function recordGate(ctx, total) {
  const gate = practiceGate({ markedFortunes: ctx.markedFortunes, approvedItems: ctx.approvedItems, total });
  const { another } = finishPracticeRound(ctx.plan, gate);
  const practice = ctx.plan && ctx.plan.practice;
  track('practice_gate', {
    part: ctx.plan ? ctx.plan.part : null,
    round: ctx.round,
    focus_skill: practice ? practice.skill : null,
    focus_source: practice ? practice.source : null,
    ...gate,
    another_round: another,
    flagged_for_follow_up: !another && !gate.ready,
  });
  ctx.setGate({ ...gate, another });
}

// What the "Level done" card says and does after the gate
export function levelDoneGate(ctx, nav) {
  const gate = ctx.gate;
  if (gate && gate.another) {
    const skill = ctx.plan && ctx.plan.practice && SKILLS[ctx.plan.practice.skill];
    const missed = gate.sorted_right < gate.needed
      ? `You sorted ${gate.sorted_right} of ${gate.total} right`
      : 'Your sorting was good';
    const marks = gate.highlights_right < gate.caught ? ', but some highlights missed the giveaway' : '';
    return {
      note: `${missed}${marks}. Let's run one more batch together${skill ? ` - focusing on ${skill.about}` : ''}.`,
      nextLabel: 'Practice batch',
      onNext: () => {
        startPracticeRound(ctx.plan, 2);
        ctx.setRound(2);
        nav.goto('walkBackToLine', 'practice_round_2');
      },
    };
  }
  return { note: null, nextLabel: 'Next', onNext: ctx.onComplete };
}
