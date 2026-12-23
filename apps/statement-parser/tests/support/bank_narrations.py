"""Synthetic statement narrations in the shapes the main Indian banks print, for measuring the
categoriser (tests/test_bank_narrations.py). Every name, handle, card and reference number is
invented; the line shapes (HDFC "UPI-…-…", SBI "TO TRANSFER-UPI/DR/…", ICICI "UPI/…" and
"MMT/IMPS/…", Axis "UPI/P2M/…", Kotak "PCD/…") follow publicly described formats and are as
PROVISIONAL as the bank templates until real anonymised statements arrive.

Each line has two answers:
- `expected`: what docs/product/categories.md says (§2 categories, §9.1 keywords, CL 86 merchants,
  and statement-parser.md's non-spend kinds), as `source` names;
- `today`: what the categoriser answers now, pinned so any change of answer is a deliberate one.

Where they differ, the line is a miss and must be in MISSES with who it waits on.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Line:
    bank: str
    rail: str  # upi | imps | neft | card | atm | emi | other
    description: str
    direction: str
    expected: tuple[str | None, str | None]  # (category, kind)
    today: tuple[str | None, str | None]
    source: str


LINES: tuple[Line, ...] = (
    Line('HDFC', 'upi', 'UPI-ZOMATO LTD-zomato.payu@hdfcbank-HDFC0000499-412345678901-Payment for order', 'debit', expected=('eating_out', 'spend'), today=('eating_out', 'spend'), source='CL86'),
    Line('HDFC', 'upi', 'UPI-SURESH PATIL-9876543210@ybl-SBIN0001234-412345678901-dinner split', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='§9.1 dinner'),
    Line('HDFC', 'upi', 'UPI-ANJALI MEHTA-anjali.m@okicici-ICIC0001234-412345678901-rent share', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('HDFC', 'imps', 'IMPS-412345678901-RAHUL VERMA-KKBK-XXXXXXXX1234-school fees', 'debit', expected=('family', 'spend'), today=('family', 'spend'), source='§9.1 school fees'),
    Line('HDFC', 'neft', 'NEFT CR-CITI0100000-EXAMPLE SOFTWARE PVT LTD-SALARY NOV 26-CITIN26123456789', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('HDFC', 'neft', 'NEFT DR-SBIN0001234-SHREE SAI HOSTEL-NETBANK, MUM-N123456789012-HOSTEL FEE DEC', 'debit', expected=('rent', 'spend'), today=('rent', 'spend'), source='§9.1 hostel'),
    Line('HDFC', 'card', 'POS 416021XXXXXX1234 APOLLO PHARMACY', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 pharmacy'),
    Line('HDFC', 'card', 'POS 416021XXXXXX1234 SHELL PETROL PUMP', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 petrol'),
    Line('HDFC', 'card', 'ME DC SI 416021XXXXXX1234 NETFLIX', 'debit', expected=('fun', 'spend'), today=('fun', 'spend'), source='§9.1 netflix'),
    Line('HDFC', 'atm', 'NWD-416021XXXXXX1234-S1CNMU34-MUMBAI', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('HDFC', 'atm', 'ATW-416021XXXXXX1234-S1ANBG12-BANGALORE', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('HDFC', 'emi', 'EMI 412345678 CHQ S412345678901 1225412345678', 'debit', expected=('emis', 'spend'), today=('emis', 'spend'), source='§9.1 emi'),
    Line('SBI', 'upi', 'TO TRANSFER-UPI/DR/412345678901/SWIGGY/YESB/swiggy.stores/Payment--', 'debit', expected=('eating_out', 'spend'), today=('eating_out', 'spend'), source='CL86'),
    Line('SBI', 'upi', 'TO TRANSFER-UPI/DR/412345678901/RAJESH KUMAR/SBIN/rajesh.k@oksbi/milk--', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='§9.1 milk'),
    Line('SBI', 'upi', 'BY TRANSFER-UPI/CR/412345678901/PRIYA S/HDFC/priya@okhdfc/refund--', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('SBI', 'imps', 'TO TRANSFER-INB IMPS412345678901/9876543210/XX1234/sent home--', 'debit', expected=('family', 'spend'), today=('family', 'spend'), source='§9.1 sent home'),
    Line('SBI', 'neft', 'BY TRANSFER-NEFT*HDFC0000001*N123456789012*EXAMPLE INFOTECH LTD--', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('SBI', 'neft', 'TO TRANSFER-NEFT*ICIC0001234*N123456789012*CITY HOSPITAL--', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 hospital'),
    Line('SBI', 'atm', 'ATM WDL-ATM CASH 1234 MG ROAD BANGALORE', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('SBI', 'atm', 'CASH WITHDRAWAL-SELF-412345', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('SBI', 'emi', 'DEBIT-ACHDr ICCL MUTUAL FUND 412345678', 'debit', expected=(None, 'savings'), today=(None, 'savings'), source='§8'),
    Line('SBI', 'card', 'TO TRANSFER-INB Credit Card Payment XXXX1234--', 'debit', expected=(None, 'card_payment'), today=(None, 'card_payment'), source='§8'),
    Line('SBI', 'card', 'POS PRCH 412345 FLIPKART INTERNET', 'debit', expected=('shopping', 'spend'), today=('shopping', 'spend'), source='§9.1 flipkart'),
    Line('ICICI', 'upi', 'UPI/412345678901/Payment from Ph/blinkit.payu@hdfc/HDFC BANK LTD/ICI1234', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='§9.1 blinkit'),
    Line('ICICI', 'upi', 'UPI/412345678901/auto fare/rajuauto@ybl/YES BANK/ICI1234', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 auto'),
    Line('ICICI', 'imps', 'MMT/IMPS/412345678901/tuition fee/SUNITA RAO/Kotak Mahindra', 'debit', expected=('family', 'spend'), today=('family', 'spend'), source='§9.1 tuition'),
    Line('ICICI', 'neft', 'NEFT-HDFCN52026123456789-EXAMPLE TECHNOLOGIES-SALARY-ICIC0000104', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('ICICI', 'atm', 'ATM/CASH WDL/22-12-26/MUMBAI ANDHERI', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('ICICI', 'card', 'VPS/DOMINOS PIZZA/202612221234/MUMBAI', 'debit', expected=('eating_out', 'spend'), today=('eating_out', 'spend'), source='CL86'),
    Line('ICICI', 'card', 'IPS/UBER INDIA SYSTEMS/412345/BANGALORE', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 uber'),
    Line('ICICI', 'other', 'BIL/ONL/412345678/AIRTEL PREPAID/9812345678', 'debit', expected=('bills', 'spend'), today=('bills', 'spend'), source='§9.1 recharge (Airtel)'),
    Line('ICICI', 'other', 'BIL/INFT/412345678/CREDIT CARD PAYMENT/XXXX1234', 'debit', expected=(None, 'card_payment'), today=(None, 'card_payment'), source='§8'),
    Line('ICICI', 'emi', 'ACH/BAJAJ FINANCE LTD/412345678', 'debit', expected=('emis', 'spend'), today=('emis', 'spend'), source='mandate'),
    Line('AXIS', 'upi', 'UPI/P2M/412345678901/ZEPTO MARKETPLACE PRIV/Payment/YES BANK', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='§9.1 zepto'),
    Line('AXIS', 'upi', 'UPI/P2A/412345678901/MEENA DEVI/for parents/SBI', 'debit', expected=('family', 'spend'), today=('family', 'spend'), source='§9.1 parents'),
    Line('AXIS', 'upi', 'UPI/P2M/412345678901/BOOKMYSHOW/Movie tickets/ICICI', 'debit', expected=('fun', 'spend'), today=('fun', 'spend'), source='§9.1 movie'),
    Line('AXIS', 'imps', 'IMPS/P2A/412345678901/KARAN MEHRA/HDFC/house rent', 'debit', expected=('rent', 'spend'), today=('rent', 'spend'), source='§9.1 rent'),
    Line('AXIS', 'neft', 'NEFT/AXODH12345678/EXAMPLE CONSULTING LLP/CITI/salary', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('AXIS', 'atm', 'ATM-CASH/AXIS BANK NAGPUR/412345', 'debit', expected=(None, 'cash'), today=(None, 'cash'), source='§8'),
    Line('AXIS', 'card', 'POS/INOX LEISURE/MUMBAI/221226', 'debit', expected=('fun', 'spend'), today=('fun', 'spend'), source='§9.1 cinema (INOX)'),
    Line('AXIS', 'card', 'ECOM PUR/MYNTRA DESIGNS/22-12-26', 'debit', expected=('shopping', 'spend'), today=('shopping', 'spend'), source='§9.1 myntra'),
    Line('AXIS', 'card', 'CC PAYMENT XXXX5678', 'debit', expected=(None, 'card_payment'), today=(None, 'card_payment'), source='§8'),
    Line('AXIS', 'emi', 'ACH-DR-NSDL NPS TIER1-412345', 'debit', expected=(None, 'savings'), today=(None, 'savings'), source='§8'),
    Line('KOTAK', 'upi', 'UPI/SWIGGY INSTAMART/412345678901/Payment', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='CL86'),
    Line('KOTAK', 'upi', 'UPI/RAMU TEA STALL/412345678901/chai', 'debit', expected=('food', 'spend'), today=('food', 'spend'), source='§9.1 chai'),
    Line('KOTAK', 'imps', 'IMPS-412345678901-VIJAY KUMAR-SBIN-XXXXXXX1234-cab fare', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 cab'),
    Line('KOTAK', 'neft', 'NEFT 412345678901 EXAMPLE PAYROLL SERVICES', 'credit', expected=(None, None), today=(None, None), source='credits'),
    Line('KOTAK', 'card', 'PCD/4123XXXXXXXX1234/MEDPLUS PHARMACY/PUNE', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 pharmacy'),
    Line('KOTAK', 'card', 'PCD/4123XXXXXXXX1234/GREEN TRENDS SALON/PUNE', 'debit', expected=('other', 'spend'), today=('other', 'spend'), source='§2 other'),
    Line('KOTAK', 'atm', 'ATL/4123XXXXXXXX1234/412345/PUNE CAMP', 'debit', expected=(None, 'cash'), today=('other', 'spend'), source='§8'),
    Line('KOTAK', 'other', 'Sent IMPS 412345678901 to RAVI electricity bill', 'debit', expected=('bills', 'spend'), today=('bills', 'spend'), source='§9.1 electricity'),
    Line('KOTAK', 'other', 'MB:SENT TO PRIYA SHARMA 412345678901', 'debit', expected=('other', 'spend'), today=('other', 'spend'), source='§2 other'),
    Line('HDFC', 'upi', 'UPI-NAVEEN BAKERY-naveenbakery@ybl-UTIB0001234-412345678901-snacks', 'debit', expected=('food', 'spend'), today=('other', 'spend'), source='§9.1 snack (plural)'),
    Line('HDFC', 'upi', 'UPI-KAMLA BAI-kamlabai@okaxis-SBIN0001234-412345678901-kiraya', 'debit', expected=('rent', 'spend'), today=('rent', 'spend'), source='§9.1 kiraya'),
    Line('HDFC', 'upi', 'UPI-AMIT SINGH-amit.s@okhdfcbank-HDFC0001234-412345678901-bhai', 'debit', expected=('family', 'spend'), today=('other', 'spend'), source='§9.1 bhai'),
    Line('SBI', 'upi', 'TO TRANSFER-UPI/DR/412345678901/IRCTC/HDFC/irctc.payu@hdfcbank/train tickets--', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 irctc, train'),
    Line('SBI', 'upi', 'TO TRANSFER-UPI/DR/412345678901/DR MEHTA CLINIC/SBIN/drmehta@oksbi/checkup--', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 clinic, checkup'),
    Line('SBI', 'upi', 'TO TRANSFER-UPI/DR/412345678901/SUNITA DEVI/SBIN/sunita@oksbi/ghar--', 'debit', expected=('family', 'spend'), today=('other', 'spend'), source='§9.1 ghar'),
    Line('ICICI', 'upi', 'UPI/412345678901/gym fee/fitzone@ybl/YES BANK/ICI1234', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 gym'),
    Line('ICICI', 'upi', 'UPI/412345678901/maa ke liye/rekha.d@oksbi/STATE BANK OF INDIA/ICI1234', 'debit', expected=('family', 'spend'), today=('other', 'spend'), source='§9.1 maa'),
    Line('ICICI', 'upi', 'UPI/412345678901/breakfast/udupi.cafe@ybl/YES BANK/ICI1234', 'debit', expected=('eating_out', 'spend'), today=('eating_out', 'spend'), source='D5: a cafe beats a meal word'),
    Line('AXIS', 'upi', 'UPI/P2A/412345678901/SUNIL RAO/for mummy/HDFC', 'debit', expected=('family', 'spend'), today=('family', 'spend'), source='§9.1 mummy'),
    Line('AXIS', 'upi', 'UPI/P2M/412345678901/BHARAT GAS AGENCY/cylinder/ICICI', 'debit', expected=('bills', 'spend'), today=('bills', 'spend'), source='§9.1 cylinder'),
    Line('AXIS', 'upi', 'UPI/P2M/412345678901/CITY BAR AND KITCHEN/beer/ICICI', 'debit', expected=('fun', 'spend'), today=('fun', 'spend'), source='§9.1 beer'),
    Line('KOTAK', 'upi', 'UPI/BREW HOUSE/412345678901/coffee', 'debit', expected=('food', 'spend'), today=('other', 'spend'), source='§9.1 coffee'),
    Line('KOTAK', 'upi', 'UPI/MEGHA TRAVELS/412345678901/bus ticket', 'debit', expected=('travel', 'spend'), today=('travel', 'spend'), source='§9.1 bus'),
    Line('KOTAK', 'upi', 'UPI/SHREE MEDICAL/412345678901/medicines', 'debit', expected=('health', 'spend'), today=('health', 'spend'), source='§9.1 medicines'),
)

# The misses, and who each waits on. A test keeps this list equal to the lines whose answer today
# differs from the expected one.
MISSES: dict[str, str] = {
    "ATL/4123XXXXXXXX1234/412345/PUNE CAMP": "parser (WS5): a provisional Kotak-style ATM code; "
    "add ATL to the cash codes once a real statement confirms it",
    "UPI-NAVEEN BAKERY-naveenbakery@ybl-UTIB0001234-412345678901-snacks": "lane R: no plurals "
    "(G12); §9.1 lists snack only",
    "UPI-AMIT SINGH-amit.s@okhdfcbank-HDFC0001234-412345678901-bhai": "owner (SW3): bhai held "
    "back, it collides with names",
    "TO TRANSFER-UPI/DR/412345678901/SUNITA DEVI/SBIN/sunita@oksbi/ghar--": "owner (SW3): ghar "
    "held back",
    "UPI/412345678901/maa ke liye/rekha.d@oksbi/STATE BANK OF INDIA/ICI1234": "owner (SW3): maa "
    "held back",
    "UPI/BREW HOUSE/412345678901/coffee": "owner (L4): coffee held back; an engine test expects "
    "other for it",
}
