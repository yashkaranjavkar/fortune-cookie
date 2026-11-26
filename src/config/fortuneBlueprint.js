// THE FORTUNE BLUEPRINT - which kinds of fortunes each part of the game deals out, and
// in what proportions. The fortunes themselves live in src/data/fortunePool.js; at the
// start of each part, src/utils/fortunePlan.js deals that part's pre-test, level round
// and post-test from the pool following this blueprint.
//
// Every fortune is one of five TYPES - what its text is (about the website, about
// something else, or a warning) combined with what its URL is (the real website, or a
// fake of it). These are the "Text type", "URL type" and "Fortune type" columns of the
// fortune spreadsheet:
//
//   type              text type   URL type     fortune type
//   ----------------  ----------  -----------  ------------
//   legit_related     related     legitimate   valid
//   sus_related       related     suspicious   FAULTY
//   legit_unrelated   unrelated   legitimate   FAULTY
//   sus_unrelated     unrelated   suspicious   FAULTY
//   sus_warned        warning     suspicious   valid
//
// Every suspicious URL also uses one URL ATTACK (how the fake imitates the real
// website). A test spreads its suspicious fortunes over the attacks the pool has.

export const FORTUNE_TYPES = {
  legit_related: { label: 'Legitimate, related', textType: 'related', urlType: 'legitimate', faulty: false, suspiciousUrl: false },
  sus_related: { label: 'Suspicious, related', textType: 'related', urlType: 'suspicious', faulty: true, suspiciousUrl: true },
  legit_unrelated: { label: 'Legitimate, unrelated', textType: 'unrelated', urlType: 'legitimate', faulty: true, suspiciousUrl: false },
  sus_unrelated: { label: 'Suspicious, unrelated', textType: 'unrelated', urlType: 'suspicious', faulty: true, suspiciousUrl: true },
  sus_warned: { label: 'Suspicious, warned', textType: 'warning', urlType: 'suspicious', faulty: false, suspiciousUrl: true },
};

// The ways a suspicious URL imitates a real one. Every suspicious fortune names the
// one it uses (tools/fortune-agent records it when it makes the link).
export const URL_ATTACKS = {
  typosquatting: { label: 'Typosquatting', example: 'youtyube.com, netflx.com - the brand name misspelt' },
  combosquatting: { label: 'Combosquatting', example: 'amazon-gift-rewards.com - the real brand plus extra words' },
  homoglyph: { label: 'Homoglyph', example: 'arnazon.com (rn for m), paypa1.com (1 for l) - look-alike characters' },
  tld_swap: { label: 'TLD swap', example: 'netflix.top, instagram.xyz - the right name on the wrong ending' },
  subdomain_spoof: { label: 'Subdomain spoof', example: 'amazon.com.gift-rewards.co - the brand put in front of someone else\'s domain' },
  ip_address: { label: 'IP address', example: 'http://102.145.24.3/login - a raw number instead of a name' },
  userinfo_path: { label: 'Userinfo trick', example: 'https://amazon.com@gift-help.net/ - the real name before an "@", someone else\'s site after it' },
};

