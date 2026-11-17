import { GAME_PARTS, UNLOCK_ALL_PARTS } from '../config/gameFlow';

// The player's progress through the parts of the game, kept in the browser between
// visits: which parts they've finished (and how well they did in each part's final
// trays, which can unlock the next part), plus the country they gave, so a later part
// played on another day keeps the same currency.
const KEY = 'fortunery-progress';

export function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === 'object') return { completed: {}, ...saved };
  } catch (e) { /* nothing saved, or storage unavailable */ }
  return { completed: {}, region: '' };
}

function save(progress) {
  try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* storage unavailable */ }
  return progress;
}

export function rememberRegion(progress, region) {
  return save({ ...progress, region });
}

// The categories picked on "What do you use the internet for most?" - a later part
// played on another day still deals its fortunes around them
export function rememberInterests(progress, interests) {
  return save({ ...progress, interests });
}

// The last player's Employee ID (from Part 1's details form) - Part 2 has no form, so
// this is who it's played by
export function rememberPlayer(progress, employeeId) {
  return save({ ...progress, employeeId });
}

// Which parts' pre-test each PLAYER (Employee ID) has already finished, and how many
// times each player has started each part. Per player, not per browser: playtests share
// machines, and a browser-wide record treated every player after the first as a replay.
// Kept under their own keys (not in the progress object App holds and re-saves) so
// nothing overwrites them. A player who plays a part again - replayed after missing the
// unlock, or restarted after a reload - skips its pre-test: a second "before" measure
// from the same person would no longer be a before. Nothing else is skipped: the story
// and the details form always play. The attempt number goes out with the analytics.
const PRETEST_KEY = 'fortunery-pretest-by-player';
const ATTEMPTS_KEY = 'fortunery-attempts-by-player';
const OLD_KEYS = ['fortunery-pretest-taken', 'fortunery-attempts']; // the per-browser records
const readJSON = (key) => {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
};
const writeJSON = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
};
const slot = (partKey, player) => `${partKey}|${player || 'unknown'}`;
export function hasTakenPretest(partKey, player) {
  return Boolean(player) && Boolean(readJSON(PRETEST_KEY)[slot(partKey, player)]);
}
export function markPretestTaken(partKey, player) {
  if (!player) return; // nobody to remember it for
  writeJSON(PRETEST_KEY, { ...readJSON(PRETEST_KEY), [slot(partKey, player)]: true });
}
// counts this player's start of the part and returns its number (1 = the first time)
export function startAttempt(partKey, player) {
  const attempts = readJSON(ATTEMPTS_KEY);
  const n = (attempts[slot(partKey, player)] || 0) + 1;
  writeJSON(ATTEMPTS_KEY, { ...attempts, [slot(partKey, player)]: n });
  return n;
}

// Parts are no longer picked up half-way after a reload - every Play starts the part
// from the beginning. Older builds saved a half-finished part under this key; App
// clears it on load so it can't linger in players' browsers.
const RESUME_KEY = 'fortunery-resume';
export function clearResume() {
  try {
    localStorage.removeItem(RESUME_KEY);
    // and the old per-browser pre-test/attempt records, which mistook new players for replays
    OLD_KEYS.forEach(k => localStorage.removeItem(k));
  } catch (e) { /* storage unavailable */ }
}

// posttestAccuracy: the part's final-trays score (0-1) - the chance-proof balanced
// accuracy (fortunePlan.js balancedAccuracy), where guessing scores 0.5
export function markPartComplete(progress, partKey, posttestAccuracy) {
  const best = progress.completed[partKey];
  const keep = best && best.posttestAccuracy > posttestAccuracy ? best.posttestAccuracy : posttestAccuracy;
  return save({
    ...progress,
    completed: { ...progress.completed, [partKey]: { posttestAccuracy: keep, at: new Date().toISOString() } },
  });
}

// Whether a part can be played: the first part always; later ones once their unlock
// rule is met (or always, while UNLOCK_ALL_PARTS is on for testing)
export function isPartUnlocked(partKey, progress) {
  const part = GAME_PARTS[partKey];
  if (!part) return false;
  if (UNLOCK_ALL_PARTS || !part.unlock) return true;
  const done = progress.completed[part.unlock.after];
  return Boolean(done && done.posttestAccuracy >= (part.unlock.minPosttestAccuracy || 0));
}

