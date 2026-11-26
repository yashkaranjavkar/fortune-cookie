import { buildPartPlan, recordTestResult, gradeBunch, bunchAsk } from './fortunePlan';
import { startPracticeRound, finishPracticeRound, practiceGate, practiceFocus, partSkills } from './practice';
import { getProfile } from './playerProfile';

beforeEach(() => localStorage.clear());

// plays the pre-test: judge(fortune) says whether the player thinks it's faulty
function pretest(plan, judge) {
  const rows = [];
  plan.pretest.flat().forEach((bunch, slot) => {
    const ask = bunchAsk(plan, slot);
    rows.push(...gradeBunch(bunch, bunch.map((f, i) => ((ask === 'valid') !== judge(f) ? i : -1)).filter(i => i >= 0), ask));
  });
  return recordTestResult(plan, 'pretest', rows);
}

// a practice round played: sort right or wrong, highlight the giveaway or not
function played(fortunes, { sortRight = true, highlight = true } = {}) {
  const faulty = fortunes.filter(f => (sortRight ? f.isPhishy : !f.isPhishy));
  const approved = fortunes.filter(f => !faulty.includes(f));
  const markedFortunes = faulty.map(f => ({
    fullText: f.text, isPhishy: f.isPhishy, invalidPart: f.invalidPart,
    markedText: f.isPhishy && highlight ? f.invalidPart : null, markedStart: null,
  }));
  return { markedFortunes, approvedItems: approved, total: fortunes.length };
}

test('part 1 practises link and context only; part 2 all three', () => {
  expect(partSkills('part1')).toEqual(['link', 'context']);
  expect(partSkills('part2')).toEqual(['link', 'context', 'warnings']);
});

test('round 1 is dealt around the weakest skill from the pre-test', () => {
  const plan = buildPartPlan('part2');
  plan.player = 'E1';
  // fooled by every warning: warnings is the weakest
  pretest(plan, f => f.isPhishy || f.type === 'sus_warned');
  expect(practiceFocus(plan, null).skill).toBe('warnings');
  const practice = startPracticeRound(plan, 1);
  expect(practice.skill).toBe('warnings');
  expect(plan.level).toHaveLength(6);
  expect(plan.level.filter(f => f.type === 'sus_warned')).toHaveLength(2);
  expect(plan.level.filter(f => !f.isPhishy)).toHaveLength(3);
  // none of the tests' fortunes, no website twice, and no hints in round 1
  const testIds = new Set([...plan.pretest.flat(2), ...plan.posttest.flat(2)].map(f => f.id));
  plan.level.forEach(f => expect(testIds.has(f.id)).toBe(false));
  expect(new Set(plan.level.map(f => f.domain)).size).toBe(6);
  expect(plan.level.every(f => !f.hint)).toBe(true);
});

test('part 1 keeps 2 valid and 3 faulty whatever the focus', () => {
  const plan = buildPartPlan('part1');
  pretest(plan, f => f.isPhishy && f.type !== 'legit_unrelated'); // misses context
  startPracticeRound(plan, 1);
  expect(plan.practice.skill).toBe('context');
  expect(plan.level.filter(f => !f.isPhishy)).toHaveLength(2);
  expect(plan.level.filter(f => f.isPhishy)).toHaveLength(3);
  expect(plan.level.filter(f => f.type === 'legit_unrelated')).toHaveLength(2);
});

test('the gate needs 4 of 5 sorted right and every caught giveaway highlighted', () => {
  const plan = buildPartPlan('part1');
  startPracticeRound(plan, 1);
  expect(practiceGate(played(plan.level)).ready).toBe(true);
  expect(practiceGate(played(plan.level, { highlight: false })).ready).toBe(false);
  expect(practiceGate(played(plan.level, { sortRight: false })).ready).toBe(false);
  // one valid fortune sent to Faulty: 4 of 5 - still ready
  const one = played(plan.level);
  const valid = one.approvedItems.pop();
  one.markedFortunes.push({ fullText: valid.text, isPhishy: false, invalidPart: null, markedText: null });
  const gate = practiceGate(one);
  expect(gate.sorted_right).toBe(4);
  expect(gate.ready).toBe(true);
});

test('not ready: one hinted round with new fortunes, then flagged - never a third', () => {
  const plan = buildPartPlan('part1');
  plan.player = 'E2';
  pretest(plan, () => false);
  startPracticeRound(plan, 1);
  const first = plan.level.map(f => f.id);
  const r1 = finishPracticeRound(plan, practiceGate(played(plan.level, { sortRight: false })));
  expect(r1.another).toBe(true);

  startPracticeRound(plan, 2);
  plan.level.forEach(f => expect(first).not.toContain(f.id));
  expect(plan.level.map(f => f.hint && f.hint.kind)).toEqual(['example', 'nudge', 'nudge', null, null]);
  expect(plan.level[0].hint.text).toMatch(/^Worked example - (VALID|FAULTY)/);

  const r2 = finishPracticeRound(plan, practiceGate(played(plan.level, { sortRight: false })));
  expect(r2.another).toBe(false);
  expect(getProfile('E2').followUp.part1.rounds).toBe(2);
});

test('ready in round 1: no second round, and an old follow-up flag is cleared', () => {
  const plan = buildPartPlan('part1');
  plan.player = 'E3';
  startPracticeRound(plan, 1);
  finishPracticeRound(plan, { ready: false, sorted_right: 0, needed: 4, total: 5, highlights_right: 0, caught: 0 });
  startPracticeRound(plan, 2);
  finishPracticeRound(plan, { ready: false, sorted_right: 0, needed: 4, total: 5, highlights_right: 0, caught: 0 });
  expect(getProfile('E3').followUp.part1).toBeTruthy();

  const again = buildPartPlan('part1');
  again.player = 'E3';
  startPracticeRound(again, 1);
  expect(finishPracticeRound(again, practiceGate(played(again.level))).another).toBe(false);
  expect(getProfile('E3').followUp.part1).toBeUndefined();
});
