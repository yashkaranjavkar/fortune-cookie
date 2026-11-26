"""Steps 4b-c - the final URL (prefix + host + suffix) and its suspicious part.

suspicious_part() is a port of the game's own rule (src/utils/urlParts.js and
invalidRangeOf in src/utils/fortuneGrading.js), so the part this tool records is
exactly the part the Marking Bench expects the player to mark. The Jest test
src/data/generatedFortunes.test.js checks the two agree.
"""
import re

PROTOCOL = re.compile(r"^[a-z][a-z0-9+.-]*://", re.I)


def url_parts(url):
    """'https://www.amzon.com/login' -> ['https://', 'www', '.amzon', '.com', '/login'],
    as (text, start, end). An '@' also starts a new part."""
    parts = []

    def push(text):
        start = parts[-1][2] if parts else 0
        parts.append((text, start, start + len(text)))

    rest = url
    m = PROTOCOL.match(url)
    if m:
        push(m.group(0))
        rest = url[len(m.group(0)):]
    slash = rest.find("/")
    host = rest if slash == -1 else rest[:slash]
    for i, label in enumerate(host.split(".")):
        for j, piece in enumerate(label.split("@")):
            push(("@" if j else ("." if i else "")) + piece)
    if slash != -1:
        push(rest[slash:])
    return parts


def _norm(text):
    return text[1:].lower() if text.startswith(".") else text.lower()


def suspicious_part(url, domain):
    """The span of `url` that isn't the real website: every address part that isn't one
    of the real domain's labels (ignoring the protocol, 'www' and the path), from the
    first such part to the last. '' when nothing differs."""
    real = {_norm(t) for t, _, _ in url_parts(domain)}
    bad = [(t, s, e) for t, s, e in url_parts(url)
           if not PROTOCOL.fullmatch(t) and not t.startswith("/")
           and _norm(t) != "www" and _norm(t) not in real]
    if not bad:
        return ""
    return url[bad[0][1]:bad[-1][2]]


def compose(domain, url_type, attack, host, prefix, suffix):
    """The final URL. Legitimate: prefix + real domain + suffix. Suspicious: prefix +
    spoofed host + suffix, except an IP address (always http://, brand in the path) and
    the userinfo trick (always https://, ends in a path)."""
    if url_type == "legitimate":
        return f"{prefix}{domain}{suffix}"
    if attack == "ip_address":
        return f"http://{host}/{domain.split('.')[0]}{suffix}"
    if attack == "userinfo_path":
        return f"https://{host}{suffix or '/'}"
    return f"{prefix}{host}{suffix}"
