"""Memory while reading a long statement: one page's words at a time, not every page's."""

import tracemalloc
from io import BytesIO

import pdfplumber

from app.extract import read_rows
from tests.perf.timing import statement


def peak(pages: int) -> int:
    pdf_bytes, _ = statement("HDFC", 38, pages)
    with pdfplumber.open(BytesIO(pdf_bytes)) as pdf:
        assert len(pdf.pages) >= pages - 1
        tracemalloc.start()
        try:
            assert read_rows(pdf.pages).rows
            return tracemalloc.get_traced_memory()[1]
        finally:
            tracemalloc.stop()


def test_four_times_the_pages_does_not_take_twice_the_memory():
    assert peak(8) < 2 * peak(2)
