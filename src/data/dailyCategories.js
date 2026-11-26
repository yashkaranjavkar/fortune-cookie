import domainData from './countryDomains.json';
import categoryMap from './categoryMap.json';

// The options for "What do you use the internet for most?" (player details): the
// broad Cloudflare categories ("super categories") of the player's own country's most
// popular domains, as ranked by Cloudflare Radar (src/data/countryDomains.json, from
// scripts/fetch-cloudflare-domains.js).

export const MAX_OPTIONS = 12; // categories offered
export const MAX_PICKS = 5;    // categories a player can choose

// Radar gives each domain Cloudflare's detailed categories. Cloudflare's own table of
// which broad category each belongs to (from
// https://developers.cloudflare.com/cloudflare-one/policies/gateway/domain-categories/)
// is kept in categoryMap.json, so the fortune generator (tools/fortune-agent) files
// websites under the same categories the players pick from.
const SUPER_CATEGORIES = categoryMap.superCategories;
// Left out on purpose: the plumbing devices talk to in the background (content
// servers, APIs, ads, trackers, login screens...), security labels, and adult or
// questionable content - none of them is something a player "uses the internet for".

const SUPER_OF = new Map(
  Object.entries(SUPER_CATEGORIES).flatMap(([group, subs]) => subs.map(sub => [sub, group]))
);

// Until the Cloudflare data has been fetched (or for a country Radar has no ranking
// for, with no worldwide list either): the broad categories themselves, without
// example sites, since none would be from Cloudflare
const FALLBACK = Object.keys(SUPER_CATEGORIES).slice(0, MAX_OPTIONS).map(name => ({ name, examples: [] }));

// [{ name, examples: [up to 3 of the country's top domains in it] }], most popular
// first, plus where the list came from ('country' | 'global' | 'fallback')
// Background-traffic domains: APIs, CDNs, update, time and DNS services that rank high
// on Cloudflare Radar because devices call them, not because people visit them (e.g.
// googleapis.com, windowsupdate.com, ntp.org, googlevideo.com, whatsapp.net). They're
// left out of both the category scores and the examples - "Government & Politics:
// ntp.org" told players nothing about what they browse.
// (the pattern lives in categoryMap.json, shared with the fortune generator)
const BACKGROUND_DOMAIN = new RegExp(categoryMap.backgroundDomain, 'i');
export const isBackgroundDomain = (d) => BACKGROUND_DOMAIN.test(d);

export function categoryOptions(countryCode) {
  const own = countryCode && domainData.countries[countryCode];
  const list = (own || domainData.global || []).filter(({ d }) => !isBackgroundDomain(d));
  if (!list || !list.length) return { options: FALLBACK, source: 'fallback' };

  // A broad category scores more the more of the top domains are in it, and the
  // higher those domains rank (each domain counts once per broad category)
  const score = new Map();
  const examples = new Map();
  list.forEach(({ d, c }, i) => {
    const weight = list.length - i;
    const groups = new Set(c.map(sub => SUPER_OF.get(sub)).filter(Boolean));
    groups.forEach((group) => {
      score.set(group, (score.get(group) || 0) + weight);
      const ex = examples.get(group) || [];
      if (ex.length < 3) ex.push(d);
      examples.set(group, ex);
    });
  });

  const options = [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_OPTIONS)
    .map(([name]) => ({ name, examples: examples.get(name) }));
  if (!options.length) return { options: FALLBACK, source: 'fallback' };
  return { options, source: own ? 'country' : 'global' };
}

export const domainDataInfo = { source: domainData.source, fetchedAt: domainData.fetchedAt };
