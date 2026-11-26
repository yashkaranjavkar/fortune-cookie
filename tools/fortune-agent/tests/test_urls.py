import pytest

from fortune_agent.urls import compose, suspicious_part, url_parts


@pytest.mark.parametrize("url,domain,part", [
    ("https://www.flipkrat.com/checkout", "flipkart.com", ".flipkrat"),  # www. keeps the dot, as in the game
    ("flipkrat.com", "flipkart.com", "flipkrat"),
    ("f1ipkart.com/account", "flipkart.com", "f1ipkart"),
    ("https://www.swiggy.co/orders", "swiggy.com", ".co"),
    ("https://flipkart-offers.com/login", "flipkart.com", "flipkart-offers"),
    ("swiggy.com.order-verify.net/help", "swiggy.com", ".order-verify.net"),
    ("http://198.51.100.24/swiggy", "swiggy.com", "198.51.100.24"),
    ("https://hotstar.com@stream-renew.net/", "hotstar.com", "@stream-renew.net"),
    ("https://www.flipkart.com/orders", "flipkart.com", ""),
])
def test_suspicious_part(url, domain, part):
    assert suspicious_part(url, domain) == part


def test_url_parts_split_at_at_sign():
    texts = [t for t, _, _ in url_parts("https://amazon.com@gift-help.net/x")]
    assert texts == ["https://", "amazon", ".com", "@gift-help", ".net", "/x"]


def test_compose():
    assert compose("paytm.com", "legitimate", None, "paytm.com", "https://", "/help") == "https://paytm.com/help"
    assert compose("paytm.com", "suspicious", "typosquatting", "patym.com", "www.", "") == "www.patym.com"
    assert compose("paytm.com", "suspicious", "ip_address", "203.0.113.9", "www.", "/login") == "http://203.0.113.9/paytm/login"
    assert compose("paytm.com", "suspicious", "userinfo_path", "paytm.com@a-b.net", "", "") == "https://paytm.com@a-b.net/"
