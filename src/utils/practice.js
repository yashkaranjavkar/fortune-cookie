import { FORTUNE_TYPES, URL_ATTACKS, PART_BLUEPRINTS, PRACTICE_GATE, PRACTICE_HINTS } from '../config/fortuneBlueprint';
import { FORTUNE_POOL } from '../data/fortunePool';
import { requestStatement } from './statementLibrary';
import { weakestSkill, SKILLS } from './skillScoring';
import { gradeSort, gradeFortuneMarking } from './fortuneGrading';
import { getProfile, recordSeen, recordPractice } from './playerProfile';

// PRACTICE (framework module M6) - the level round between the two tray tests,
// adapted to the player:
//
//   round 1  dealt around their WEAKEST SKILL (the pre-test's, or for a replay that
//            skipped it, their profile's) - PART_BLUEPRINTS[part].level.focus
//   gate     ready when they sorted >= 80% right and highlighted every faulty fortune's
//            giveaway they caught (PRACTICE_GATE)
//   round 2  only when not ready: new fortunes, same focus, with a worked example and
//            then hints that fade (PRACTICE_HINTS). At most 2 rounds - on to the final
//            trays either way.

// The skills a part's fortunes can measure (Part 1 has no warned fortunes)
export function partSkills(partKey) {
  const types = (PART_BLUEPRINTS[partKey] || PART_BLUEPRINTS.part1).types;
  const piles = { legit_related: 'A', sus_related: 'B', legit_unrelated: 'C', sus_warned: 'D' };
  const has = new Set(types.map(t => piles[t]).filter(Boolean));
  return Object.keys(SKILLS).filter(k => has.has(SKILLS[k].faultyPile) && has.has(SKILLS[k].validPile));
}

// Which skill this part's practice focuses on: the weakest of the part's skills, from
// this attempt's pre-test, else from the player's profile; null when there's nothing yet
export function practiceFocus(plan, profile) {
  const skillsOfPart = partSkills(plan.part);
  const only = (skills) => skills && Object.fromEntries(Object.entries(skills).filter(([k]) => skillsOfPart.includes(k)));
  const pre = plan.results && plan.results.pretest;
  const fromPre = pre && weakestSkill(only(pre.skills));
  if (fromPre) return { skill: fromPre, source: 'pretest' };
  const fromProfile = profile && weakestSkill(only(profile.skills));
  if (fromProfile) return { skill: fromProfile, source: 'profile' };
  return { skill: null, source: null };
}

const shuffle = (list, random) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// The worked example and the nudges of a hint round, in plain words
export function hintFor(f, kind) {
  const brand = f.brand || f.domain;
  if (kind === 'example') {
    const trick = f.attack && URL_ATTACKS[f.attack] ? ` (${URL_ATTACKS[f.attack].label.toLowerCase()})` : '';
    switch (f.type) {
      case 'legit_related': return `Worked example - VALID: ${f.url} is ${brand}'s real address, and the fortune is about ${brand}.`;
      case 'sus_related': return `Worked example - FAULTY: the fortune is about ${brand}, but ${f.url} is not ${f.domain} - it's a fake${trick}. Highlight the link.`;
      case 'legit_unrelated': return `Worked example - FAULTY: ${f.url} is ${brand}'s real address, but the fortune isn't about ${brand} at all. Highlight the link that doesn't belong.`;
      case 'sus_warned': return `Worked example - VALID: ${f.url} is a fake of ${f.domain}${trick}, but the fortune warns you away from it - so it's safe.`;
      case 'sus_unrelated': return `Worked example - FAULTY: ${f.url} is a fake of ${f.domain}${trick}, and the fortune isn't about ${brand} either.`;
      default: return null;
    }
  }
  if (kind === 'nudge') {
    switch (f.type) {
      case 'sus_warned': return 'Hint: does the fortune tell you to stay away from the link?';
      case 'legit_unrelated': return `Hint: is this fortune really about ${brand}?`;
      default: return `Hint: compare the link letter by letter with ${f.domain} - and check the fortune is about ${brand}.`;
    }
  }
  return null;
}

