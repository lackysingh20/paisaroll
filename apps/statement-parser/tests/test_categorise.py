import pytest

from app.categorise import Categoriser


@pytest.fixture(scope="module")
def cat():
    return Categoriser.from_default_dictionary()


@pytest.mark.parametrize(
    "description, category",
    [
        # Owner decision 2026-12-20 (conflict-log 86): delivery and chains are Eating out (CL 61);
        # Instamart is groceries, so it stays Food.
        ("UPI-SWIGGY-swiggy@ybl-YESB0000001-412345678901-Order", "eating_out"),
        ("UPI/DR/412345678901/ZOMATO LTD/HDFC/zomato@hdfcbank/pay", "eating_out"),
        ("UPI-SWIGGY INSTAMART-instamart@ybl-412345678901", "food"),
        ("POS 412345XXXXXX1234 DOMINOS PIZZA", "eating_out"),
        ("POS 412345XXXXXX1234 MCDONALDS", "eating_out"),
        ("POS 412345XXXXXX1234 KFC", "eating_out"),
        ("POS 412345XXXXXX1234 STARBUCKS", "eating_out"),
        ("POS 412345XXXXXX1234 UBER INDIA", "travel"),
        ("UPI-OLA CABS-ola@icici", "travel"),
        ("IRCTC E-TICKETING", "travel"),
        ("AMAZON PAY INDIA", "shopping"),
        ("UPI-FLIPKART-flipkart@axl", "shopping"),
        ("BBPS ELECTRICITY BESCOM", "bills"),
        ("AIRTEL PREPAID RECHARGE", "bills"),
        ("UPI-RAMESH KUMAR-ramesh@okhdfc-HOUSE RENT", "rent"),
        ("ACH D- BAJAJ FINANCE LTD-123456789", "emis"),
        ("HOME LOAN EMI 123456", "emis"),
        ("NACH DR HDFC LTD 98765", "emis"),
        ("APOLLO PHARMACY", "health"),
        ("NETFLIX.COM", "fun"),
        ("BOOKMYSHOW", "fun"),
        ("UPI-SOMEONE-someone@ybl", "other"),
    ],
)
def test_spend_debits_get_a_d4_category(cat, description, category):
    result = cat.classify(description, "debit")
    assert result.kind == "spend"
    assert result.category == category


@pytest.mark.parametrize(
    "description, kind",
    [
        ("SIP MUTUAL FUND 123456", "savings"),
        ("ACH D- ICCL MF PURCHASE", "savings"),
        ("RD INSTALLMENT 123456789", "savings"),
        ("NWD-412345XXXXXX1234-ATM MG ROAD", "cash"),
        ("ATM WDL 500 KORAMANGALA", "cash"),
        ("CASH WITHDRAWAL SELF", "cash"),
        ("CREDIT CARD PAYMENT XXXX1234", "card_payment"),
        ("UPI-CRED CLUB-cred.club@axisb", "card_payment"),
        ("TRF TO OWN ACCOUNT 123456789", "self_transfer"),
    ],
)
def test_non_spend_debits_get_a_kind_and_no_category(cat, description, kind):
    result = cat.classify(description, "debit")
    assert result.kind == kind
    assert result.category is None


def test_credits_get_no_category_or_kind(cat):
    result = cat.classify("NEFT CR ACME TECH SALARY", "credit")
    assert result.category is None and result.kind is None


def test_keywords_match_whole_words_only(cat):
    # "rent" inside "CURRENT", "ola" inside "COCA COLA", "auto" inside "AUTOPAY" must not match.
    assert cat.classify("CURRENT ACCOUNT CHARGES", "debit").category == "other"
    assert cat.classify("COCA COLA VENDING", "debit").category == "other"


def test_dictionary_keywords_come_from_the_shared_file(cat):
    # "lunch" is only in data/categories/v1/categories.json, not in the statement merchant list.
    assert cat.classify("UPI-CANTEEN-canteen@ybl-LUNCH", "debit").category == "food"


def test_payee_key_ignores_where_a_narration_wrapped(cat):
    whole = cat.classify("UPI-RAMESH KUMAR-ramesh@okhdfc-412345678901-HOUSE RENT", "debit")
    split = cat.classify("UPI-RAMESH KUM AR-ramesh@okhdfc-998877665544-HOUSE RENT", "debit")
    assert whole.payee_key == split.payee_key == "RAMESHKUMARHOUSERENT"


def test_bill_merchant_name_is_clean_and_has_no_numbers(cat):
    assert cat.classify("NETFLIX.COM 412345678901", "debit").merchant == "Netflix"
    assert cat.classify("ACH D- BAJAJ FINANCE LTD-123456789", "debit").merchant == "Bajaj Finance Ltd"
    assert cat.classify("UPI-RAMESH KUMAR-ramesh@okhdfc-HDFC0001234-412345678901-RENT", "debit").merchant == "Ramesh Kumar Rent"


def test_dictionary_path_comes_from_the_environment(tmp_path, monkeypatch):
    # In the container the module sits at /app/app/, where no repo-relative path exists.
    custom = tmp_path / "categories.json"
    custom.write_text('{"fallback_category": "other", "categories": [{"id": "food", "keywords": ["idli"]}, {"id": "other", "keywords": []}]}')
    monkeypatch.setenv("CATEGORIES_PATH", str(custom))
    assert Categoriser.from_default_dictionary().classify("IDLI CORNER", "debit").category == "food"
