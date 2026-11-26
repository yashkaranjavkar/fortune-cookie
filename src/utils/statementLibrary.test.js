import { FORTUNE_POOL } from '../data/fortunePool';
import { buildPartPlan, checkPool } from './fortunePlan';
import { requestStatement, cardOf } from './statementLibrary';

const ids = (plan) => [...plan.pretest.flat(2), ...plan.posttest.flat(2), ...plan.level].map(f => f.id);

test('every fortune has a difficulty and the pool has no problems', () => {
  expect(checkPool()).toEqual([]);
  FORTUNE_POOL.forEach((f) => {
    expect([1, 2, 3]).toContain(f.difficulty);
    if (f.verdict === 'faulty') expect(['url', 'context']).toContain(f.giveaway);
    else expect(f.giveaway).toBeNull();
  });
});

test.each(['part1', 'part2'])('%s: every pre-test slot has a twin of the same type', (part) => {
  const plan = buildPartPlan(part, { interests: ['Technology'] });
  const pre = plan.pretest.flat(2);
  const post = plan.posttest.flat(2);
  expect(plan.twins).toHaveLength(pre.length);
  plan.twins.forEach((t) => {
    const a = pre.find(f => f.id === t.pre);
    const b = post.find(f => f.id === t.post);
    expect(b.type).toBe(a.type);
    expect(b.id).not.toBe(a.id);
  });
  // never repeats a fortune within the part
  expect(new Set(ids(plan)).size).toBe(ids(plan).length);
});

test('twins match familiarity exactly and difficulty almost always', () => {
  let pairs = 0; let fam = 0; let diff = 0;
  for (let i = 0; i < 20; i++) {
    const m = buildPartPlan('part2', { interests: ['Technology', 'Education'] }).twinMatch;
    pairs += m.pairs; fam += m.familiarity; diff += m.difficulty;
  }
  expect(fam).toBe(0);
  expect(diff / pairs).toBeLessThan(0.15);
});

test('a returning player is dealt fortunes they have not seen first', () => {
  const first = buildPartPlan('part2');
  const seen = Object.fromEntries(ids(first).map(id => [id, 1]));
  const second = buildPartPlan('part2', { seen });
  const repeats = ids(second).filter(id => seen[id]).length;
  // part 2 deals 38 of the 80 fortunes, so a second session can be almost all new
  expect(second.repeatsFromEarlier).toBe(repeats);
  expect(repeats).toBeLessThan(ids(second).length / 3);
});

test('requestStatement returns the closest unseen match for a card', () => {
  const pre = FORTUNE_POOL.find(f => f.type === 'sus_related' && f.difficulty === 3);
  const used = new Set([pre.id]);
  const { fortune, mismatches } = requestStatement(FORTUNE_POOL, cardOf(pre, false), { used });
  expect(fortune.type).toBe('sus_related');
  expect(fortune.id).not.toBe(pre.id);
  expect(fortune.difficulty).toBe(3);
  expect(mismatches).not.toContain('difficulty');
  expect(requestStatement(FORTUNE_POOL, { type: 'nonexistent' })).toBeNull();
});
