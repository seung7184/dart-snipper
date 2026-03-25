from pathlib import Path
import openpyxl
from openpyxl.utils import get_column_letter


def export_tables_to_xlsx(tables: list[dict], output_path: Path) -> None:
    """Write selected tables to an xlsx file, one sheet per table."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)  # remove default sheet
    for t in tables:
        sheet_name = f"P{t['page_number']}_T{t['table_index']}"[:31]
        ws = wb.create_sheet(title=sheet_name)
        ws.append(t["headers"])
        for row in t["rows"]:
            ws.append(row)
        # Auto-fit column widths
        for col_idx, col_cells in enumerate(ws.columns, start=1):
            max_len = max((len(str(c.value or "")) for c in col_cells), default=0)
            ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 2, 50)
    wb.save(output_path)


def export_fields_to_xlsx(fields: dict, output_path: Path) -> None:
    """Write field key-value pairs to xlsx."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Fields"
    ws.append(["Field", "Value"])
    for key, val in fields.items():
        if isinstance(val, list):
            ws.append([key, str(val)])
        elif isinstance(val, dict):
            ws.append([key, str(val.get("value", ""))])
        else:
            ws.append([key, str(val)])
    wb.save(output_path)


def export_match_results_to_xlsx(results: list[dict], output_path: Path) -> None:
    """Append Status and Matched Document columns to Excel match results."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Match Results"
    if not results:
        wb.save(output_path)
        return
    headers = list(results[0]["row_data"].keys()) + ["Status", "Matched Document"]
    ws.append(headers)
    for r in results:
        row = list(r["row_data"].values()) + [r["status"], r["matched_file"] or "—"]
        ws.append(row)
    wb.save(output_path)


def read_excel_columns(excel_path: Path) -> dict:
    """Return column headers and first 3 data rows."""
    wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()
    if not rows:
        return {"columns": [], "preview_rows": []}
    headers = [str(c) if c is not None else "" for c in rows[0]]
    preview = [[str(c) if c is not None else "" for c in r] for r in rows[1:4]]
    return {"columns": headers, "preview_rows": preview}
