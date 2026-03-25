import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.pdf_service import extract_page_text, extract_region, extract_all_tables


def make_mock_page(text: str, width: float = 612, height: float = 792):
    page = MagicMock()
    page.width = width
    page.height = height
    page.extract_text.return_value = text
    page.within_bbox.return_value = page
    return page


def make_mock_pdf_ctx(pages: list):
    ctx = MagicMock()
    ctx.__enter__ = lambda s: ctx
    ctx.__exit__ = MagicMock(return_value=False)
    ctx.pages = pages
    return ctx


def test_extract_page_text_returns_string():
    mock_page = make_mock_page("Hello world")
    with patch("pdfplumber.open", return_value=make_mock_pdf_ctx([mock_page])):
        result = extract_page_text(Path("fake.pdf"), 1)
    assert result == "Hello world"


def test_extract_region_returns_pdfplumber_when_text_found():
    mock_page = make_mock_page("Invoice Total: $500")
    with patch("pdfplumber.open", return_value=make_mock_pdf_ctx([mock_page])):
        result = extract_region(Path("fake.pdf"), 1, 0.0, 0.0, 1.0, 1.0)
    assert result["method"] == "pdfplumber"
    assert "Invoice Total" in result["text"]


def test_extract_region_falls_back_to_ocr_unavailable_when_no_text():
    mock_page = make_mock_page("")  # no text → triggers OCR path
    with patch("pdfplumber.open", return_value=make_mock_pdf_ctx([mock_page])):
        with patch.dict("sys.modules", {"pdf2image": None}):
            result = extract_region(Path("fake.pdf"), 1, 0.0, 0.0, 1.0, 1.0)
    assert result["method"] == "ocr"


def test_extract_all_tables_empty_pdf():
    mock_page = MagicMock()
    mock_page.extract_tables.return_value = []
    with patch("pdfplumber.open", return_value=make_mock_pdf_ctx([mock_page])):
        result = extract_all_tables(Path("fake.pdf"))
    assert result == []


def test_extract_all_tables_with_header_row():
    mock_page = MagicMock()
    mock_page.extract_tables.return_value = [
        [["Name", "Amount"], ["Alice", "100"], ["Bob", "200"]]
    ]
    with patch("pdfplumber.open", return_value=make_mock_pdf_ctx([mock_page])):
        result = extract_all_tables(Path("fake.pdf"))
    assert len(result) == 1
    assert result[0]["headers"] == ["Name", "Amount"]
    assert result[0]["rows"] == [["Alice", "100"], ["Bob", "200"]]
