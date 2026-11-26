"""Fortune generator - runs the Fortune template recipe end to end.

    python -m fortune_agent generate --countries IN --categories "Shopping & Auctions,Technology"

See tools/fortune-agent/README.md for every option.
"""
import argparse
import collections
import datetime
import hashlib
import json
import random
import sys

from . import config, export, llm, sites as sites_mod, slots as slots_mod, spoof, urls, validate


def _csv_list(value):
    return [v.strip() for v in value.split(",") if v.strip()] if value else []


def finalize(slot, template, run_id):
    """Step 6 - the finished fortune (template column "Final Fortune" and its labels)."""
    url = slot["url"]
    digest = hashlib.sha1(f"{url}|{template}".encode("utf-8")).hexdigest()[:6]
    code = config.FORTUNE_TYPES[slot["type"]]["code"]
    return {
        "id": f"ag-{slot['domain'].replace('.', '-')}-{code}-{digest}",
        "type": slot["type"],
        "domain": slot["domain"],
        "textType": slot["textType"],
        "urlType": slot["urlType"],
        "verdict": slot["verdict"],
        "attack": slot["attack"],
        "fuzzer": slot.get("fuzzer"),
        "spoofHost": slot.get("spoofHost"),
        "prefix": slot["prefix"],
        "suffix": slot["suffix"],
        "url": url,
        "suspiciousPart": slot.get("suspiciousPart"),
        "template": template,
        "text": template.replace("{url}", url),
        # what a player marks on a faulty fortune: the link (as in the hand-written pool)
        "invalidPart": url if slot["verdict"] == "faulty" else None,
        "run": run_id,
    }


def build_links(site, site_slots, rng, dns, avoid, shortfalls):
    """Step 4 - spoofed host, final URL and suspicious part for each slot."""
    domain = site["domain"]
    ready = []
    used = {s["attack"] for s in site_slots if s["attack"]}
    for s in site_slots:
        if s["urlType"] == "suspicious":
            # when every spoof of the planned kind is registered (all of hotstar.com's
            # TLD swaps are), switch to a kind this website isn't using yet
            tries = [s["attack"]] + [a for a in config.ATTACKS if a not in used]
            for attack in tries:
                try:
                    host, fuzzer = spoof.pick_spoof(domain, attack, rng, dns, avoid)
                    break
                except LookupError:
                    continue
            else:
                shortfalls.append(f"{domain} {s['slotId']}: no unregistered spoof of any kind")
                continue
            if attack != s["attack"]:
                print(f"  note: {domain} {s['slotId']} uses {attack} - every {s['attack']} spoof is registered")
                used.add(attack)
                s["attack"] = attack
            avoid.add(host)
            avoid.add(host.replace(domain, "", 1).lstrip(".@"))  # the made-up host part
            s["spoofHost"], s["fuzzer"] = host, fuzzer
            if s["attack"] == "ip_address":
                s["prefix"] = "http://"
            elif s["attack"] == "userinfo_path":
                s["prefix"] = "https://"
                s["suffix"] = s["suffix"] or "/"
        else:
            host = domain
        s["url"] = urls.compose(domain, s["urlType"], s["attack"], host, s["prefix"], s["suffix"])
        if s["urlType"] == "suspicious":
            s["suspiciousPart"] = urls.suspicious_part(s["url"], domain)
        ready.append(s)
    return ready


