"""Step 1 - pick the websites: Cloudflare Radar's top 100 for the player's country,
filtered to the broad categories the player can choose (template columns "Website",
"Cloudflare category", "Cloudflare country")."""
import json
import re

from . import config


def load_category_map():
    data = json.loads(config.CATEGORY_MAP.read_text(encoding="utf-8"))
    super_of = {sub: group for group, subs in data["superCategories"].items() for sub in subs}
    background = re.compile(data["backgroundDomain"], re.I)
    return super_of, background


def load_country_domains():
    return json.loads(config.COUNTRY_DOMAINS.read_text(encoding="utf-8"))


def hand_written_domains():
    """Websites a hand-written pool in fortunePool.js covers (HAND_WRITTEN_DOMAINS), if
    there is one - the game now deals only generated fortunes, so usually none."""
    text = config.FORTUNE_POOL_JS.read_text(encoding="utf-8")
    if "const HAND_WRITTEN_DOMAINS = {" not in text:
        return set()
    start = text.index("const HAND_WRITTEN_DOMAINS = {")
    block = text[start:text.index("};", start)]
    return set(re.findall(r"'([a-z0-9.-]+\.[a-z]{2,})':\s*\{", block))


def brand_key(domain):
    """'amazon.in' and 'amazon.com' are the same brand: the first label."""
    return domain.lower().split(".")[0]


def country_index(data):
    """domain -> every country whose top-100 list it is in (template: "Cloudflare country")."""
    index = {}
    for code, rows in data["countries"].items():
        for row in rows:
            index.setdefault(row["d"], []).append(code)
    return {d: sorted(c) for d, c in index.items()}


def select_sites(countries, categories, per_cell=3, include_existing=False, only=None):
    """For every (country, broad category) cell, the country's top `per_cell` websites in
    that category - skipping background traffic (CDNs, APIs, trackers), sites with no
    broad category, and brands the hand-written pool already has.

    only: an explicit list of domains to use instead (they must be in the Radar data).
    Returns [{domain, cfCategories, categories, countries, cells}] in pick order.
    """
    data = load_country_domains()
    super_of, background = load_category_map()
    in_countries = country_index(data)
    cf_of = {}
    for rows in list(data["countries"].values()) + [data.get("global", [])]:
        for row in rows:
            cf_of.setdefault(row["d"], row["c"])

    used_brands = set() if include_existing else {brand_key(d) for d in hand_written_domains()}
    picked = {}

    def add(domain, cell):
        cf = cf_of.get(domain, [])
        groups = sorted({super_of[c] for c in cf if c in super_of})
        site = picked.get(domain)
        if site is None:
            site = picked[domain] = {
                "domain": domain,
                "cfCategories": cf,
                "categories": groups,
                "countries": in_countries.get(domain, []),
                "cells": [],
            }
            used_brands.add(brand_key(domain))
        if cell and cell not in site["cells"]:
            site["cells"].append(cell)

    if only:
        for domain in only:
            if domain not in cf_of:
                raise SystemExit(f"{domain} is not in the Cloudflare Radar data ({config.COUNTRY_DOMAINS.name})")
            add(domain, None)
        return list(picked.values())

    for country in countries:
        rows = data["countries"].get(country)
        if not rows:
            raise SystemExit(f"No Cloudflare Radar list for country {country!r}")
        for category in categories:
            taken = 0
            for row in rows:
                if taken >= per_cell:
                    break
                domain = row["d"]
                if domain in picked:            # already chosen for another cell
                    if category in picked[domain]["categories"]:
                        add(domain, f"{country}/{category}")
                        taken += 1
                    continue
                if background.search(domain):
                    continue
                if category not in {super_of.get(c) for c in row["c"]}:
                    continue
                if brand_key(domain) in used_brands:
                    continue
                add(domain, f"{country}/{category}")
                taken += 1
            if taken < per_cell:
                print(f"  note: only {taken} usable site(s) for {country}/{category}")
    return list(picked.values())
