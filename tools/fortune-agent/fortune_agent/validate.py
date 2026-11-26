"""Step 7 - rule checks on every fortune before it can reach the game. The game runs its
own checks too (checkPool in src/utils/fortunePlan.js, via generatedFortunes.test.js)."""
import re

from . import config

# Anything that looks like a web address or IP in the sentence itself (outside {url})
DOMAIN_LIKE = re.compile(
    r"(https?://|www\.|\b[a-z0-9-]+\.(com|net|org|in|co|io|ai|app|info|xyz|online|site|shop|me|tv|gov|edu)\b"
    r"|\b\d{1,3}(\.\d{1,3}){3}\b)", re.I)


def check_template(template, slot):
    """Problems with an LLM- or hand-written sentence, as a short reason ('' if fine)."""
    if template is None:
        return "missing"
    if template.count("{url}") != 1:
        return "must contain {url} exactly once"
    if DOMAIN_LIKE.search(template.replace("{url}", "")):
        return "contains a web address of its own - only {url} may be a link"
    if not config.MIN_TEXT <= len(template) <= config.MAX_TEXT:
        return f"length {len(template)} is outside {config.MIN_TEXT}-{config.MAX_TEXT} characters"
    lower = template.lower()
    if slot["textType"] == "warning" and not any(w in lower for w in config.WARNING_WORDS):
        return "a warning must clearly tell the reader to avoid the link"
    if slot["textType"] != "warning" and any(w in lower for w in ("avoid", "beware", "steer clear")):
        return "only warnings may tell the reader to avoid the link"
    return ""


def check_fortune(f):
    """Problems with a finished fortune's labels and link (list of strings)."""
    problems = []
    url, domain = f["url"], f["domain"]
    if f["text"] != f["template"].replace("{url}", url):
        problems.append("text is not the template with the URL filled in")
    if f["urlType"] == "legitimate":
        if domain not in url:
            problems.append("legitimate URL doesn't contain the real domain")
        if f.get("suspiciousPart"):
            problems.append("legitimate URL has a suspicious part")
    else:
        if url.lower() == domain.lower():
            problems.append("suspicious URL is the real website")
        if not f.get("suspiciousPart") or f["suspiciousPart"] not in url:
            problems.append("suspicious URL has no suspicious part")
        if f.get("attack") not in config.ATTACKS:
            problems.append(f"unknown attack {f.get('attack')!r}")
    if (f["verdict"] == "faulty") != (f.get("invalidPart") is not None):
        problems.append("faulty fortunes need an invalidPart, valid ones none")
    return problems
