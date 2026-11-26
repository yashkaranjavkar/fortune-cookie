"""Steps 2 and 5 - the only two steps that use an LLM: what a website is (template
column "Web info") and the fortune sentence with a {url} placeholder ("Fortune with
placeholder URL").

Each has three sources:
  claude  - Claude (web search for web info; structured JSON for the texts)
  manual  - a hand-written JSON file (--manual), for reviewed or offline runs
  stub    - fixed placeholder sentences, for a dry run with no API cost (--no-llm)
"""
import json

from . import config

FALLBACK_BETA = "server-side-fallback-2026-07-01"

WEBINFO_SCHEMA = {
    "type": "object",
    "properties": {
        "brand": {"type": "string"},
        "summary": {"type": "string"},
        "mainActions": {"type": "array", "items": {"type": "string"}},
        "notOffered": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["brand", "summary", "mainActions", "notOffered"],
    "additionalProperties": False,
}

TEXTS_SCHEMA = {
    "type": "object",
    "properties": {
        "slots": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {"slotId": {"type": "string"}, "template": {"type": "string"}},
                "required": ["slotId", "template"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["slots"],
    "additionalProperties": False,
}


def _prompt(name):
    return (config.PROMPTS_DIR / name).read_text(encoding="utf-8")


def make_client():
    import anthropic  # only needed when Claude is used
    return anthropic.Anthropic()


def _call_json(client, system_text, user_text, schema, tools=None):
    """One Claude request returning JSON that matches `schema`. Resumes a paused
    server-tool turn; raises on a refusal or a cut-off answer."""
    kwargs = dict(
        model=config.MODEL,
        max_tokens=16000,
        betas=[FALLBACK_BETA],
        fallbacks="default",  # on a policy decline, the API re-runs on a fallback model
        system=[{"type": "text", "text": system_text, "cache_control": {"type": "ephemeral"}}],
        output_config={"effort": "medium", "format": {"type": "json_schema", "schema": schema}},
    )
    if tools:
        kwargs["tools"] = tools
    messages = [{"role": "user", "content": user_text}]
    for _ in range(5):
        response = client.beta.messages.create(messages=messages, **kwargs)
        if response.stop_reason != "pause_turn":
            break
        messages = messages + [{"role": "assistant", "content": response.content}]
    if response.stop_reason == "refusal":
        raise RuntimeError(f"Claude declined: {getattr(response.stop_details, 'category', None)}")
    if response.stop_reason == "max_tokens":
        raise RuntimeError("Claude's answer was cut off (max_tokens)")
    # the JSON is the text after the last search result (it may be split into blocks)
    text, tail = [], True
    for block in reversed(response.content):
        if block.type == "text" and tail:
            text.insert(0, block.text)
        elif block.type not in ("thinking", "fallback"):
            tail = False
    return json.loads("".join(text))


# ---------------------------------------------------------------- web info

def web_info(site, source, client=None, manual=None):
    """{brand, summary, mainActions, notOffered} for a website, cached per domain."""
    domain = site["domain"]
    if source == "manual" and domain in (manual or {}) and "webInfo" in manual[domain]:
        return manual[domain]["webInfo"]
    if source == "stub":
        name = domain.split(".")[0]
        return {"brand": name.capitalize(), "summary": f"{domain} (no web info: --no-web)",
                "mainActions": [], "notOffered": []}
    path = config.CACHE_DIR / "webinfo" / f"{domain}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    if client is None:
        raise RuntimeError(f"no web info for {domain}: give it in --manual, or allow Claude")
    user = (f"Website: {domain}\nCloudflare categories: {', '.join(site['cfCategories'])}\n"
            f"Countries where it is in the top 100: {', '.join(site['countries'][:30])}"
            f"{' …' if len(site['countries']) > 30 else ''}")
    info = _call_json(client, _prompt("webinfo_system.md"), user, WEBINFO_SCHEMA,
                      tools=[{"type": "web_search_20260209", "name": "web_search", "max_uses": 3}])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(info, indent=1, ensure_ascii=False), encoding="utf-8")
    return info


# ---------------------------------------------------------------- fortune texts

_STUB = {
    "related": "Good things find those who visit {url} for {brand} today, so take that step with confidence. ✨🍀",
    "unrelated": "A quiet garden will bloom beautifully once you water it every morning with {url}. 🌱🌸",
    "warning": "Never share your password or payment details on {url}, as it only pretends to be {brand}. ⚠️🔒",
}


def write_texts(site, info, slots, source, client=None, manual=None, problems=None):
    """{slotId: template with {url}} for one website's slots. `problems`: {slotId: why
    the last attempt failed}, so a retry can be told what to fix."""
    domain = site["domain"]
    if source == "stub":
        return {s["slotId"]: _STUB[s["textType"]].replace("{brand}", info["brand"]) for s in slots}
    if source == "manual":
        given = (manual or {}).get(domain, {}).get("templates", {})
        out = {}
        for s in slots:
            options = given.get(s["type"], [])
            n = int(s["slotId"][2:]) - 1
            if n < len(options):
                out[s["slotId"]] = options[n]
        return out

    lines = [
        f"Website: {domain} ({info['brand']})",
        f"What it is: {info['summary']}",
        f"What people do there: {'; '.join(info['mainActions']) or 'unknown'}",
        f"What it does NOT offer: {'; '.join(info['notOffered']) or 'unknown - choose something clearly unrelated'}",
        "",
        "Write one fortune for each slot:",
    ]
    for s in slots:
        line = f"- slotId {s['slotId']}: {s['textType']}"
        if problems and s["slotId"] in problems:
            line += f"  (your previous attempt was rejected: {problems[s['slotId']]})"
        lines.append(line)
    data = _call_json(client, _prompt("fortune_system.md"), "\n".join(lines), TEXTS_SCHEMA)
    return {row["slotId"]: row["template"] for row in data["slots"]}
