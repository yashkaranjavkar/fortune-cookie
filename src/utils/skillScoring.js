// SKILL SCORING (framework module M5) - turns a test's graded answers into three
// separate skills, each with a SKILL score (how well the player tells the two kinds
// apart) and a LEAN (which way they tip when unsure).
//
// Every fortune lands in one of four PILES by its type:
//
//   pile  type             verdict
//   ----  ---------------  -------
//   A     legit_related    valid
//   B     sus_related      faulty
//   C     legit_unrelated  faulty
//   D     sus_warned       valid
//
// (sus_unrelated - faulty for two reasons at once - is in no pile: it can't show which
// of the two the player noticed. It still counts towards balanced accuracy.)
//
// Each skill compares a faulty pile with a valid pile that differs from it in ONE way:
//
//   skill     faulty pile   valid pile   what differs
//   --------  -----------   ----------   ------------------------------------------
//   link      B             A            the URL is a fake of the website
//   context   C             A            the text isn't about the website
//   warnings  B             D            the fake URL comes with a warning about it
//
// For each skill (signal detection theory):
//   catch rate        H = share of the faulty pile the player judged faulty
//   false-alarm rate  F = share of the valid pile the player judged faulty
// both with the +0.5 correction ((count + 0.5) / (n + 1)), so a perfect or empty
// score never becomes infinite. Then
//   skill = z(H) - z(F)            (d') 0 = can't tell them apart, ~1.5+ = good
//   lean  = -(z(H) + z(F)) / 2     (c)  above 0 = trusting (calls things valid),
//                                       below 0 = suspicious (calls things faulty)
//
// "Judged faulty" comes from what the bunch asked: in a "pick the faulty" bunch a
// picked fortune was judged faulty; in a "pick the valid" bunch an unpicked one was.

export const PILES = {
  legit_related: 'A',
  sus_related: 'B',
  legit_unrelated: 'C',
  sus_warned: 'D',
};

export const SKILLS = {
  link: { label: 'Link', faultyPile: 'B', validPile: 'A', about: 'spotting a fake URL' },
  context: { label: 'Context', faultyPile: 'C', validPile: 'A', about: 'spotting text that isn\'t about the website' },
  warnings: { label: 'Warnings', faultyPile: 'B', validPile: 'D', about: 'trusting a fake URL that comes with a warning' },
};

// how far the lean must be from 0 before it's named
const LEAN_BAND = 0.25;
// below this skill score the skill counts as not yet learned (for picking the weakest)
export const SKILL_READY = 1.0;

// the inverse of the standard normal distribution (Acklam's approximation, error < 1e-9)
export function zScore(p) {
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const low = 0.02425;
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - low) return -zScore(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

// whether a graded row (fortunePlan.js gradeBunch) was judged faulty by the player
export const judgedFaulty = (row) => (row.ask === 'valid' ? !row.selected : row.selected);

// How many fortunes of each pile a test had, and how many of them were judged faulty:
// { A: { n, faulty }, B: {...}, C: {...}, D: {...} }. These counts are what the player's
// profile pools across tests and sessions.
export function pileCounts(rows) {
  const piles = { A: { n: 0, faulty: 0 }, B: { n: 0, faulty: 0 }, C: { n: 0, faulty: 0 }, D: { n: 0, faulty: 0 } };
  rows.forEach((row) => {
    const pile = PILES[row.type];
    if (!pile) return;
    piles[pile].n += 1;
    if (judgedFaulty(row)) piles[pile].faulty += 1;
  });
  return piles;
}

// adds pile counts together (pooling tests)
export function addPiles(...all) {
  const out = { A: { n: 0, faulty: 0 }, B: { n: 0, faulty: 0 }, C: { n: 0, faulty: 0 }, D: { n: 0, faulty: 0 } };
  all.filter(Boolean).forEach((piles) => Object.keys(out).forEach((k) => {
    if (!piles[k]) return;
    out[k].n += piles[k].n || 0;
    out[k].faulty += piles[k].faulty || 0;
  }));
  return out;
}

const round = (x) => (x === null ? null : Math.round(x * 1000) / 1000);
const leanLabel = (lean) => (lean === null ? null : lean > LEAN_BAND ? 'trusting' : lean < -LEAN_BAND ? 'suspicious' : 'balanced');

// One skill from pile counts. null fields when the test had none of one of its piles
// (Part 1 has no warned fortunes, so no warnings skill).
export function skillFrom(piles, skillKey) {
  const { faultyPile, validPile } = SKILLS[skillKey];
  const sig = piles[faultyPile];
  const noise = piles[validPile];
  const base = { faulty_n: sig.n, valid_n: noise.n };
  if (!sig.n || !noise.n) return { ...base, catch_rate: null, false_alarm_rate: null, skill: null, lean: null, lean_label: null };
  const H = (sig.faulty + 0.5) / (sig.n + 1);
  const F = (noise.faulty + 0.5) / (noise.n + 1);
  const zH = zScore(H);
  const zF = zScore(F);
  const lean = -(zH + zF) / 2;
  return {
    ...base,
    catch_rate: round(H),
    false_alarm_rate: round(F),
    skill: round(zH - zF),
    lean: round(lean),
    lean_label: leanLabel(lean),
  };
}

// All three skills from pile counts: { link: {...}, context: {...}, warnings: {...} }
export function skillsFrom(piles) {
  return Object.fromEntries(Object.keys(SKILLS).map(k => [k, skillFrom(piles, k)]));
}

// The skill most in need of practice: the lowest-scoring one with data, or null when
// none has any. (Framework M6 builds Level 1 around it.)
export function weakestSkill(skills) {
  const scored = Object.entries(skills).filter(([, s]) => s && s.skill !== null);
  if (!scored.length) return null;
  return scored.sort((x, y) => x[1].skill - y[1].skill)[0][0];
}

// How a post-test compares with its pre-test: the change in each skill, and the
// normalised gain in balanced accuracy - the share of the room to improve that was
// actually gained ((post - pre) / (1 - pre)); null when the pre-test was already perfect.
export function compareTests(pre, post) {
  if (!pre || !post) return null;
  const change = Object.fromEntries(Object.keys(SKILLS).map((k) => {
    const a = pre.skills && pre.skills[k];
    const b = post.skills && post.skills[k];
    return [k, a && b && a.skill !== null && b.skill !== null ? round(b.skill - a.skill) : null];
  }));
  const gain = pre.balancedAccuracy < 1 ? round((post.balancedAccuracy - pre.balancedAccuracy) / (1 - pre.balancedAccuracy)) : null;
  return { skill_change: change, normalised_gain: gain };
}