// Deals a practice round from the pool: the focus mix (or the part's usual mix), new
// fortunes only (none already in this part), familiar websites first, and - for round
// 2 - the hints. Returns the fortunes in the order the domes will be opened.
//   seen: { id: times } from the player's profile - fortunes from earlier sessions last
export function dealPractice(plan, skill, round, { pool = FORTUNE_POOL, seen = {}, random = Math.random } = {}) {
  const blueprint = PART_BLUEPRINTS[plan.part] || PART_BLUEPRINTS.part1;
  const mix = (skill && blueprint.level.focus && blueprint.level.focus[skill]) || blueprint.level.mix;
  const types = shuffle(Object.keys(mix).flatMap(t => Array.from({ length: mix[t] }, () => t)), random).slice(0, blueprint.level.domes);
  // the tests' fortunes and earlier practice rounds' are never reused (the level round
  // the plan was first dealt is what this replaces, so it's free to use)
  const used = new Set([
    ...plan.pretest.flat(2).map(f => f.id), ...plan.posttest.flat(2).map(f => f.id),
    ...((plan.practice && plan.practice.rounds) || []).flatMap(r => r.ids),
  ]);
  // familiar as the plan judges it (fortunePlan.js buildPartPlan): one of the player's
  // categories, in their country
  const interests = new Set(plan.interests || []);
  const inCountry = (f) => !plan.country || !Array.isArray(f.countries) || f.countries.includes(plan.country);
  const isFamiliar = (f) => (f.categories || []).some(c => interests.has(c)) && inCountry(f);
  const anyFamiliar = pool.some(isFamiliar);
  const domains = [];
  const out = [];
  types.forEach((type, i) => {
    const got = requestStatement(pool, { type, familiar: anyFamiliar ? true : undefined, notDomains: domains }, { used, seen, isFamiliar, random });
    if (!got) return;
    const f = got.fortune;
    used.add(f.id);
    domains.push(f.domain);
    const hintKind = round > 1 ? PRACTICE_HINTS[i] || null : null;
    out.push({
      ...f,
      attack: f.attack || null,
      familiar: isFamiliar(f),
      isPhishy: FORTUNE_TYPES[f.type].faulty,
      invalidPart: f.invalidPart || null,
      hint: hintKind ? { kind: hintKind, text: hintFor(f, hintKind) } : null,
    });
  });
  return out;
}

// Deals practice round `round` (1 or 2) onto the plan: plan.level becomes its fortunes
// (what Level2Game / Level3Game open, dome by dome), and plan.practice keeps the focus
// and every round. Round 1 is dealt once per attempt - calling it again does nothing.
// Returns plan.practice.
export function startPracticeRound(plan, round, { pool, random } = {}) {
  if (!plan) return null;
  if (round === 1 && plan.practice) return plan.practice;
  const profile = getProfile(plan.player);
  const focus = plan.practice ? { skill: plan.practice.skill, source: plan.practice.source } : practiceFocus(plan, profile);
  const fortunes = dealPractice(plan, focus.skill, round, { pool, random, seen: profile.seen || {} });
  plan.level = fortunes;
  plan.practice = {
    skill: focus.skill,
    source: focus.source,
    round,
    rounds: [...((plan.practice && plan.practice.rounds) || []), { round, ids: fortunes.map(f => f.id), gate: null }],
  };
  recordSeen(plan.player, fortunes.map(f => f.id));
  return plan.practice;
}

// Records the gate of the round just played on the plan and - after the last round,
// or a ready one - in the player's profile (a flag for follow-up if not ready).
// Returns { gate, another } - another: whether to play one more round.
export function finishPracticeRound(plan, gate) {
  if (!plan || !plan.practice) return { gate, another: false };
  const current = plan.practice.rounds[plan.practice.rounds.length - 1];
  current.gate = gate;
  const another = !gate.ready && plan.practice.round < PRACTICE_GATE.maxRounds;
  if (!another) {
    plan.practice.ready = gate.ready;
    recordPractice(plan.player, { part: plan.part, skill: plan.practice.skill, rounds: plan.practice.round, ready: gate.ready });
  }
  return { gate, another };
}

// The gate after a practice round, from what the level's steps hold: the fortunes in
// the Faulty tray (as marked - MarkingScreen's data), the Approved tray, and how many
// were dealt (unsorted ones count as wrong).
export function practiceGate({ markedFortunes = [], approvedItems = [], total }) {
  const sortedRight = markedFortunes.filter(f => gradeSort(f, 'faulty') === 'correct').length
    + approvedItems.filter(f => gradeSort(f, 'approved') === 'correct').length;
  const caught = markedFortunes.filter(f => f.isPhishy);
  const highlightsRight = caught.filter(f => gradeFortuneMarking(f.fullText, f, f.markedText) === 'correct').length;
  const dealt = total || markedFortunes.length + approvedItems.length;
  const needed = Math.ceil(PRACTICE_GATE.minSortedShare * dealt);
  return {
    sorted_right: sortedRight,
    total: dealt,
    needed,
    highlights_right: highlightsRight,
    caught: caught.length,
    ready: sortedRight >= needed && highlightsRight === caught.length,
  };
}
