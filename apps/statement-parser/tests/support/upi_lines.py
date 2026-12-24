"""Synthetic UPI narrations whose merchant is hidden by the way UPI prints it: run together in a
handle, cut short by the bank, or beside the handle's own suffix (`@airtel` is a bank, not a phone
bill). Every person, handle and reference is invented, and the shapes are as PROVISIONAL as the bank
templates. `expected` follows the merchant list and docs/product/categories.md; a payment that names
no merchant is `other`."""

# (narration, expected category)
RUN_TOGETHER: tuple[tuple[str, str], ...] = (
    ("UPI-SWIGGYSTORES-swiggystores@icici-ICIC0000099-412345678901-UPI", "eating_out"),
    ("UPI/412345678901/Payment from Ph/swiggyupi@axisbank/AXIS BANK/ICI1234", "eating_out"),
    ("UPI/412345678901/UPI/upiswiggy@icici/ICICI BANK/ICI1234", "eating_out"),
    ("UPI/412345678901/UPI/zomatoonline@hdfcbank/HDFC BANK LTD/ICI1234", "eating_out"),
    ("UPI/412345678901/UPI/uberindia@ybl/YES BANK/ICI1234", "travel"),
    ("UPI/412345678901/UPI/netflixupi.payu@hdfcbank/HDFC BANK LTD/ICI1234", "fun"),
    ("UPI/412345678901/UPI/flipkart123@axl/AXIS BANK/ICI1234", "shopping"),
    ("UPI/412345678901/UPI/amazonpay@apl/AXIS BANK/ICI1234", "shopping"),
    ("UPI/412345678901/UPI/bigbasketorders@okicici/ICICI BANK/ICI1234", "food"),
    ("UPI/412345678901/UPI/paytm-zeptoonline@paytm/PAYTM PAYMENTS BANK/ICI1234", "food"),
)
CUT_SHORT: tuple[tuple[str, str], ...] = (
    ("TO TRANSFER-UPI/DR/412345678901/BUNDL TECH/ICIC/bundl.icic/UPI--", "eating_out"),
    ("TO TRANSFER-UPI/DR/412345678901/MAKEMYTRI/HDFC/mmtpay/UPI--", "travel"),
    ("TO TRANSFER-UPI/DR/412345678901/BIGBASKE/HDFC/bb.payu/UPI--", "food"),
    ("TO TRANSFER-UPI/DR/412345678901/SWIGGY INSTAMA/HDFC/im.payu/UPI--", "food"),
    ("TO TRANSFER-UPI/DR/412345678901/LIC HOUSING FIN/HDFC/lichf/UPI--", "emis"),
    ("UPI/P2M/412345678901/AVENUE SUPERMAR/UPI/HDFC BANK", "food"),
    ("UPI/P2M/412345678901/DEVYANI INTERNAT/UPI/ICICI", "eating_out"),
    ("UPI-MCDONALD-paytm-7654321@paytm-PYTM0123456-412345678901-UPI", "eating_out"),
    ("UPI/STARBUCK/412345678901/UPI", "eating_out"),
)
# The handle's suffix and the payee's bank name the payment app or bank, never what was bought.
NOT_THE_MERCHANT: tuple[tuple[str, str], ...] = (
    ("UPI-RAVI KUMAR-9876543210@airtel-AIRP0000001-412345678901-UPI", "other"),
    ("UPI-RAVI KUMAR-ravi.k@jio-JIOP0000001-412345678901-UPI", "other"),
    ("UPI/412345678901/UPI/ravi.k@airtel/AIRTEL PAYMENTS BANK/ICI1234", "other"),
    ("UPI/412345678901/UPI/ravi.k@jio/JIO PAYMENTS BANK LTD/ICI1234", "other"),
    ("UPI/412345678901/dinner/ravi.k@airtel/AIRTEL PAYMENTS BANK/ICI1234", "food"),
)
# Names that only look like a merchant's, and handles that name nobody: these stay as they are.
NOT_A_MERCHANT: tuple[tuple[str, str], ...] = (
    ("UPI/412345678901/UPI/paytmqr2810050501011@paytm/PAYTM PAYMENTS BANK/ICI1234", "other"),
    ("UPI-Q123456789-Q123456789@ybl-YESB0000001-412345678901-UPI", "other"),
    ("UPI/412345678901/UPI/ramstores@okicici/ICICI BANK/ICI1234", "other"),
    ("UPI/412345678901/UPI/olakumar@ybl/YES BANK/ICI1234", "other"),
    ("UPI/APOLLINE DSOUZA/412345678901/UPI", "other"),
    ("UPI/CONNAUGHT PLA/412345678901/UPI", "other"),  # a place, or a shop named after it
    ("UPI/BUNDL/412345678901/UPI", "other"),
    ("UPI/JUBILANT/412345678901/UPI", "other"),
    ("UPI/GOOGLE/412345678901/UPI", "other"),
)
UPI_LINES = (*RUN_TOGETHER, *CUT_SHORT, *NOT_THE_MERCHANT, *NOT_A_MERCHANT)
