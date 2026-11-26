"""Fixed sets the generator draws from, and where it reads and writes.

Everything a fortune is built from that is NOT written by the LLM lives here, so a run
is reproducible: the same inputs and --seed give the same sites, spoofs and URLs.
"""
from pathlib import Path

# tools/fortune-agent/fortune_agent/config.py -> the repo root is three levels up
AGENT_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = AGENT_DIR.parents[1]
DATA_DIR = REPO_ROOT / "src" / "data"
COUNTRY_DOMAINS = DATA_DIR / "countryDomains.json"     # Cloudflare Radar top 100 per country
CATEGORY_MAP = DATA_DIR / "categoryMap.json"           # shared with the game
FORTUNE_POOL_JS = DATA_DIR / "fortunePool.js"          # hand-written pool (sites to skip)
GENERATED_JSON = DATA_DIR / "generatedFortunes.json"   # what the game imports
PROMPTS_DIR = AGENT_DIR / "prompts"
CACHE_DIR = AGENT_DIR / "cache"
OUT_DIR = AGENT_DIR / "out"

MODEL = "claude-opus-5-5"

# --- The five fortune types (mirrors FORTUNE_TYPES in src/config/fortuneBlueprint.js) ---
#   code: the short form used in ids; verdict: what the player should answer
FORTUNE_TYPES = {
    "legit_related":   {"code": "lr", "textType": "related",   "urlType": "legitimate", "verdict": "valid"},
    "sus_related":     {"code": "sr", "textType": "related",   "urlType": "suspicious", "verdict": "faulty"},
    "legit_unrelated": {"code": "lu", "textType": "unrelated", "urlType": "legitimate", "verdict": "faulty"},
    "sus_unrelated":   {"code": "su", "textType": "unrelated", "urlType": "suspicious", "verdict": "faulty"},
    "sus_warned":      {"code": "sw", "textType": "warning",   "urlType": "suspicious", "verdict": "valid"},
}
TYPE_ORDER = list(FORTUNE_TYPES)

# --- The 7 suspicious types (attacks) and the DNSTwist fuzzers behind each ---
# Code-built attacks have no fuzzer: DNSTwist doesn't make them.
ATTACKS = ["typosquatting", "homoglyph", "tld_swap", "combosquatting",
           "subdomain_spoof", "ip_address", "userinfo_path"]
ATTACK_FUZZERS = {
    # best-looking typos first; the picker takes the first tier with an unregistered name
    "typosquatting": [["omission", "transposition", "repetition", "vowel-swap"],
                      ["replacement", "insertion", "addition", "bitsquatting"]],
    "homoglyph": [["homoglyph"]],
    "tld_swap": [["tld-swap"]],
    "combosquatting": [["dictionary"]],
    "subdomain_spoof": [],
    "ip_address": [],
    "userinfo_path": [],
}

# --- Prefix / suffix set (the template's "Legitimate type") ---
# Real and fake links draw from the same set, so only the host gives a fake away.
PREFIXES = ["https://", "https://www.", "www.", ""]
SUFFIXES = ["", "/login", "/account", "/orders", "/signin", "/help", "/checkout",
            "/verify", "/reset-password"]

# --- Word lists ---
COMBO_WORDS = ["login", "secure", "account", "verify", "support", "offers", "kyc",
               "rewards", "help", "update", "sale", "premium", "renew", "refund"]
TLD_SWAPS = ["co", "net", "org", "info", "in", "xyz", "online", "shop", "site", "app"]
FAKE_HOST_WORDS_A = ["secure", "account", "order", "wallet", "login", "verify", "help",
                     "member", "user", "stream", "billing", "service"]
FAKE_HOST_WORDS_B = ["verify", "update", "check", "support", "access", "center",
                     "renew", "desk", "portal", "pass"]
FAKE_HOST_TLDS = ["net", "info", "online", "site"]

# Documentation-only IP ranges (RFC 5737) - never a real host
IP_RANGES = ["192.0.2", "198.51.100", "203.0.113"]

# Spoofs must look like the real name: at most this many characters longer or shorter
# (a combosquat adds a word, so it gets more room)
MAX_LENGTH_DIFF = 3
MAX_COMBO_LENGTH_DIFF = 9

# Text checks
MIN_TEXT, MAX_TEXT = 60, 230
WARNING_WORDS = ["avoid", "never", "don't", "do not", "beware", "careful", "caution",
                 "steer clear", "stay away", "guard", "think twice", "resist"]
