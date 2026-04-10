from pathlib import Path
import sys
import tempfile

import openpyxl

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.workpaper_service import build_workpaper


def test_empty_workpaper_creates_4_sheets():
    data = {"title": "Test", "created_at": "2024-01-01", "snips": [], "matches": [], "extractions": []}
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as file_handle:
        path = Path(file_handle.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    assert "Cover" in wb.sheetnames
    assert "Text Snips" in wb.sheetnames
    assert "Match Results" in wb.sheetnames
    assert "Field Extractions" in wb.sheetnames
    path.unlink()


def test_workpaper_with_snips():
    data = {
        "title": "Test",
        "created_at": "2024-01-01",
        "snips": [
            {"filename": "invoice.pdf", "page": 1, "text": "Total: $500", "method": "pdfplumber"},
            {"filename": "invoice.pdf", "page": 2, "text": "VAT: $50", "method": "ocr"},
        ],
        "matches": [],
        "extractions": [],
    }
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as file_handle:
        path = Path(file_handle.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Text Snips"]
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0] == ("Filename", "Page", "Method", "Extracted Text")
    assert rows[1][0] == "invoice.pdf"
    assert "Total: $500" in str(rows[1][3])
    assert len(rows) == 3
    path.unlink()


def test_workpaper_with_matches():
    data = {
        "title": "Test",
        "created_at": "2024-01-01",
        "snips": [],
        "matches": [
            {"row_data": {"InvoiceNo": "INV-001", "Amount": "500"}, "status": "MATCHED", "matched_file": "doc.pdf"},
            {"row_data": {"InvoiceNo": "INV-002", "Amount": "300"}, "status": "UNMATCHED", "matched_file": None},
        ],
        "extractions": [],
    }
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as file_handle:
        path = Path(file_handle.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Match Results"]
    rows = list(ws.iter_rows(values_only=True))
    assert "InvoiceNo" in rows[0]
    assert "Status" in rows[0]
    assert "MATCHED" in rows[1]
    assert "UNMATCHED" in rows[2]
    path.unlink()


def test_workpaper_with_extractions():
    data = {
        "title": "Test",
        "created_at": "2024-01-01",
        "snips": [],
        "matches": [],
        "extractions": [
            {
                "filename": "invoice.pdf",
                "document_type": "invoice",
                "fields": {
                    "invoice_number": {"value": "INV-001", "confidence": 0.95},
                    "total_amount": {"value": "500", "confidence": 0.87},
                },
            }
        ],
    }
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as file_handle:
        path = Path(file_handle.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Field Extractions"]
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0] == ("Filename", "Document Type", "Field", "Value", "Confidence")
    field_names = [row[2] for row in rows[1:]]
    assert "invoice_number" in field_names
    assert "total_amount" in field_names
    path.unlink()


def test_cover_sheet_has_title():
    data = {"title": "My Audit 2024", "created_at": "2024-01-01", "snips": [], "matches": [], "extractions": []}
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as file_handle:
        path = Path(file_handle.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Cover"]
    assert ws["A1"].value == "My Audit 2024"
    path.unlink()
