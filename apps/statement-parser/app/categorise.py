"""Rules-only categoriser (D7). No AI or third party sees a description.

Order for a debit:
1. Non-spend kinds (savings, card payment, cash, own transfer): no category, left out of the pattern.
2. Statement merchant names (this file).
3. Loan/EMI narration codes.
4. Keywords from the shared dictionary `data/categories/v1/categories.json` (curated by WS1).
5. Mandate tags (NACH/ACH/ECS): usually an EMI.
6. The dictionary's fallback category (`other`).

Credits get neither category nor kind.
"""

import json
import os
import re
from dataclasses import dataclass
from pathlib import Path

_REPO_DICTIONARY = ("data", "categories", "v1", "categories.json")  # relative to the repo root

# Non-spend debits, checked in this order (owner decision 2026-12-05).
_KIND_RULES: tuple[tuple[str, str], ...] = (
    ("card_payment", r"CREDIT ?CARD|CC (?:PAYMENT|PMT|BILL)|CRED|CARD ?PAYMENT"),
    ("savings", r"SIP|MUTUAL ?FUND|MF|ICCL|RD (?:INSTALL?MENT|INST)|RECURRING DEP\w*|FD|FIXED DEP\w*|PPF|NPS"),
    ("cash", r"ATM|NWD|ATW|CASH ?(?:WDL|WITHDRAWAL)|CSH WDL"),
    # Wallet top-ups move the user's own money; the spend happens later (owner, CL 107, D5).
    (
        "self_transfer",
        (
            r"OWN (?:ACCOUNT|A C|AC)|TO SELF|SELF TRANSFER|SWEEP"
            r"|WALLET (?:\w+ ){0,4}(?:ADD MONEY|TOP ?UP|LOAD)|(?:ADD MONEY|TOP ?UP|LOAD) (?:\w+ ){0,4}WALLET"
        ),
    ),
)

# Statement-specific merchant names: (display name, category, pattern on normalised text).
# Generic words ("hospital", "broadband") belong in the shared dictionary; request them from WS1.
_MERCHANTS: tuple[tuple[str, str, str], ...] = (
    # Owner, 2026-12-24 (conflict-log 107, D5). Each sits before the broader name it would otherwise
    # match (Amazon, Jio, Ola). Zomato and Blinkit's company alone stays Other ("Check category"),
    # and so does Reliance Retail: neither has a rule. Never add insurer names to this list (D6).
    ("Amazon Fresh", "food", r"AMAZON FRESH"),
    ("JioMart", "food", r"JIOMART|JIO MART"),
    ("Ola Electric", "shopping", r"OLA ELECTRIC"),
    ("Google Play", "fun", r"GOOGLE PLAY|PLAY STORE|PLAYSTORE"),
    ("Amazon Prime", "fun", r"AMAZON PRIME|PRIME ?VIDEO"),
    ("Netflix", "fun", r"NETFLIX"),
    ("Spotify", "fun", r"SPOTIFY"),
    ("Hotstar", "fun", r"HOTSTAR|JIOHOTSTAR|DISNEY"),
    ("YouTube", "fun", r"YOUTUBE"),
    ("BookMyShow", "fun", r"BOOKMYSHOW|BMS"),
    ("PVR INOX", "fun", r"PVR|INOX"),
    # Delivery and chains are Eating out (CL 61; owner decision 2026-12-20, conflict-log 86).
    # Instamart is groceries, so it stays Food and sits before Swiggy (the first match wins).
    ("Swiggy Instamart", "food", r"INSTAMART"),
    ("Swiggy", "eating_out", r"SWIGGY|BUNDL TECHNOLOGIES"),  # Swiggy's company (D5)
    ("Zomato", "eating_out", r"ZOMATO"),
    ("Blinkit", "food", r"BLINKIT"),
    ("Zepto", "food", r"ZEPTO"),
    ("BigBasket", "food", r"BIGBASKET|BB NOW"),
    ("Domino's", "eating_out", r"DOMINOS|DOMINO S"),
    ("McDonald's", "eating_out", r"MCDONALDS|MC DONALDS|HARDCASTLE RESTAURANTS|CONNAUGHT PLAZA RESTAURANTS"),
    ("KFC", "eating_out", r"KFC"),
    ("Starbucks", "eating_out", r"STARBUCKS"),
    # The chains' operating companies, as UPI and card lines often show them (each runs only restaurants).
    ("Jubilant FoodWorks", "eating_out", r"JUBILANT FOODWORKS"),
    ("Devyani International", "eating_out", r"DEVYANI INTERNATIONAL"),
    ("Sapphire Foods", "eating_out", r"SAPPHIRE FOODS"),
    ("Uber", "travel", r"UBER"),
    ("Ola", "travel", r"OLA ?CABS|OLA"),
    ("Rapido", "travel", r"RAPIDO"),
    ("IRCTC", "travel", r"IRCTC"),
    ("redBus", "travel", r"REDBUS"),
    ("MakeMyTrip", "travel", r"MAKEMYTRIP"),
    ("IndiGo", "travel", r"INDIGO"),
    ("FASTag", "travel", r"FASTAG"),
    ("Fuel", "travel", r"IOCL|INDIAN OIL|HPCL|BPCL"),
    ("Amazon", "shopping", r"AMAZON"),
    ("Flipkart", "shopping", r"FLIPKART"),
    ("Myntra", "shopping", r"MYNTRA"),
    ("Ajio", "shopping", r"AJIO"),
    ("Meesho", "shopping", r"MEESHO"),
    ("Nykaa", "shopping", r"NYKAA"),
    ("DMart", "food", r"DMART|AVENUE SUPERMARTS"),  # categories.md §9.1 lists dmart under Food
    ("Airtel", "bills", r"AIRTEL"),
    ("Jio", "bills", r"JIO"),
    ("Vi", "bills", r"VODAFONE|VODAFONE IDEA"),
    ("BSNL", "bills", r"BSNL"),
    ("ACT Fibernet", "bills", r"ACT FIBERNET"),
    ("Electricity", "bills", r"BESCOM|TATA POWER|ADANI ELEC\w*|MSEDCL|TNEB|BSES"),
    ("Gas", "bills", r"MAHANAGAR GAS|INDANE|IGL"),
    ("LIC Housing Finance", "emis", r"LIC HOUSING FINANCE|LICHFL"),  # a home loan, not a premium (§9.1)
    ("LIC", "bills", r"LIC"),
    ("Bill payment", "bills", r"BBPS"),
    ("NoBroker", "rent", r"NOBROKER"),
    ("Apollo", "health", r"APOLLO"),
    ("PharmEasy", "health", r"PHARMEASY"),
    ("Tata 1mg", "health", r"1MG"),
    ("Netmeds", "health", r"NETMEDS"),
    ("Practo", "health", r"PRACTO"),
    ("MedPlus", "health", r"MEDPLUS"),
)

