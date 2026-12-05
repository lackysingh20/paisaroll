"""PROVISIONAL synthetic layouts for the five template banks, from publicly known column orders.
Plain text only (no logos). To be checked against real anonymised statements when available."""

from tests.support.pdfgen import Col, Layout

PERIOD = ("05/06/2026", "04/12/2026")

LAYOUTS: dict[str, Layout] = {
    "HDFC": Layout(
        title="HDFC BANK Ltd.",
        info_lines=["Statement of account", "TEST USER", "Account No : 00001234567890  IFSC : HDFC0001234",
                    "Statement From : 05/06/2026 To : 04/12/2026"],
        columns=[Col("date", "Date", 30, 38), Col("description", "Narration", 70, 160),
                 Col("ref", "Chq./Ref.No.", 234, 62), Col("value_date", "Value Dt", 300, 36),
                 Col("debit", "Withdrawal Amt.", 340, 66), Col("credit", "Deposit Amt.", 410, 60),
                 Col("balance", "Closing Balance", 474, 84)],
        date_format="%d/%m/%y",
    ),
    "SBI": Layout(
        title="State Bank of India",
        info_lines=["Account Name : TEST USER", "IFS Code : SBIN0001234",
                    "Account Statement from 5 Jun 2026 to 4 Dec 2026"],
        columns=[Col("date", "Txn Date", 30, 48), Col("value_date", "Value Date", 82, 48),
                 Col("description", "Description", 134, 150), Col("ref", "Ref No./Cheque No.", 288, 70),
                 Col("debit", "Debit", 362, 56), Col("credit", "Credit", 422, 56),
                 Col("balance", "Balance", 482, 76)],
        date_format="%d %b %Y",
    ),
    "ICICI": Layout(
        title="ICICI Bank Limited",
        info_lines=["Detailed Statement", "Account Number : XXXXXXXX1234",
                    "Transaction period from 05/06/2026 to 04/12/2026"],
        columns=[Col("ref", "S No.", 30, 24), Col("value_date", "Value\nDate", 58, 44),
                 Col("date", "Transaction\nDate", 106, 48), Col("ref", "Cheque\nNumber", 158, 44),
                 Col("description", "Transaction Remarks", 206, 150),
                 Col("debit", "Withdrawal\nAmount (INR )", 360, 60),
                 Col("credit", "Deposit\nAmount (INR )", 424, 58),
                 Col("balance", "Balance (INR )", 486, 76)],
        date_format="%d/%m/%Y",
    ),
    "AXIS": Layout(
        title="AXIS BANK",
        info_lines=["TEST USER", "IFSC Code : UTIB0001234",
                    "Statement of Account No : XXXXXXXX1234 for the period (From : 05-06-2026 To : 04-12-2026)"],
        columns=[Col("date", "Tran Date", 30, 46), Col("ref", "Chq No", 80, 40),
                 Col("description", "Particulars", 124, 170), Col("debit", "Debit", 298, 60),
                 Col("credit", "Credit", 362, 60), Col("balance", "Balance", 426, 80),
                 Col("ref", "Init. Br.", 516, 40)],
        date_format="%d-%m-%Y",
    ),
    "KOTAK": Layout(
        title="Kotak Mahindra Bank",
        info_lines=["Account Statement", "TEST USER  CRN XXXX1234", "Period 05-Jun-2026 to 04-Dec-2026"],
        columns=[Col("date", "Date", 30, 50), Col("description", "Narration", 84, 170),
                 Col("ref", "Chq/Ref No", 258, 60), Col("debit", "Withdrawal (Dr)", 322, 66),
                 Col("credit", "Deposit (Cr)", 392, 60), Col("balance", "Balance", 456, 100)],
        date_format="%d-%b-%Y",
        balance_suffix="(Cr)",
    ),
}