def generate(args):
    rng = random.Random(args.seed)
    run_id = f"{datetime.datetime.now():%Y%m%d-%H%M%S}-s{args.seed}"
    manual = json.loads(open(args.manual, encoding="utf-8").read()) if args.manual else None
    text_source = "manual" if manual else ("stub" if args.no_llm else "claude")
    web_source = "manual" if manual else ("stub" if (args.no_web or args.no_llm) else "claude")
    client = llm.make_client() if "claude" in (text_source, web_source) else None

    print(f"Run {run_id}: texts from {text_source}, web info from {web_source}, "
          f"DNS check {'off' if args.no_dns_check else 'on'}")
    chosen = sites_mod.select_sites(_csv_list(args.countries), _csv_list(args.categories),
                                    args.sites_per_cell, args.include_existing, _csv_list(args.sites))
    if not chosen:
        sys.exit("No websites matched - check --countries / --categories")
    print(f"Websites ({len(chosen)}): " + ", ".join(s["domain"] for s in chosen))

    dns = spoof.DnsCheck(enabled=not args.no_dns_check)
    avoid = {s["domain"] for s in chosen} | sites_mod.hand_written_domains()
    all_slots = slots_mod.plan_slots(chosen, args.per_type, rng)
    fortunes, shortfalls = [], []

    for site in chosen:
        domain = site["domain"]
        try:
            info = llm.web_info(site, web_source, client, manual)
        except Exception as err:  # one website failing shouldn't stop the run
            shortfalls.append(f"{domain}: web info failed - {err}")
            continue
        site["brand"], site["summary"] = info["brand"], info["summary"]
        site_slots = build_links(site, [s for s in all_slots if s["domain"] == domain],
                                 rng, dns, avoid, shortfalls)

        try:
            texts = llm.write_texts(site, info, site_slots, text_source, client, manual)
            problems = {s["slotId"]: validate.check_template(texts.get(s["slotId"]), s) for s in site_slots}
            problems = {k: v for k, v in problems.items() if v}
            if problems and text_source == "claude":  # ask once more, saying what was wrong
                retry = [s for s in site_slots if s["slotId"] in problems]
                texts.update(llm.write_texts(site, info, retry, text_source, client, manual, problems))
                problems = {s["slotId"]: validate.check_template(texts.get(s["slotId"]), s) for s in retry}
                problems = {k: v for k, v in problems.items() if v}
        except Exception as err:
            shortfalls.append(f"{domain}: writing failed - {err}")
            continue

        for s in site_slots:
            if s["slotId"] in problems:
                shortfalls.append(f"{domain} {s['slotId']} ({s['type']}): {problems[s['slotId']]}")
                continue
            f = finalize(s, texts[s["slotId"]], run_id)
            bad = validate.check_fortune(f)
            if bad:
                shortfalls.append(f"{domain} {s['slotId']}: " + "; ".join(bad))
                continue
            fortunes.append(f)
        print(f"  {domain:22} {sum(f['domain'] == domain for f in fortunes)} fortunes")

    dns.save()
    done = {s["domain"]: s for s in chosen if any(f["domain"] == s["domain"] for f in fortunes)}
    csv_path = config.OUT_DIR / f"fortunes_{run_id}.csv"
    export.write_csv(csv_path, fortunes, done)
    clean = [{k: v for k, v in f.items() if v is not None} for f in fortunes]
    if args.dry_run:
        print("Dry run: src/data/generatedFortunes.json left as it was")
    else:
        n_sites, n_fortunes = export.merge_json(clean, done, run_id, replace=args.replace)
        print(f"src/data/generatedFortunes.json now holds {n_fortunes} fortunes for {n_sites} websites")

    print(f"\n{len(fortunes)} fortunes written to {csv_path}")
    print("  by type:   " + ", ".join(f"{k} {v}" for k, v in collections.Counter(f["type"] for f in fortunes).items()))
    print("  by attack: " + ", ".join(f"{k} {v}" for k, v in collections.Counter(
        f["attack"] for f in fortunes if f["attack"]).items()))
    print(f"  DNS lookups this run: {dns.lookups}")
    if shortfalls:
        print(f"\n{len(shortfalls)} slot(s) dropped:")
        for line in shortfalls:
            print("  - " + line)
    return 0 if fortunes else 1


def main(argv=None):
    parser = argparse.ArgumentParser(prog="fortune_agent", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    g = sub.add_parser("generate", help="make fortunes for countries x categories")
    g.add_argument("--countries", default="IN", help="country codes, comma-separated (default IN)")
    g.add_argument("--categories", default="",
                   help='broad Cloudflare categories, comma-separated, e.g. "Shopping & Auctions,Technology"')
    g.add_argument("--sites", default="", help="use these domains instead of picking (comma-separated)")
    g.add_argument("--sites-per-cell", type=int, default=3, help="websites per country x category (default 3)")
    g.add_argument("--per-type", type=int, default=1, help="fortunes of each of the 5 types per website (default 1)")
    g.add_argument("--seed", type=int, default=7, help="same seed, same sites/spoofs/links (default 7)")
    g.add_argument("--manual", help="JSON file of hand-written web info and texts, instead of Claude")
    g.add_argument("--no-llm", action="store_true", help="placeholder texts, no API calls (a dry run of the pipeline)")
    g.add_argument("--no-web", action="store_true", help="skip the web-info research step")
    g.add_argument("--no-dns-check", action="store_true", help="don't check that fake domains are unregistered")
    g.add_argument("--include-existing", action="store_true", help="allow websites the hand-written pool already has")
    g.add_argument("--dry-run", action="store_true", help="write the CSV only, not src/data/generatedFortunes.json")
    g.add_argument("--replace", action="store_true", help="replace generatedFortunes.json instead of merging into it")
    args = parser.parse_args(argv)
    if args.command == "generate":
        if not args.sites and not args.categories:
            parser.error("give --categories (or --sites)")
        return generate(args)


if __name__ == "__main__":
    sys.exit(main())
