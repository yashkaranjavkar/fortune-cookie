# Fortune generator

This tool makes fortunes for the game by following the Fortune template recipe. For each website it produces one fortune of each of the 5 types:

1. Take a **website** from Cloudflare Radar's top 100 for a country, along with its Cloudflare categories.
2. Get its **web info** (what the site does).
3. Choose the **URL type** (legitimate or suspicious) and the spoofing technique, one of 7.
4. Make a **spoofed host** with DNSTwist, or build one in code.
5. Make the **final URL** (prefix + host + suffix) and find its **suspicious part**.
6. Write the **fortune with `{url}`**.
7. Produce the **final fortune**.

The output goes to `src/data/generatedFortunes.json`, which the game deals from together with the hand-written pool. A review copy goes to `out/fortunes_<run>.csv`, in the template's columns.

## Install
```
python -m pip install -r requirements.txt
```
Claude-written fortunes also need an API key: set `ANTHROPIC_API_KEY`, or run `ant auth login` once. Runs with `--manual` or `--no-llm` don't need a key.

## Run (from this folder)
```
# Claude researches each website and writes the fortunes
python -m fortune_agent generate --countries IN --categories "Shopping & Auctions,Technology"

# hand-written texts and web info instead of Claude (see manual/india_demo.json)
python -m fortune_agent generate --sites flipkart.com,swiggy.com --manual manual/india_demo.json

# pipeline check with placeholder texts, no API cost, game file untouched
python -m fortune_agent generate --countries IN --categories Technology --no-llm --dry-run
```

| Option | |
|---|---|
| `--countries IN,US` | Country codes whose Cloudflare top-100 lists to pick from |
| `--categories "A,B"` | Broad categories, the same ones players pick from (`src/data/categoryMap.json`) |
| `--sites a.com,b.com` | Use these websites instead of picking |
| `--sites-per-cell 3` | Websites per country × category |
| `--per-type 1` | Fortunes of each of the 5 types per website |
| `--seed 7` | The same seed gives the same websites, spoofs and links |
| `--manual FILE` | Hand-written web info and texts instead of Claude |
| `--no-llm` / `--no-web` | Placeholder texts / skip the web research |
| `--no-dns-check` | Don't check that fake domains are unregistered |
| `--dry-run` | Write the CSV only |
| `--replace` | Overwrite `generatedFortunes.json` instead of merging (by default a run replaces only its own websites) |

## How the links are made
| Spoof type | Made by |
|---|---|
| typosquatting | DNSTwist omission / transposition / repetition / vowel-swap, then replacement / insertion |
| homoglyph | DNSTwist homoglyph, single look-alike swaps only (`h0tstar`, `arnazon`) |
| tld_swap | DNSTwist tld-swap |
| combosquatting | DNSTwist dictionary (`<brand>-<word>`), words in `config.py` |
| subdomain_spoof | `<domain>.<word>-<word>.<net/info/online/site>` |
| ip_address | documentation-only IPs (192.0.2.x, 198.51.100.x, 203.0.113.x) |
| userinfo_path | `https://<domain>@<word>-<word>.<tld>/` |

Every fake host gets a DNS lookup, and **any name that resolves is never used**, because a name that resolves is already registered. Many look-alikes are: all of Flipkart's one-letter typos, every TLD swap of hotstar.com, and every single-swap homoglyph of chatgpt.com. When a website has no free spoof of the planned type, that slot switches to a type the website isn't using yet. Results are cached in `cache/dns.json`. Delete that file to re-check before a release.

Links are made only by code. The LLM writes `{url}`, and `validate.py` rejects a sentence that contains any other address.

## Checks
```
python -m pytest tests                                                   # this tool
npx react-scripts test --watchAll=false generatedFortunes                # from the repo root
```
The second test runs the game's own `checkPool`. It also checks that the Marking Bench marks exactly the suspicious part this tool recorded.

## Ids
Each fortune's id is `ag-<domain>-<type>-<hash of url+text>`. Analytics records these ids, so a re-run that gives the same link and text keeps the same id.
