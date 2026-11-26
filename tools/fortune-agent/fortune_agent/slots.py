"""Step 3 - plan the slots: which fortune types each website gets, which of the 7
attacks each suspicious one uses, and the prefix / suffix of every link (template
columns "URL type", "Legitimate type", "Suspicious type", "Fortune category")."""
from . import config


def plan_slots(sites, per_type, rng):
    """-> [{slotId, domain, type, textType, urlType, verdict, attack, prefix, suffix}].

    Attacks are dealt round-robin across the whole run, so all 7 stay level; a website
    doesn't get the same attack twice while another is still free for it.
    """
    slots = []
    turn = rng.randrange(len(config.ATTACKS))
    for site in sites:
        used = set()
        for type_name in config.TYPE_ORDER:
            kind = config.FORTUNE_TYPES[type_name]
            for n in range(per_type):
                attack = None
                if kind["urlType"] == "suspicious":
                    for step in range(len(config.ATTACKS)):
                        candidate = config.ATTACKS[(turn + step) % len(config.ATTACKS)]
                        if candidate not in used or step == len(config.ATTACKS) - 1:
                            attack = candidate
                            turn = (turn + step + 1) % len(config.ATTACKS)
                            break
                    used.add(attack)
                slots.append({
                    "slotId": f"{kind['code']}{n + 1}",
                    "domain": site["domain"],
                    "type": type_name,
                    "textType": kind["textType"],
                    "urlType": kind["urlType"],
                    "verdict": kind["verdict"],
                    "attack": attack,
                    "prefix": rng.choice(config.PREFIXES),
                    "suffix": rng.choice(config.SUFFIXES),
                })
    return slots