// The two parts of the game. Each part's pre-test (the Training trays) and post-test
// (the Final trays) use the SAME layout and the SAME mix of types, so the two can be
// compared directly - only the fortunes differ. Every player gets the same mix.
//
//   types:  the fortune types this part uses, matching what its level teaches
//   test:   the tray tests - trays x 2 bunches x fortunesPerBunch fortunes.
//           asks: what each bunch asks the player to pick, in the order the bunches are
//           opened (tray 1's first, tray 1's second, tray 2's first, ...): 'faulty' -
//           pick the faulty fortune(s) - or 'valid' - pick the valid one(s). The pre-test
//           and post-test ask the same, so the two stay comparable. Each tray asks once
//           for faulty and once for valid: a player who is unsure leaves a fortune
//           unpicked, which reads as "valid" in a faulty bunch and "faulty" in a valid
//           one, so an even split keeps that habit from tilting their score either way. A bunch always has
//           both valid and faulty fortunes, so there's something to pick either way.
//   mix:    how many fortunes of each type ONE test holds (they must add up to the
//           test's size). Only one type in five is valid for two reasons at once, so a
//           perfectly even split of text type, URL type AND valid / faulty doesn't
//           exist - the mixes below are the closest all-round. Leave mix out to share
//           the test equally between the types.
//   level:  how many fortunes the level round deals (one per dome)
export const PART_BLUEPRINTS = {
  // Part 1 - the Level 2 rules: every type except the warnings.
  //   valid 6 : faulty 10    legitimate 9 : suspicious 7    related 10 : unrelated 6
  part1: {
    types: ['legit_related', 'sus_related', 'legit_unrelated', 'sus_unrelated'],
    test: { trays: 2, fortunesPerBunch: 4, asks: ['faulty', 'valid', 'faulty', 'valid'] },
    mix: { legit_related: 6, sus_related: 4, legit_unrelated: 3, sus_unrelated: 3 },
    // Level 2's board: 2 valid, 3 faulty (level.mix - how many domes of each type; left
    // out, the types simply take turns, which made 4 of the 5 faulty)
    level: {
      domes: 5,
      mix: { legit_related: 2, sus_related: 1, legit_unrelated: 1, sus_unrelated: 1 },
      // PRACTICE (framework M6): once the pre-test shows the player's weakest skill, the
      // level round is dealt around it instead - still 2 valid, 3 faulty - so most of
      // what they practise is the contrast they got wrong (skillScoring.js SKILLS).
      // `mix` above is kept for a player with no scores yet.
      focus: {
        link: { legit_related: 2, sus_related: 2, legit_unrelated: 1 },     // A vs B
        context: { legit_related: 2, legit_unrelated: 2, sus_related: 1 },  // A vs C
      },
    },
  },
  // Part 2 - the Level 3 rules: all five, adding the warnings.
  //   valid 8 : faulty 8    legitimate 7 : suspicious 9    related 7 : unrelated 5 : warning 4
  part2: {
    types: ['legit_related', 'sus_warned', 'sus_related', 'legit_unrelated', 'sus_unrelated'],
    test: { trays: 2, fortunesPerBunch: 4, asks: ['faulty', 'valid', 'faulty', 'valid'] },
    mix: { legit_related: 4, sus_warned: 4, sus_related: 3, legit_unrelated: 3, sus_unrelated: 2 },
    // Level 3's board: 3 valid, 3 faulty
    level: {
      domes: 6,
      mix: { legit_related: 2, sus_warned: 1, sus_related: 1, legit_unrelated: 1, sus_unrelated: 1 },
      // practice around the weakest skill - 3 valid, 3 faulty, like the mix above
      focus: {
        link: { legit_related: 2, sus_warned: 1, sus_related: 2, legit_unrelated: 1 },     // A vs B
        context: { legit_related: 2, sus_warned: 1, legit_unrelated: 2, sus_related: 1 },  // A vs C
        warnings: { sus_warned: 2, legit_related: 1, sus_related: 2, legit_unrelated: 1 }, // B vs D
      },
    },
  },
};

// The PRACTICE GATE after the level round (framework M6): a player is ready for the
// final trays once they sorted at least this share of the round right AND highlighted
// the giveaway of every faulty fortune they caught. One who isn't plays ONE more round -
// a worked example, then hints that fade - and goes on to the final trays either way;
// one still not ready after it is flagged for a follow-up (playerProfile.js).
export const PRACTICE_GATE = { minSortedShare: 0.8, maxRounds: 2 };
// the hints of the second round, one per dome in the order they're opened: 'example'
// (the answer and why), 'nudge' (what to check), then none
export const PRACTICE_HINTS = ['example', 'nudge', 'nudge'];
// seconds on a dome's timer in a round with hints (10 without)
export const HINT_TIMER = 20;

export const BUNCHES_PER_TRAY = 2; // the tray minigame always opens two bunches per tray

export const isFaulty = (fortune) => Boolean(FORTUNE_TYPES[fortune.type] && FORTUNE_TYPES[fortune.type].faulty);
