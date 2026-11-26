from fortune_agent.validate import check_fortune, check_template

RELATED = {"textType": "related"}
WARNING = {"textType": "warning"}


def test_good_templates_pass():
    assert check_template("A warm, delicious dinner is closer than you think; order it in minutes on {url}. 🍛🛵", RELATED) == ""
    assert check_template("Guard your evenings well; never renew your subscription at {url}, a copycat app. 📺⚠️", WARNING) == ""


def test_bad_templates_fail():
    assert "exactly once" in check_template("No link in this fortune at all, which is a problem for the game. ✨🍀", RELATED)
    assert "web address" in check_template("Order on {url} or swiggy.com for the best biryani in town tonight. 🍛🛵", RELATED)
    assert "web address" in check_template("Visit {url} or 203.0.113.4 for the best biryani in the whole town. 🍛🛵", RELATED)
    assert "length" in check_template("Go to {url}. ✨", RELATED)
    assert "avoid" in check_template("Your evenings will be wonderful when you stream on {url} every single day. 📺🍿", WARNING)
    assert "only warnings" in check_template("Avoid stress this week by ordering your dinner on {url} tonight, friend. 🍛🛵", RELATED)


def _fortune(**kw):
    f = {"domain": "paytm.com", "urlType": "suspicious", "verdict": "faulty", "attack": "tld_swap",
         "url": "paytm.online/login", "suspiciousPart": ".online", "template": "Pay at {url} now and smile. 💸📱",
         "invalidPart": "paytm.online/login"}
    f.update(kw)
    f["text"] = f["template"].replace("{url}", f["url"])
    return f


def test_fortune_checks():
    assert check_fortune(_fortune()) == []
    assert check_fortune(_fortune(url="paytm.com", suspiciousPart="")) != []
    assert check_fortune(_fortune(verdict="valid")) != []          # valid must have no invalidPart
    # a legitimate_unrelated fortune (real link, faulty text) is fine...
    assert check_fortune(_fortune(urlType="legitimate", url="https://paytm.com", suspiciousPart=None,
                                  invalidPart="https://paytm.com")) == []
    # ...but a "legitimate" link must be the real website
    assert check_fortune(_fortune(urlType="legitimate", url="paytrn.com", suspiciousPart=None,
                                  invalidPart="paytrn.com")) != []
