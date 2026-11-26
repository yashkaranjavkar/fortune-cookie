import { addPiles, skillsFrom, weakestSkill } from './skillScoring';

// THE PLAYER PROFILE (framework module M2 + the profile store) - what the game knows
// about each player, kept in the browser between visits, per player (Employee ID), so
// on a shared machine every player has their own.
//
//   exposure   the categories they use the internet for (their `interests`), which
//              decide which websites are familiar to them
//   piles      every tray test's answers, pooled pile by pile (skillScoring.js) - the
//              more tests, the surer the skill scores get
//   skills     link / context / warnings, each a skill score + lean, worked out from the
//              pooled piles
//   weakest    the skill most in need of practice
//   tests      each test on its own: part, pre/post, when, its piles and scores
//   seen       { fortune id: times dealt } - so a later session deals new fortunes
//   followUp   { part: { skill, rounds, at } } - parts whose practice left the player
//              not yet ready, for a follow-up check-in
//
// Only counts and scores are kept - never what the player typed.

const KEY = 'fortunery-profiles';
const MAX_TESTS_KEPT = 50;

const readAll = () => {
  try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
};
const writeAll = (all) => {
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage unavailable */ }
};
const who = (player) => player || 'unknown';

function withScores(saved) {
  const piles = saved.piles || addPiles();
  const skills = skillsFrom(piles);
  return { ...saved, piles, skills, weakest: weakestSkill(skills) };
}

// The player's profile (an empty one for a new player)
export function getProfile(player) {
  const saved = readAll()[who(player)] || { player: player || null, interests: [], tests: [] };
  return withScores(saved);
}

// Adds a finished tray test to the player's profile and returns the updated profile.
//   entry: { part, test: 'pretest' | 'posttest', piles, skills, balancedAccuracy, interests }
export function recordProfileTest(player, entry) {
  const all = readAll();
  const saved = all[who(player)] || { player: player || null, interests: [], tests: [] };
  const test = {
    part: entry.part || null,
    test: entry.test,
    at: new Date().toISOString(),
    piles: entry.piles,
    skills: entry.skills,
    balanced_accuracy: entry.balancedAccuracy,
  };
  const updated = {
    ...saved,
    interests: entry.interests && entry.interests.length ? entry.interests : saved.interests,
    piles: addPiles(saved.piles, entry.piles),
    tests: [...(saved.tests || []), test].slice(-MAX_TESTS_KEPT),
    updatedAt: test.at,
  };
  all[who(player)] = updated;
  writeAll(all);
  return withScores(updated);
}

// Notes the fortunes a player has been dealt ({ id: times seen }), so their next
// session deals them different ones (fortunePlan.js buildPartPlan `seen`)
export function recordSeen(player, ids) {
  const all = readAll();
  const saved = all[who(player)] || { player: player || null, interests: [], tests: [] };
  const seen = { ...(saved.seen || {}) };
  ids.forEach((id) => { seen[id] = (seen[id] || 0) + 1; });
  all[who(player)] = { ...saved, seen };
  writeAll(all);
}

// Notes a part's practice outcome. A player still not ready after the last round is
// FLAGGED for a follow-up on that skill (framework M8, Phase 5); a later ready round
// of the same part clears the flag.
//   outcome: { part, skill, rounds, ready }
export function recordPractice(player, outcome) {
  const all = readAll();
  const saved = all[who(player)] || { player: player || null, interests: [], tests: [] };
  const flags = { ...(saved.followUp || {}) };
  if (outcome.ready) delete flags[outcome.part];
  else flags[outcome.part] = { skill: outcome.skill || null, rounds: outcome.rounds, at: new Date().toISOString() };
  all[who(player)] = { ...saved, followUp: flags };
  writeAll(all);
  return flags;
}

// The player's most recent pre-test of a part (to compare a post-test with when this
// attempt skipped the pre-test - a replay), or null
export function lastPretest(player, part) {
  const saved = readAll()[who(player)];
  const tests = (saved && saved.tests) || [];
  for (let i = tests.length - 1; i >= 0; i--) {
    if (tests[i].test === 'pretest' && tests[i].part === part) return tests[i];
  }
  return null;
}