# "PG" right after a known payment gateway's name is the gateway, not a paying-guest rent: it is
# dropped before keyword matching, so the rest of the line decides and a gateway alone reads Other
# ("Check category"). Plain "<name> PG" stays rent. Owner, 2026-12-24 (conflict-log 107, J2).
_GATEWAY_PG = re.compile(r"\b(RAZORPAY|PAYU|CASHFREE|CCAVENUE|BILLDESK) PG\b")

# A place to eat beats a meal word: "HOTEL … dinner" is Eating out, not Food (owner, CL 107, D5).
_EATING_PLACE = re.compile(r"\b(?:RESTAURANT|HOTEL|CAFE|DHABA)\b")

_LOAN_CODES = r"EMI|LOAN"
_MANDATE_TAGS = r"NACH|ACH|ECS"

# Tokens that carry no merchant information, dropped when naming a bill.
_STOP_TOKENS = frozenset(
    "UPI NEFT IMPS RTGS ACH NACH ECS DR CR D C TO BY FROM TRF TRANSFER PAYMENT PAY P2A P2M MMT INB IB "
    "BIL ONL POS VPS SI MANDATE AUTOPAY REF NO INR DEBIT CREDIT TXN VIA AND".split()
)
_IFSC = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")


# UPI lines name the payment app or bank beside the merchant: the handle's suffix ("@airtel") and the
# payee's bank. Neither says what was bought.
_UPI = re.compile(r"\bUPI\b", re.IGNORECASE)
_NOT_THE_PAYEE = re.compile(r"@[A-Z0-9.]*|\b\w+ PAYMENTS BANK\b", re.IGNORECASE)
# Words run together with a merchant's name in its handle: "swiggystores", "netflixupi", "upiswiggy".
_HANDLE_WORDS = r"(?:UPI|ONLINE|STORES?|INDIA|PAYMENTS?|PAY|ORDERS?|\d+)"
_RUN_TOGETHER = re.compile(rf"^{_HANDLE_WORDS}?(.+?){_HANDLE_WORDS}*$")
# The names in the merchant list that are plain words, not patterns.
_MERCHANT_PHRASES = tuple(
    phrase for _, _, pattern in _MERCHANTS for phrase in pattern.split("|") if re.fullmatch(r"[A-Z0-9 ]+", phrase)
)


