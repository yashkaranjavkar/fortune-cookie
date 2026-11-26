import generated from './generatedFortunes.json';

// THE FORTUNE POOL - every fortune the tests and levels can deal.
// src/config/fortuneBlueprint.js decides how many of each kind a part uses, and
// src/utils/fortunePlan.js deals them out (never repeating a fortune within a part, so
// a part's pre-test and post-test always show different fortunes).
//
// Every fortune is made by the fortune generator (tools/fortune-agent - see its README),
// following the Fortune template: a website from Cloudflare Radar's top 100, its
// categories and countries, a real or spoofed link (DNSTwist), and the sentence.
// It writes src/data/generatedFortunes.json; to change the pool, re-run the generator
// rather than editing that file.
//
// HOW MANY ARE NEEDED: each test holds 16 fortunes, and a part deals a pre-test, a
// post-test and a level round without repeating a fortune - 37 or 38 in all. A type
// needs (its share of a test x 2) + 2 fortunes, and a test shows every website once
// when there are at least 16 websites. If the pool runs short the game still works,
// but repeats fortunes and says so in the browser console and in analytics.

// The websites in the pool: a display name, the broad categories (the options of the
// "What do you use the internet for most?" screen - src/data/dailyCategories.js) and
// the countries whose top-100 list each one is in. A website is FAMILIAR to a player
// who picked one of its categories, in one of its countries.
export const FORTUNE_DOMAINS = generated.sites;

// How hard a fortune is to judge, 1 (easy) to 3 (hard) - a library label (framework
// M3), used to deal a post-test fortune as hard as the pre-test one it replaces.
// Worked out from its type and, for a fake URL, how close the fake is to the real one;
// a generated entry can carry its own `difficulty` (1, 2 or 3) instead.
//   valid, real URL, text about the site (legit_related)        1
//   faulty for two reasons at once (sus_unrelated)               1
//   real URL, text about something else (legit_unrelated)        2 - must read the text
//   valid despite a fake URL, because it warns (sus_warned)      2
//   fake URL, text about the site (sus_related) - by the fake:
//     ip_address, combosquatting (extra words, easy to see)      1
//     tld_swap, subdomain_spoof, userinfo_path (the right name,
//       in the wrong place)                                      2
//     typosquatting, homoglyph (one letter off)                  3
const ATTACK_DIFFICULTY = { ip_address: 1, combosquatting: 1, tld_swap: 2, subdomain_spoof: 2, userinfo_path: 2, typosquatting: 3, homoglyph: 3 };
const TYPE_DIFFICULTY = { legit_related: 1, sus_unrelated: 1, legit_unrelated: 2, sus_warned: 2 };
export function difficultyOf(type, attack) {
  if (type === 'sus_related') return ATTACK_DIFFICULTY[attack] || 2;
  return TYPE_DIFFICULTY[type] || 2;
}

// Where the giveaway is - what gives a faulty fortune away (framework M3 label):
//   'url'      the link is a fake (sus_related, sus_unrelated)
//   'context'  the link is real but has no business in that sentence (legit_unrelated)
//   null       nothing - the fortune is valid
const GIVEAWAY = { sus_related: 'url', sus_unrelated: 'url', legit_unrelated: 'context' };

// One fortune object per entry:
//   { id, type, domain, brand, categories, countries, textType, urlType, verdict,
//     attack, url, text, invalidPart, suspiciousPart, difficulty, giveaway, ... }
// id is `ag-<website>-<type>-<hash>` - analytics records it, and a re-run that makes
// the same link and sentence keeps it. invalidPart, what the player should highlight
// when marking a faulty fortune, is the link: either it's a fake, or it has no
// business in that sentence. suspiciousPart is the fake part of a fake link - what the
// Marking Bench expects to be marked (see invalidRangeOf in src/utils/fortuneGrading.js).
export const FORTUNE_POOL = (generated.fortunes || []).map((f) => {
  const site = FORTUNE_DOMAINS[f.domain] || {};
  return {
    ...f,
    brand: site.brand || f.domain,
    categories: site.categories || [],
    countries: site.countries,
    difficulty: [1, 2, 3].includes(f.difficulty) ? f.difficulty : difficultyOf(f.type, f.attack),
    giveaway: GIVEAWAY[f.type] || null,
  };
});
