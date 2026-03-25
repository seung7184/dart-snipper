import pytest
from pathlib import Path
import tempfile
import openpyxl
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.excel_service import export_tables_to_xlsx, export_fields_to_xlsx, read_excel_columns


def test_export_tables_creates_file():
    tables = [
        {
            "page_number": 1,
            "table_index": 0,
            "headers": ["Name", "Amount"],
            "rows": [["Alice", "100"]],
        },
    ]
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    export_tables_to_xlsx(tables, path)
    wb = openpyxl.load_workbook(path)
    assert "P1_T0" in wb.sheetnames
    ws = wb["P1_T0"]
    assert ws.cell(1, 1).value == "Name"
    assert ws.cell(2, 1).value == "Alice"
    path.unlink()


def test_export_fields_creates_file():
    fields = {"invoice_number": {"value": "INV-001", "confidence": 0.9}}
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    export_fields_to_xlsx(fields, path)
    wb = openpyxl.load_workbook(path)
    ws = wb.active
    assert ws.cell(2, 1).value == "invoice_number"
    path.unlink()


def test_read_excel_columns():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["Name", "Amount", "Date"])
    ws.append(["Alice", "100", "2024-01-01"])
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    wb.save(path)
    result = read_excel_columns(path)
    assert result["columns"] == ["Name", "Amount", "Date"]
    assert result["preview_rows"] == [["Alice", "100", "2024-01-01"]]
    path.unlink()
