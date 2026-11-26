// THE STATEMENT LIBRARY (framework module M3) - how the rest of the game asks the pool
// for a fortune. Every fortune in src/data/fortunePool.js carries its labels:
//
//   type        which of the fortune types it is (fortuneBlueprint.js)
//   attack      the trick its fake URL uses (null for a real URL)
//   domain      its website, and so its brand and categories
//   difficulty  1 (easy) - 3 (hard)
//   giveaway    where the giveaway is: 'url', 'context' or null
//
// A module describes what it needs as a REQUEST CARD and gets back the closest fortune
// the player hasn't seen:
//
//   card = { type, attack?, familiar?, difficulty?, notDomains? }
//
// `type` must match. The rest are matched as closely as the pool allows, most important
// first: familiarity, then attack, then difficulty. A fortune already used in this part
// is never handed out while another of the type is left; one the player saw in an
// earlier session is handed out only when nothing unseen fits as well.

// What a card asks for, from a fortune it should match (a post-test twin's card is its
// pre-test fortune's)
export function cardOf(fortune, familiar) {
  return {
    type: fortune.type,
    attack: fortune.attack || null,
    familiar: familiar === undefined ? Boolean(fortune.familiar) : familiar,
    difficulty: fortune.difficulty || null,
  };
}

// The ways a fortune differs from a card: a list of 'familiarity' / 'attack' /
// 'difficulty' (empty = a perfect match). Type is assumed to match.
export function cardMismatches(fortune, card, isFamiliar) {
  const out = [];
  if (card.familiar !== undefined && card.familiar !== null && Boolean(isFamiliar(fortune)) !== card.familiar) out.push('familiarity');
  if (card.attack !== undefined && (fortune.attack || null) !== (card.attack || null)) out.push('attack');
  if (card.difficulty && fortune.difficulty && fortune.difficulty !== card.difficulty) out.push('difficulty');
  return out;
}

// How far a fortune is from a card, as a cost - kept below a repeated website in the
// same bunch (1000, fortunePlan.js) and above spreading websites over a test (100)
export const MISMATCH_COST = { familiarity: 400, attack: 200, difficulty: 150 };
export function cardCost(fortune, card, isFamiliar) {
  return cardMismatches(fortune, card, isFamiliar).reduce((sum, m) => sum + MISMATCH_COST[m], 0);
}

// How much showing a fortune again costs, by how many times the player has seen it in
// earlier sessions - more than a familiar website is worth (20), so a new fortune wins
// over a familiar one already seen
export const SEEN_COST = 25;

// The best unseen match for a card, on its own (outside a deal - for practice rounds and
// follow-up check-ins):
//   options: { used: Set of ids already shown this part, seen: { id: times seen before },
//              isFamiliar: (fortune) => boolean, random }
// Returns { fortune, mismatches } or null when the pool has nothing of the card's type.
export function requestStatement(pool, card, { used = new Set(), seen = {}, isFamiliar = () => false, random = Math.random } = {}) {
  let options = pool.filter(f => f.type === card.type && !used.has(f.id));
  if (!options.length) options = pool.filter(f => f.type === card.type);
  if (!options.length) return null;
  const notDomains = new Set(card.notDomains || []);
  const cost = (f) => cardCost(f, card, isFamiliar)
    + (notDomains.has(f.domain) ? 1000 : 0)
    + SEEN_COST * (seen[f.id] || 0)
    + random() * 0.9;
  const fortune = options.map(f => ({ f, c: cost(f) })).sort((x, y) => x.c - y.c)[0].f;
  return { fortune, mismatches: cardMismatches(fortune, card, isFamiliar) };
}
