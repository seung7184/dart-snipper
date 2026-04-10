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


def test_exact_match_no_false_positive():
    """'100' should NOT match '1000' with exact mode."""
    excel = make_excel([["Amount"], ["100"]])
    with patch("services.match_service.extract_all_text", return_value="total 1000 dollars"):
        result = run_match(excel, [Path("doc.pdf")], "Amount", 0, "exact")
    assert result["results"][0]["status"] == "UNMATCHED"
    excel.unlink()


def test_exact_match_word_boundary():
    """'INV-001' should match when surrounded by spaces."""
    excel = make_excel([["Ref"], ["INV-001"]])
    with patch("services.match_service.extract_all_text", return_value="Reference INV-001 dated today"):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact")
    assert result["results"][0]["status"] == "MATCHED"
    excel.unlink()


def test_fuzzy_match_minor_variation():
    """'Anthropic Inc' should fuzzy-match 'Anthropic, Inc.'"""
    excel = make_excel([["Company"], ["Anthropic Inc"]])
    with patch("services.match_service.extract_all_text", return_value="vendor: anthropic, inc. payment due"):
        result = run_match(excel, [Path("doc.pdf")], "Company", 0.8, "fuzzy")
    assert result["results"][0]["status"] == "MATCHED"
    excel.unlink()


def test_fuzzy_match_different_company():
    """'XYZ Corp' should NOT fuzzy-match 'ABC Corp'."""
    excel = make_excel([["Company"], ["XYZ Corp"]])
    with patch("services.match_service.extract_all_text", return_value="vendor: abc corp payment due"):
        result = run_match(excel, [Path("doc.pdf")], "Company", 0.85, "fuzzy")
    assert result["results"][0]["status"] == "UNMATCHED"
    excel.unlink()


def test_pagination_first_page():
    """Page 1 should return first page_size results."""
    rows = [["Ref"]] + [[f"ITEM-{i:03d}"] for i in range(50)]
    excel = make_excel(rows)
    with patch("services.match_service.extract_all_text", return_value="ITEM-001 ITEM-002"):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact", page=1, page_size=10)
    assert len(result["results"]) == 10
    assert result["pagination"]["total_pages"] == 5
    assert result["pagination"]["has_next"] is True
    assert result["pagination"]["has_prev"] is False
    excel.unlink()


def test_pagination_last_page():
    """Last page should return remaining results."""
    rows = [["Ref"]] + [[f"ITEM-{i:03d}"] for i in range(25)]
    excel = make_excel(rows)
    with patch("services.match_service.extract_all_text", return_value="nothing"):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact", page=3, page_size=10)
    assert len(result["results"]) == 5
    assert result["pagination"]["has_next"] is False
    excel.unlink()


def test_pagination_beyond_total():
    """Page beyond total should return empty results list."""
    rows = [["Ref"]] + [["ITEM-001"]]
    excel = make_excel(rows)
    with patch("services.match_service.extract_all_text", return_value="nothing"):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact", page=99, page_size=10)
    assert result["results"] == []
    assert result["pagination"]["page"] == 99
    excel.unlink()
