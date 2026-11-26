import { buildPartPlan, gradeBunch, recordTestResult, bunchAsk } from './fortunePlan';
import { zScore, pileCounts, skillsFrom, weakestSkill, compareTests } from './skillScoring';
import { getProfile, recordProfileTest, lastPretest } from './playerProfile';

// plays a whole tray test: judge(fortune) says whether the player thinks it's faulty
function play(plan, test, judge) {
  const rows = [];
  plan[test].flat().forEach((bunch, slot) => {
    const ask = bunchAsk(plan, slot);
    const picked = bunch.map((f, i) => ((ask === 'valid') !== judge(f) ? i : -1)).filter(i => i >= 0);
    rows.push(...gradeBunch(bunch, picked, ask));
  });
  return recordTestResult(plan, test, rows);
}

beforeEach(() => localStorage.clear());

test('zScore matches the normal table', () => {
  expect(zScore(0.5)).toBeCloseTo(0, 6);
  expect(zScore(0.975)).toBeCloseTo(1.96, 2);
  expect(zScore(0.01)).toBeCloseTo(-2.326, 2);
});

test('a perfect player scores high on every skill the part has', () => {
  const plan = buildPartPlan('part2');
  const result = play(plan, 'pretest', f => f.isPhishy);
  expect(result.balancedAccuracy).toBe(1);
  ['link', 'context', 'warnings'].forEach(k => expect(result.skills[k].skill).toBeGreaterThan(1.5));
});

test('part 1 has no warned fortunes, so no warnings skill', () => {
  const plan = buildPartPlan('part1');
  const result = play(plan, 'pretest', f => f.isPhishy);
  expect(result.skills.warnings.skill).toBeNull();
  expect(result.skills.link.skill).not.toBeNull();
  expect(result.skills.context.skill).not.toBeNull();
});

test('calling everything faulty reads as suspicious, everything valid as trusting', () => {
  const plan = buildPartPlan('part2');
  const sus = play(plan, 'pretest', () => true);
  const trust = play(plan, 'posttest', () => false);
  expect(sus.skills.link.lean_label).toBe('suspicious');
  expect(trust.skills.link.lean_label).toBe('trusting');
  // and neither shows real skill
  expect(Math.abs(sus.skills.link.skill)).toBeLessThan(0.6);
  expect(Math.abs(trust.skills.link.skill)).toBeLessThan(0.6);
});

test('a player fooled by warnings has warnings as the weakest skill', () => {
  const plan = buildPartPlan('part2');
  const result = play(plan, 'pretest', f => f.isPhishy || f.type === 'sus_warned');
  expect(weakestSkill(result.skills)).toBe('warnings');
});

test('the profile pools tests and the post-test compares with the pre-test', () => {
  const plan = buildPartPlan('part2');
  const pre = play(plan, 'pretest', () => false);
  recordProfileTest('E123', { part: 'part2', test: 'pretest', piles: pre.piles, skills: pre.skills, balancedAccuracy: pre.balancedAccuracy });
  const post = play(plan, 'posttest', f => f.isPhishy);
  const profile = recordProfileTest('E123', { part: 'part2', test: 'posttest', piles: post.piles, skills: post.skills, balancedAccuracy: post.balancedAccuracy });

  expect(profile.tests).toHaveLength(2);
  expect(profile.piles.A.n).toBe(pre.piles.A.n + post.piles.A.n);
  expect(lastPretest('E123', 'part2').balanced_accuracy).toBe(pre.balancedAccuracy);
  // other players are kept apart
  expect(getProfile('E999').tests).toHaveLength(0);

  const cmp = compareTests(pre, post);
  expect(cmp.skill_change.link).toBeGreaterThan(1);
  expect(cmp.normalised_gain).toBe(1);
});

test('sus_unrelated fortunes are in no pile', () => {
  const rows = [{ type: 'sus_unrelated', ask: 'faulty', selected: true }];
  const piles = pileCounts(rows);
  expect(Object.values(piles).every(p => p.n === 0)).toBe(true);
  expect(skillsFrom(piles).link.skill).toBeNull();
});
