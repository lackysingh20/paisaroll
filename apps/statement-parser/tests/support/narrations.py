"""A synthetic narration corpus for measuring the categoriser against docs/product/categories.md.

Every narration is invented: the people, handles and reference numbers are made up. Merchants are
named only so that a statement line can be sorted into the user's own category; nothing promotes
them (categories.md §9). Each case says where its expected answer comes from:

- "§2", "§9.1": categories.md sections (the 11 categories; keyword seeds and ambiguous words);
- "§8": not a spend (savings, card bill, cash, own transfer: statement-parser.md "Non-spend debits");
- "CL86": conflict-log 86 (Swiggy/Zomato and the chains are Eating out; Instamart is Food).

Narrations whose right answer the docs don't settle are in AMBIGUOUS, with the parser's current
answer and a recommendation; they go to the owner, not into the measured corpus.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Case:
    description: str
    direction: str  # debit | credit
    category: str | None  # expected D4 category; None for credits and non-spend debits
    kind: str | None  # spend | savings | card_payment | cash | self_transfer; None for credits
    source: str
    rail: str  # upi | imps | neft | card | atm | emi | salary | refund | other


def spend(description: str, category: str, source: str, rail: str) -> Case:
    return Case(description, "debit", category, "spend", source, rail)


def non_spend(description: str, kind: str, rail: str) -> Case:
    return Case(description, "debit", None, kind, "§8", rail)


def credit(description: str, rail: str) -> Case:
    return Case(description, "credit", None, None, "credits", rail)


CORPUS: tuple[Case, ...] = (
    # Salary and other credits: never a category or kind.
    credit("NEFT CR-ICIC0000104-EXAMPLE TECHNOLOGIES PVT LTD-SALARY DEC 2026-N123456789012", "salary"),
    credit("SALARY CREDIT FOR NOV-2026 EXAMPLE SERVICES LLP", "salary"),
    credit("BY TRANSFER-NEFT*UTIB0000001*AXN0123456789*EXAMPLE INFOTECH*SAL", "salary"),
    credit("UPI/CR/412345678901/AMAZON REFUND/amazon@apl/refund", "refund"),
    credit("REV-UPI-412345678901-SWIGGY-swiggy@ybl-order cancelled", "refund"),
    credit("IMPS-412345678901-PRIYA SHARMA-split for dinner", "imps"),
    credit("CASHBACK FROM EXAMPLE WALLET 412345678901", "refund"),
    # Non-spend debits (statement-parser.md: savings, card payments, ATM cash, own transfers).
    non_spend("NWD-4111XXXXXXXX1234-ATM MG ROAD BANGALORE", "cash", "atm"),
    non_spend("ATW-412345XXXXXX1234-S1ANBG23-KORAMANGALA", "cash", "atm"),
    non_spend("ATM WDL ATM CASH 1234 ANDHERI EAST", "cash", "atm"),
    non_spend("CASH WDL 412345XXXXXX1234 SELF", "cash", "atm"),
    non_spend("CC PAYMENT XXXX5678 THANK YOU", "card_payment", "other"),
    non_spend("CREDIT CARD PAYMENT XXXX1234 VIA NETBANKING", "card_payment", "other"),
    non_spend("UPI/DR/412345678901/CRED CLUB/cred.club@axisb/cc bill", "card_payment", "upi"),
    non_spend("ACH D- ICCL MF SIP-412345678901", "savings", "emi"),
    non_spend("SIP MUTUAL FUND 412345678901", "savings", "other"),
    non_spend("RD INSTALLMENT 412345678901", "savings", "other"),
    non_spend("TRF TO FD 412345678901", "savings", "other"),
    non_spend("NPS CONTRIBUTION TIER I 412345678901", "savings", "other"),
    non_spend("PPF DEPOSIT 412345678901", "savings", "other"),
    non_spend("TRF TO OWN ACCOUNT 412345678901", "self_transfer", "imps"),
    non_spend("IMPS-412345678901-TO SELF-own savings", "self_transfer", "imps"),
    # Eating out: CL86 merchants and their legal names as they show on UPI and card lines.
    spend("UPI-SWIGGY-swiggy@ybl-YESB0000001-412345678901-Order", "eating_out", "CL86", "upi"),
    spend("UPI/DR/412345678901/ZOMATO LTD/HDFC/zomato@hdfcbank/pay", "eating_out", "CL86", "upi"),
    spend("POS 412345XXXXXX1234 DOMINOS PIZZA", "eating_out", "CL86", "card"),
    spend("UPI/DR/412345678901/DOMINO'S PIZZA/paytm-1234@paytm/order", "eating_out", "CL86", "upi"),
    spend("UPI/DR/412345678901/JUBILANT FOODWORKS LTD/jfl@icici/order", "eating_out", "CL86", "upi"),
    spend("POS 412345XXXXXX1234 MCDONALDS", "eating_out", "CL86", "card"),
    spend("POS 412345XXXXXX1234 HARDCASTLE RESTAURANTS PVT LTD", "eating_out", "CL86", "card"),
    spend("POS 412345XXXXXX1234 CONNAUGHT PLAZA RESTAURANTS", "eating_out", "CL86", "card"),
    spend("POS 412345XXXXXX1234 KFC", "eating_out", "CL86", "card"),
    spend("UPI/DR/412345678901/DEVYANI INTERNATIONAL LTD/devyani@ybl/order", "eating_out", "CL86", "upi"),
    spend("UPI/DR/412345678901/SAPPHIRE FOODS INDIA/sapphire@hdfc/order", "eating_out", "CL86", "upi"),
    spend("POS 412345XXXXXX1234 STARBUCKS", "eating_out", "CL86", "card"),
    spend("POS 412345XXXXXX1234 TATA STARBUCKS PVT LTD", "eating_out", "CL86", "card"),
    spend("UPI/DR/412345678901/MEHFIL RESTAURANT/mehfil@okaxis/", "eating_out", "§9.1 restaurant", "upi"),
    # Food: groceries (§9.1) and Instamart (CL86).
    spend("UPI-SWIGGY INSTAMART-instamart@ybl-412345678901", "food", "CL86", "upi"),
    spend("UPI/DR/412345678901/BLINKIT/blinkit@hdfc/order", "food", "§9.1", "upi"),
    spend("UPI/DR/412345678901/ZEPTO/zeptonow@ybl/", "food", "§9.1", "upi"),
    spend("POS 412345XXXXXX1234 BIGBASKET", "food", "§9.1", "card"),
    spend("POS 412345XXXXXX1234 DMART AVENUE SUPERMARTS", "food", "§9.1 dmart", "card"),
    spend("UPI/DR/412345678901/RAJU KIRANA STORE/raju@ybl/sabzi", "food", "§9.1 kirana", "upi"),
    spend("UPI-CANTEEN-canteen@ybl-412345678901-LUNCH", "food", "§9.1 lunch", "upi"),
    # Travel.
    spend("POS 412345XXXXXX1234 UBER INDIA", "travel", "§9.1 uber", "card"),
    spend("UPI-OLA CABS-ola@icici-412345678901", "travel", "§9.1 ola", "upi"),
    spend("UPI/DR/412345678901/RAPIDO/rapido@axl/ride", "travel", "§9.1 rapido", "upi"),
    spend("IRCTC E-TICKETING 412345678901", "travel", "§9.1 irctc", "other"),
    spend("FASTAG RECHARGE 412345678901", "travel", "§9.1 fastag", "other"),
    spend("POS 412345XXXXXX1234 INDIAN OIL PETROL PUMP", "travel", "§9.1 petrol", "card"),
    spend("UPI/DR/412345678901/BMRCL METRO/bmrcl@ybl/metro card", "travel", "§9.1 metro", "upi"),
    # Shopping.
    spend("AMAZON PAY INDIA PVT LTD 412345678901", "shopping", "§9.1 amazon", "other"),
    spend("UPI-FLIPKART-flipkart@axl-412345678901", "shopping", "§9.1 flipkart", "upi"),
    spend("UPI/DR/412345678901/MYNTRA/myntra@icici/", "shopping", "§9.1 myntra", "upi"),
    spend("UPI/DR/412345678901/NYKAA/nykaa@ybl/", "shopping", "§9.1 nykaa", "upi"),
    # Bills.
    spend("BBPS ELECTRICITY BESCOM 412345678901", "bills", "§9.1 electricity", "other"),
    spend("AIRTEL PREPAID RECHARGE 9812345678", "bills", "§9.1 recharge", "other"),
    spend("BBPS-JIO POSTPAID-412345678901", "bills", "§9.1 postpaid", "other"),
    spend("UPI/DR/412345678901/ACT FIBERNET/act@ybl/broadband", "bills", "§9.1 broadband", "upi"),
    spend("ACH D- LIC OF INDIA-412345678901", "bills", "§9.1 insurance/premium", "emi"),
    spend("UPI/DR/412345678901/MAHANAGAR GAS/mgl@hdfc/gas bill", "bills", "§9.1 gas", "upi"),
    # Rent.
    spend("UPI-RAMESH KUMAR-ramesh@okhdfc-412345678901-HOUSE RENT", "rent", "§9.1 rent", "upi"),
    spend("IMPS-412345678901-ANITA DEVI-room rent december", "rent", "§9.1 rent", "imps"),
    spend("UPI/DR/412345678901/NOBROKER/nobroker@ybl/rent pay", "rent", "§9.1 rent", "upi"),
    # EMIs (§9.1: emi, loan, home loan, personal loan; mandates are usually an EMI).
    spend("ACH D- BAJAJ FINANCE LTD-412345678901", "emis", "§9.1 loan (mandate)", "emi"),
    spend("HOME LOAN EMI 412345678901", "emis", "§9.1 home loan", "emi"),
    spend("NACH DR EXAMPLE FINANCE 412345678901", "emis", "statement-parser.md mandate", "emi"),
    spend("ECS DR PERSONAL LOAN 412345678901", "emis", "§9.1 personal loan", "emi"),
    spend("ACH D- LIC HOUSING FINANCE LTD-412345678901", "emis", "§9.1 home loan", "emi"),
    # Health.
    spend("APOLLO PHARMACY 412345678901", "health", "§9.1 pharmacy", "card"),
    spend("UPI/DR/412345678901/CITY CLINIC/cityclinic@ybl/doctor", "health", "§9.1 clinic", "upi"),
    spend("UPI/DR/412345678901/PHARMEASY/pharmeasy@axl/", "health", "§9.1 medicine", "upi"),
    # Fun (§9.1: netflix, prime, hotstar, spotify, movie, cinema).
    spend("POS 4111XXXXXXXX1234 NETFLIX.COM", "fun", "§9.1 netflix", "card"),
    spend("BOOKMYSHOW 412345678901", "fun", "§9.1 movie", "other"),
    spend("POS 412345XXXXXX1234 PVR CINEMAS", "fun", "§9.1 cinema", "card"),
    spend("UPI/DR/412345678901/JIOHOTSTAR/jiohotstar@ybl/subscription", "fun", "§9.1 hotstar", "upi"),
    spend("POS 412345XXXXXX1234 SPOTIFY INDIA", "fun", "§9.1 spotify", "card"),
    # Other: nothing to go on.
    spend("UPI-SOMEONE-someone@ybl-412345678901", "other", "§2 other", "upi"),
    spend("IMPS-412345678901-VIKRAM SINGH-", "other", "§2 other", "imps"),
    spend("NEFT DR-SBIN0000001-PATEL TRADERS-N123456789012", "other", "§2 other", "neft"),
    # Dictionary words lane R added (ws1/conf-seed-words), formerly pinned as gaps.
    spend("UPI/DR/412345678901/GREEN LEAF CAFE/greenleaf@ybl/", "eating_out", "§9.1 cafe", "upi"),
    spend("UPI/DR/412345678901/SHARMA DHABA/sharmadhaba@ybl/", "eating_out", "§9.1 dhaba", "upi"),
    spend("UPI/DR/412345678901/CITY BUS DEPOT/ksrtc@ybl/bus ticket", "travel", "§9.1 bus", "upi"),
    spend("UPI/DR/412345678901/OM SAI SERVICE STATION/omsai@ybl/diesel", "travel", "§9.1 diesel", "upi"),
    spend("UPI/DR/412345678901/PARKING LOT/parking@ybl/parking", "travel", "§9.1 parking", "upi"),
    spend("UPI/DR/412345678901/STYLE SHOES/styleshoes@ybl/shoes", "shopping", "§9.1 shoes", "upi"),
    spend("UPI/DR/412345678901/GREEN VALLEY SOCIETY/society@ybl/maintenance", "bills", "§9.1 maintenance", "upi"),
    spend("UPI/DR/412345678901/SUNRISE PG/sunrisepg@ybl/pg", "rent", "§9.1 pg", "upi"),
    spend("UPI/DR/412345678901/MUMMY/mummy@ybl/ghar", "family", "§9.1 mummy", "upi"),
    spend("UPI/DR/412345678901/ST MARYS SCHOOL/stmarys@ybl/school fees", "family", "§9.1 school fees", "upi"),
    spend("UPI/DR/412345678901/BRIGHT TUITION/bright@ybl/tuition", "family", "§9.1 tuition", "upi"),
    spend("UPI/DR/412345678901/FITNESS ZONE/fitzone@ybl/gym", "health", "§9.1 gym", "upi"),
    spend("UPI/DR/412345678901/WELLNESS CHEMIST/wellness@ybl/medicines", "health", "§9.1 medicines/chemist", "upi"),
    spend("UPI/DR/412345678901/THE BREW PUB/brewpub@ybl/party", "fun", "§9.1 pub/party", "upi"),
    # Dictionary words from lane R's second batch (ws1/conf-seed-words-2), formerly pinned as gaps.
    spend("UPI/DR/412345678901/NANDINI DAIRY/nandini@ybl/milk", "food", "§9.1 milk", "upi"),
    spend("UPI/DR/412345678901/CITY TAXI SERVICE/citytaxi@ybl/cab", "travel", "§9.1 cab", "upi"),
    spend("UPI/DR/412345678901/OM SAI SERVICE STATION/omsai@ybl/fuel", "travel", "§9.1 fuel", "upi"),
    spend("UPI/DR/412345678901/SPEEDNET/speednet@ybl/internet", "bills", "§9.1 internet", "upi"),
    spend("IMPS-412345678901-SURESH RAO-landlord", "rent", "§9.1 landlord", "imps"),
    spend("UPI/DR/412345678901/RAVI KUMAR/ravi@ybl/for parents", "family", "§9.1 parents", "upi"),
    spend("UPI/DR/412345678901/WELLNESS STORE/wellness@ybl/medicine", "health", "§9.1 medicine", "upi"),
)

# Dictionary words categories.md §9.1 lists but data/categories/v1/categories.json doesn't have yet.
# The dictionary is WS1's (statement-parser.md: "Keywords from the shared dictionary ... curated by
# WS1"), so these are a request to WS1, not a parser fix. A test keeps the list honest: each entry
# must still fail, so the list shrinks when WS1 adds the word.
# "coffee" is held back pending the owner (item L4: an engine test expects "other" for it).
DICTIONARY_GAPS: tuple[Case, ...] = (
    spend("UPI/DR/412345678901/BLUE TOKAI/bluetokai@ybl/coffee", "food", "§9.1 coffee", "upi"),
)


# "PG" in a bank narration often follows a payment gateway's name (lane R's flag). With "pg" in the
# shared dictionary as paying-guest rent, these narrations go to Rent today. How statements should
# treat them is with the owner (lane M M-Q7), so this pins today's answers: a change of rule must
# update this list on purpose, and the decision stays visible.
PAYMENT_GATEWAY_PG: tuple[tuple[str, str], ...] = (
    ("UPI/DR/412345678901/RAZORPAY PG/razorpay@icici/order", "rent"),
    ("UPI/DR/412345678901/CASHFREE PG/cashfree@yesbank/", "rent"),
    ("PAYU PG PHARMACY 412345678901", "rent"),  # keywords go in the dictionary's order: Rent before Health
    ("CCAVENUE PG DMART 412345678901", "food"),  # a statement merchant name is matched before keywords
    ("BILLDESK PG ELECTRICITY 412345678901", "bills"),  # Bills comes before Rent in the dictionary
)


@dataclass(frozen=True)
class Ambiguous:
    description: str
    question: str
    recommendation: str


AMBIGUOUS: tuple[Ambiguous, ...] = (
    Ambiguous("UPI/DR/412345678901/HOTEL SAI PALACE/saipalace@ybl/dinner",
              "§9.1 puts \"dinner\" in Food and \"hotel (meal)\" in Eating out; the dictionary's Food words win.",
              "eating_out when the line names a restaurant, hotel, cafe or dhaba; meal words alone stay food. "
              "WS1 owns the dictionary order."),
    Ambiguous("UPI/DR/412345678901/BUNDL TECHNOLOGIES/swiggy@icici/order",
              "Swiggy's company name is on both delivery (eating_out) and Instamart (food) orders.",
              "eating_out: delivery is the larger share; the user moves grocery orders."),
    Ambiguous("UPI/DR/412345678901/ETERNAL LIMITED/zomato@hdfcbank/order",
              "Zomato's parent company is on Zomato (eating_out) and Blinkit (food) orders.",
              "Leave as other (\"Check category\") unless the line also says ZOMATO or BLINKIT."),
    Ambiguous("POS 412345XXXXXX1234 AMAZON FRESH",
              "Amazon is shopping (§9.1), but Amazon Fresh is groceries.",
              "food for AMAZON FRESH, shopping for every other Amazon line."),
    Ambiguous("UPI/DR/412345678901/JIOMART/jiomart@ybl/",
              "JioMart sells groceries mostly; JIO alone is a phone bill.",
              "food."),
    Ambiguous("UPI/DR/412345678901/RELIANCE RETAIL LTD/reliance@ybl/",
              "One company name for groceries (Smart), electronics (Digital) and clothes (Trends).",
              "other (\"Check category\")."),
    Ambiguous("UPI/DR/412345678901/OLA ELECTRIC/olaelectric@ybl/booking",
              "\"OLA\" sorts this as a cab ride (travel); it is a scooter purchase or its EMI.",
              "shopping for OLA ELECTRIC; travel stays for OLA CABS and plain OLA."),
    Ambiguous("UPI/DR/412345678901/GOOGLE PLAY/playstore@axisbank/",
              "Apps, games and subscriptions: fun or shopping.",
              "fun (subscriptions and games are listed under fun in §2)."),
    Ambiguous("UPI/DR/412345678901/PAYTM WALLET/paytm@paytm/add money",
              "A wallet top-up isn't a spend yet; the spend happens later in the wallet.",
              "a non-spend kind (self_transfer), so it stays out of the averages; needs the owner's OK."),
    Ambiguous("ACH D- HDFC LIFE-412345678901",
              "An insurance premium by mandate; without the word INSURANCE it falls to emis (mandate rule).",
              "bills, per §9.1 (insurance/premium); needs a list of insurer names, which product rule 6 says the app never shows."),
)
