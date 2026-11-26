"""Step 4a - the spoofed host (template columns "Suspicious type", "DNSTwist spoof
category", "DNSTwist URL").

typosquatting / homoglyph / tld_swap / combosquatting come from DNSTwist's fuzzers;
subdomain_spoof / ip_address / userinfo_path are built here. Every fake host must NOT
resolve in DNS - a name that resolves is registered (often parked, sometimes a real
phishing site or the brand's own defensive registration) and is never shown to players.
"""
import concurrent.futures
import datetime
import json
import socket

import dnstwist

from . import config

_DNS_POOL = concurrent.futures.ThreadPoolExecutor(max_workers=8)


class DnsCheck:
    """Does a name resolve? Cached in cache/dns.json with the date it was checked."""

    def __init__(self, enabled=True, timeout=5.0):
        self.enabled = enabled
        self.timeout = timeout
        self.path = config.CACHE_DIR / "dns.json"
        self.cache = json.loads(self.path.read_text(encoding="utf-8")) if self.path.exists() else {}
        self.lookups = 0

    def registered(self, name):
        if not self.enabled:
            return False
        hit = self.cache.get(name)
        if hit is not None:
            return hit["resolves"]
        self.lookups += 1
        future = _DNS_POOL.submit(socket.getaddrinfo, name, None)
        try:
            future.result(timeout=self.timeout)
            resolves = True
        except socket.gaierror:
            resolves = False
        except concurrent.futures.TimeoutError:
            resolves = True  # unknown - treat as taken rather than risk a live domain
        self.cache[name] = {"resolves": resolves, "checked": datetime.date.today().isoformat()}
        return resolves

    def save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.cache, indent=1, sort_keys=True), encoding="utf-8")


def permutations(domain):
    """{fuzzer: [domains]} from DNSTwist (in memory, no DNS), cached per domain."""
    path = config.CACHE_DIR / "dnstwist" / f"{domain}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    fuzz = dnstwist.Fuzzer(domain, dictionary=config.COMBO_WORDS, tld_dictionary=config.TLD_SWAPS)
    fuzz.generate()
    by = {}
    for p in fuzz.permutations():
        by.setdefault(p["fuzzer"], []).append(p["domain"])
    by = {k: sorted(set(v)) for k, v in by.items()}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(by, indent=1), encoding="utf-8")
    return by


def _usable(candidate, domain, avoid, attack):
    # a combosquat adds a whole word ("-offers"), so it may be longer than a typo
    limit = config.MAX_COMBO_LENGTH_DIFF if attack == "combosquatting" else config.MAX_LENGTH_DIFF
    return (candidate != domain and candidate.isascii() and "xn--" not in candidate
            and candidate not in avoid
            and abs(len(candidate) - len(domain)) <= limit)


# the classic two-letters-for-one look-alikes; others DNSTwist makes ("el" for "c") don't read as the letter
TWO_FOR_ONE = {"m": ("rn", "nn"), "w": ("vv", "uu"), "d": ("cl",)}


def _one_glyph_swap(candidate, domain):
    """True when `candidate` differs from `domain` in one spot: one character replaced
    by one or two others (f1ipkart, arnazon)."""
    p = 0
    while p < min(len(candidate), len(domain)) and candidate[p] == domain[p]:
        p += 1
    s = 0
    while (s < min(len(candidate), len(domain)) - p
           and candidate[len(candidate) - 1 - s] == domain[len(domain) - 1 - s]):
        s += 1
    changed, original = candidate[p:len(candidate) - s], domain[p:len(domain) - s]
    if len(original) != 1:
        return False
    if len(changed) == 1:
        return True
    return changed in TWO_FOR_ONE.get(original, ())


def _dnstwist_candidates(domain, attack, perms):
    """Candidate hosts for a DNSTwist attack, as tiers (best-looking first)."""
    tiers = []
    for fuzzers in config.ATTACK_FUZZERS[attack]:
        tier = [(d, f) for f in fuzzers for d in perms.get(f, [])]
        if attack == "combosquatting":
            # only the hyphenated "<brand>-<word>" / "<word>-<brand>" forms read as combos
            tier = [(d, f) for d, f in tier if "-" in d.split(".")[0]]
        tiers.append(tier)
    return tiers


def pick_spoof(domain, attack, rng, dns, avoid):
    """-> (host, fuzzer). `avoid`: names already used or belonging to other sites."""
    if attack in ("typosquatting", "homoglyph", "tld_swap", "combosquatting"):
        perms = permutations(domain)
        for tier in _dnstwist_candidates(domain, attack, perms):
            tier = [(d, f) for d, f in tier if _usable(d, domain, avoid, attack)]
            # within a tier, the most convincing first: same-length homoglyphs (f1ipkart
            # over f11pkart), "<brand>-<word>" combos over "<word>-<brand>"
            if attack == "homoglyph":
                # only a single look-alike swap still reads as the brand: one character
                # (h0tstar) or one character drawn as two (arnazon); two swaps (ehatqpt
                # for chatgpt) don't, so those are never used
                tier = [x for x in tier if _one_glyph_swap(x[0], domain)]
                first = [x for x in tier if len(x[0]) == len(domain)]
            elif attack == "combosquatting":
                first = [x for x in tier if x[0].startswith(domain.split(".")[0] + "-")]
            else:
                first = tier
            rest = [x for x in tier if x not in first]
            rng.shuffle(first)
            rng.shuffle(rest)
            tier = first + rest
            for host, fuzzer in tier:
                if not dns.registered(host):
                    return host, fuzzer
        raise LookupError(f"no unregistered {attack} spoof left for {domain}")

    if attack == "ip_address":
        for _ in range(50):
            ip = f"{rng.choice(config.IP_RANGES)}.{rng.randint(2, 254)}"
            if ip not in avoid:
                return ip, "none"
        raise LookupError("ran out of documentation IPs")

    # subdomain_spoof / userinfo_path: the real domain in front of a made-up host
    for _ in range(60):
        fake = (f"{rng.choice(config.FAKE_HOST_WORDS_A)}-{rng.choice(config.FAKE_HOST_WORDS_B)}"
                f".{rng.choice(config.FAKE_HOST_TLDS)}")
        if fake in avoid or fake.split("-")[0] == fake.split("-")[1].split(".")[0]:
            continue
        if dns.registered(fake):
            continue
        host = f"{domain}.{fake}" if attack == "subdomain_spoof" else f"{domain}@{fake}"
        return host, "none"
    raise LookupError(f"no unregistered fake host for {attack} on {domain}")
