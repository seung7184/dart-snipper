import pytest
from pathlib import Path
from unittest.mock import patch
import sys
import tempfile
import openpyxl

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.match_service import run_match


def make_excel(rows: list[list]) -> Path:
    wb = openpyxl.Workbook()
    ws = wb.active
    for r in rows:
        ws.append(r)
    tmp = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
    wb.save(tmp.name)
    return Path(tmp.name)


def test_exact_match_found():
    excel = make_excel([["InvoiceNo"], ["INV-001"], ["INV-002"]])
    with patch(
        "services.match_service.extract_all_text",
        return_value="Document contains INV-001 here",
    ):
        result = run_match(excel, [Path("doc.pdf")], "InvoiceNo", 0, "exact")
    assert result["results"][0]["status"] == "MATCHED"
    assert result["results"][1]["status"] == "UNMATCHED"
    excel.unlink()


def test_numeric_match_within_tolerance():
    excel = make_excel([["Amount"], ["500.00"]])
    with patch(
        "services.match_service.extract_all_text",
        return_value="Total: 500.01",
    ):
        result = run_match(excel, [Path("doc.pdf")], "Amount", 0.05, "numeric")
    assert result["results"][0]["status"] == "MATCHED"
    excel.unlink()


def test_numeric_match_outside_tolerance():
    excel = make_excel([["Amount"], ["500.00"]])
    with patch(
        "services.match_service.extract_all_text",
        return_value="Total: 510.00",
    ):
        result = run_match(excel, [Path("doc.pdf")], "Amount", 0.05, "numeric")
    assert result["results"][0]["status"] == "UNMATCHED"
    excel.unlink()


def test_summary_counts():
    excel = make_excel([["Ref"], ["A"], ["B"], ["C"]])
    with patch(
        "services.match_service.extract_all_text",
        return_value="found A",
    ):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact")
    assert result["summary"]["total"] == 3
    assert result["summary"]["matched"] == 1
    assert result["summary"]["unmatched"] == 2
    excel.unlink()
