from app.mask import mask_description


def test_masks_upi_handles_to_last_four():
    assert mask_description("UPI-RAHUL SHARMA-rahul.sharma@okaxis-UTIB0000123") == "UPI-RAHUL SHARMA-XXXXaxis-UTIB0000123"


def test_masks_long_digit_runs_accounts_refs_and_phones():
    out = mask_description("NEFT/412345678901/9876543210/ACC 50100123456789")
    assert out == "NEFT/XXXX8901/XXXX3210/ACC XXXX6789"


def test_masks_cards_in_groups_and_partly_masked_cards():
    assert mask_description("POS 4111 1111 1111 1234 AMAZON") == "POS XXXX1234 AMAZON"
    assert mask_description("CARD XXXXXXXXXXXX5678 PAYMENT") == "CARD XXXX5678 PAYMENT"


def test_keeps_short_numbers_and_names():
    assert mask_description("ATM WDL 500 MG ROAD") == "ATM WDL 500 MG ROAD"
    assert mask_description("NETFLIX SUBSCRIPTION") == "NETFLIX SUBSCRIPTION"


def test_masks_numbers_glued_to_letters():
    assert mask_description("REF412345678901UPI") == "REFXXXX8901UPI"


def test_wrapped_lines_rejoin_numbers_and_handles_before_masking():
    from app.extract import join_wrapped

    assert join_wrapped("UPI-SWIGGY-swiggy@y", "bl-PAY") == "UPI-SWIGGY-swiggy@ybl-PAY"
    assert join_wrapped("NEFT 41234567", "8901 ACME") == "NEFT 412345678901 ACME"
    assert join_wrapped("UPI-RAMESH-HOUSE", "RENT") == "UPI-RAMESH-HOUSE RENT"
    assert join_wrapped("UPI-RAMESH-412345678901-HOUSE", "RENT") == "UPI-RAMESH-412345678901-HOUSE RENT"
    assert join_wrapped("UPI-rahul.sha", "rma@okaxis") == "UPI-rahul.sharma@okaxis"
    assert join_wrapped("CC PAYMENT", "XXXX5678 THANK") == "CC PAYMENT XXXX5678 THANK"
    assert join_wrapped("CARD 4111XXXX", "XXXX1234") == "CARD 4111XXXXXXXX1234"
    assert mask_description(join_wrapped("NEFT 41234567", "8901")) == "NEFT XXXX8901"
