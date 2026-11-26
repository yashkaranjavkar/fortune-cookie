// Checks the fortune pool (written by tools/fortune-agent into generatedFortunes.json)
// against the game's own rules: `npx react-scripts test --watchAll=false generatedFortunes`.
import generated from './generatedFortunes.json';
import { FORTUNE_POOL } from './fortunePool';
import { checkPool, buildPartPlan } from '../utils/fortunePlan';
import { invalidRangeOf } from '../utils/fortuneGrading';
import { FORTUNE_TYPES, URL_ATTACKS, PART_BLUEPRINTS } from '../config/fortuneBlueprint';

test('the pool is exactly the generated fortunes', () => {
  expect(FORTUNE_POOL.length).toBe(generated.fortunes.length);
  FORTUNE_POOL.forEach(f => expect(f.id.startsWith('ag-')).toBe(true));
});

test('the pool passes checkPool', () => {
  expect(checkPool(FORTUNE_POOL)).toEqual([]);
});

test('every fortune has a known type and attack, and its website', () => {
  FORTUNE_POOL.forEach((f) => {
    expect(FORTUNE_TYPES[f.type]).toBeDefined();
    if (f.urlType === 'suspicious') expect(URL_ATTACKS[f.attack]).toBeDefined();
    expect(f.categories.length).toBeGreaterThan(0);
    expect(Array.isArray(f.countries)).toBe(true);
  });
});

// The part of a fake link the generator recorded is exactly what the Marking Bench
// expects the player to mark.
test('the Marking Bench marks exactly the suspicious part', () => {
  FORTUNE_POOL.filter(f => f.urlType === 'suspicious' && f.verdict === 'faulty').forEach((f) => {
    const range = invalidRangeOf(f.text, f);
    expect(range).not.toBeNull();
    expect(f.text.slice(range.start, range.end)).toBe(f.suspiciousPart);
  });
});

// Big enough: every part deals its pre-test, post-test and level without repeating a
// fortune (shortfalls lists any type that ran out)
test.each(Object.keys(PART_BLUEPRINTS))('%s deals without running short', (part) => {
  const plan = buildPartPlan(part, { interests: ['Entertainment', 'Technology'], country: 'IN' });
  expect(plan.shortfalls).toEqual([]);
});
