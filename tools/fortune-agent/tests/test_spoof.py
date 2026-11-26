import random

import pytest

from fortune_agent import config, slots, spoof
from fortune_agent.urls import compose, suspicious_part


class NoDns:
    """Treat every name as unregistered (no network in tests), except listed ones."""
    def __init__(self, taken=()):
        self.taken = set(taken)
        self.lookups = 0

    def registered(self, name):
        self.lookups += 1
        return name in self.taken


@pytest.mark.parametrize("attack", config.ATTACKS)
def test_every_attack_makes_a_fake_with_a_suspicious_part(attack):
    domain = "flipkart.com"
    host, fuzzer = spoof.pick_spoof(domain, attack, random.Random(1), NoDns(), avoid=set())
    url = compose(domain, "suspicious", attack, host, "https://", "/login")
    assert host != domain
    assert host.isascii() and "xn--" not in host
    assert suspicious_part(url, domain)
    if attack in ("subdomain_spoof", "ip_address", "userinfo_path"):
        assert fuzzer == "none"
    else:
        assert fuzzer in {f for tier in config.ATTACK_FUZZERS[attack] for f in tier}


def test_ip_addresses_are_documentation_ranges():
    for seed in range(20):
        ip, _ = spoof.pick_spoof("paytm.com", "ip_address", random.Random(seed), NoDns(), set())
        assert any(ip.startswith(r + ".") for r in config.IP_RANGES)


def test_registered_names_are_skipped():
    perms = spoof.permutations("swiggy.com")
    tlds = [d for d in perms["tld-swap"] if d != "swiggy.com"]
    taken = set(tlds[:-1])                 # everything but one is "registered"
    host, _ = spoof.pick_spoof("swiggy.com", "tld_swap", random.Random(3), NoDns(taken), set())
    assert host == tlds[-1]


def test_same_seed_same_plan():
    sites = [{"domain": "a.com"}, {"domain": "b.com"}, {"domain": "c.com"}]
    one = slots.plan_slots(sites, 1, random.Random(7))
    two = slots.plan_slots(sites, 1, random.Random(7))
    assert one == two


def test_attacks_are_balanced():
    sites = [{"domain": f"s{i}.com"} for i in range(7)]   # 7 sites x 3 suspicious slots = 21
    plan = slots.plan_slots(sites, 1, random.Random(2))
    counts = {}
    for s in plan:
        if s["attack"]:
            counts[s["attack"]] = counts.get(s["attack"], 0) + 1
    assert sorted(counts.values()) == [3] * 7
    for site in sites:      # no website repeats an attack
        mine = [s["attack"] for s in plan if s["domain"] == site["domain"] and s["attack"]]
        assert len(mine) == len(set(mine))


@pytest.mark.parametrize("candidate,ok", [
    ("h0tstar.com", True), ("f1ipkart.com", True), ("arnazon.com", True),   # one swap
    ("ehatqpt.com", False), ("clhatqpt.com", False), ("f11pkart.com", False),  # two swaps
    ("elhatgpt.com", False),                                                   # "el" is no "c"
])
def test_homoglyphs_are_single_swaps(candidate, ok):
    domain = {"h0tstar.com": "hotstar.com", "arnazon.com": "amazon.com"}.get(candidate)
    domain = domain or ("chatgpt.com" if "hat" in candidate else "flipkart.com")
    assert spoof._one_glyph_swap(candidate, domain) is ok
