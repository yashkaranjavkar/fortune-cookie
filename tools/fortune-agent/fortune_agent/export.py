"""Step 8 - write the run out: a CSV in the Fortune template's columns (for review) and
src/data/generatedFortunes.json (what the game deals from)."""
import csv
import json

from . import config

CSV_COLUMNS = [
    "Website", "Web info", "Cloudflare category", "Cloudflare country", "URL type",
    "Legitimate type", "Suspicious type", "DNSTwist spoof category", "DNSTwist URL",
    "Final URL", "Suspicious URL part", "Fortune type", "Fortune category",
    "Fortune with placeholder URL", "Final Fortune", "Fortune id",
]


def _ps(f):
    return f"prefix '{f['prefix'] or '-'}', suffix '{f['suffix'] or '-'}'"


def write_csv(path, fortunes, sites):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as fh:  # BOM: Excel reads UTF-8
        w = csv.writer(fh)
        w.writerow(CSV_COLUMNS)
        for f in fortunes:
            site = sites[f["domain"]]
            legit = f["urlType"] == "legitimate"
            w.writerow([
                f["domain"],
                site.get("summary", ""),
                "; ".join(site["cfCategories"]) + " -> " + ", ".join(site["categories"]),
                " ".join(site["countries"]),
                f["urlType"].capitalize(),
                _ps(f) if legit else "",
                "" if legit else f"{f['attack']} ({_ps(f)})",
                "" if legit else f["fuzzer"],
                "" if legit else f["spoofHost"],
                f["url"],
                f.get("suspiciousPart") or "",
                f["verdict"].capitalize(),
                f["type"],
                f["template"],
                f["text"],
                f["id"],
            ])


def merge_json(fortunes, sites, run_id, replace=False):
    """Replace this run's websites in generatedFortunes.json, keep the others (unless
    replace). Returns the totals now in the file."""
    path = config.GENERATED_JSON
    current = {"sites": {}, "fortunes": []}
    if path.exists() and not replace:
        current = json.loads(path.read_text(encoding="utf-8"))
    ours = set(sites)
    kept_sites = {d: s for d, s in current.get("sites", {}).items() if d not in ours}
    kept = [f for f in current.get("fortunes", []) if f["domain"] not in ours]
    out = {
        "_about": "Written by tools/fortune-agent - do not edit by hand; re-run the generator.",
        "lastRun": run_id,
        "sites": {**kept_sites, **{d: {k: s[k] for k in ("brand", "categories", "cfCategories", "countries", "summary")}
                                   for d, s in sites.items()}},
        "fortunes": kept + fortunes,
    }
    path.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    return len(out["sites"]), len(out["fortunes"])