def _words(pattern: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{pattern})\b")


def normalise(description: str) -> str:
    return re.sub(r"[^A-Z0-9]+", " ", description.upper()).strip()


def _whole_name(words: str) -> str:
    """The merchant whose name `words` ends with, run together with other words or cut short by the
    bank; "" if there is none. A cut counts only inside a word, with at least half the name left:
    "BUNDL TECH" is Bundl Technologies, but "GOOGLE" or "CONNAUGHT PLA" may be anyone."""
    together = _RUN_TOGETHER.match(words)
    if together and len(together[1]) >= 4 and together[1] in _MERCHANT_PHRASES:
        return together[1]
    parts = words.split()
    if not parts or len(parts[-1]) < 3:
        return ""
    for start in range(len(parts)):
        end = " ".join(parts[start:])
        for phrase in _MERCHANT_PHRASES:
            cut = phrase.startswith(end) and phrase[len(end) :][:1].strip()
            if cut and len(end) >= 6 and len(end) * 2 >= len(phrase):
                return phrase
    return ""


def _normalise_upi(description: str) -> str:
    """A UPI narration without its payment app and bank, and with any hidden merchant name in full."""
    payee = _NOT_THE_PAYEE.sub("/", description)
    names = [_whole_name(normalise(part)) for part in re.split(r"[/\-*:|._]+", payee)]
    return normalise(" ".join([payee, *names]))


@dataclass(frozen=True)
class Classification:
    category: str | None
    kind: str | None
    merchant: str  # display name
    payee_key: str  # grouping key for bills


class Categoriser:
    def __init__(self, dictionary: dict) -> None:
        self.fallback: str = dictionary["fallback_category"]
        self.category_ids = [c["id"] for c in dictionary["categories"]]
        self._keywords = [
            (c["id"], _words("|".join(re.escape(k.upper()) for k in c["keywords"])))
            for c in dictionary["categories"]
            if c["keywords"]
        ]
        self._kinds = [(kind, _words(p)) for kind, p in _KIND_RULES]
        self._merchants = [(name, cat, _words(p)) for name, cat, p in _MERCHANTS]
        self._loan = _words(_LOAN_CODES)
        self._mandate = _words(_MANDATE_TAGS)

    @classmethod
    def from_default_dictionary(cls) -> "Categoriser":
        # The container sets CATEGORIES_PATH; in the repo, the file is four levels up from here.
        configured = os.environ.get("CATEGORIES_PATH")
        path = Path(configured) if configured else Path(__file__).resolve().parents[3].joinpath(*_REPO_DICTIONARY)
        return cls(json.loads(path.read_text(encoding="utf-8")))

    def classify(self, description: str, direction: str) -> Classification:
        text = _normalise_upi(description) if _UPI.search(description) else normalise(description)
        merchant = next(((name, cat) for name, cat, p in self._merchants if p.search(text)), None)
        if merchant:
            name, key = merchant[0], re.sub(r"[^A-Z0-9]", "", merchant[0].upper())
        else:
            tokens = payee_tokens(description)
            name = " ".join(tokens[:3]).title() if tokens else "Payment"
            key = "".join(tokens)
        if direction == "credit":
            return Classification(None, None, name, key)
        for kind, pattern in self._kinds:
            if pattern.search(text):
                return Classification(None, kind, name, key)
        return Classification(self._category(text, merchant), "spend", name, key)

    def _category(self, text: str, merchant: tuple[str, str] | None) -> str:
        if merchant:
            return merchant[1]
        if self._loan.search(text):
            return "emis"
        words = _GATEWAY_PG.sub(r"\1", text)
        for category, pattern in self._keywords:
            if pattern.search(words):
                return "eating_out" if category == "food" and _EATING_PLACE.search(words) else category
        if self._mandate.search(text):
            return "emis"
        return self.fallback


def payee_tokens(description: str) -> list[str]:
    """The payee's name tokens from a narration, without numbers, handles or bank codes."""
    kept = []
    for token in re.split(r"[\s/\-:|,*]+", description.upper()):
        token = token.strip(".")
        if not token or "@" in token or _IFSC.match(token) or sum(ch.isdigit() for ch in token) >= 3:
            continue
        if token in _STOP_TOKENS:
            continue
        kept.append(token)
    return kept
