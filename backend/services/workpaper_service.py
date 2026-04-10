from datetime import datetime
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill


def _header_row(ws, headers: list[str]) -> None:
    """Write a styled header row."""
    header_fill = PatternFill("solid", fgColor="1e3a5f")
    header_font = Font(color="FFFFFF", bold=True)
    ws.append(headers)
    for cell in ws[ws.max_row]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left")


def _autofit(ws) -> None:
    """Auto-fit column widths."""
    from openpyxl.utils import get_column_letter

    for col_idx, col_cells in enumerate(ws.columns, start=1):
        max_len = max((len(str(cell.value or "")) for cell in col_cells), default=8)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 2, 60)


def build_workpaper(data: dict, output_path: Path) -> None:
    """
    Build an Excel workpaper from snips, match results, and extractions.
    """
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    ws_cover = wb.create_sheet("Cover")
    ws_cover["A1"] = data.get("title", "SnapAudit Workpaper")
    ws_cover["A1"].font = Font(bold=True, size=16)
    ws_cover["A2"] = f"Generated: {data.get('created_at', datetime.utcnow().isoformat())}"
    ws_cover["A3"] = f"Text Snips: {len(data.get('snips', []))}"
    ws_cover["A4"] = f"Match Results: {len(data.get('matches', []))}"
    ws_cover["A5"] = f"Field Extractions: {len(data.get('extractions', []))}"

    ws_snips = wb.create_sheet("Text Snips")
    _header_row(ws_snips, ["Filename", "Page", "Method", "Extracted Text"])
    for snip in data.get("snips", []):
        ws_snips.append([
            snip.get("filename", ""),
            snip.get("page", ""),
            snip.get("method", ""),
            snip.get("text", ""),
        ])
    _autofit(ws_snips)

    ws_matches = wb.create_sheet("Match Results")
    matches = data.get("matches", [])
    if matches:
        row_keys = list(matches[0].get("row_data", {}).keys())
        _header_row(ws_matches, row_keys + ["Status", "Matched Document"])
        green_fill = PatternFill("solid", fgColor="d4edda")
        red_fill = PatternFill("solid", fgColor="f8d7da")
        for match in matches:
            row_data = match.get("row_data", {})
            status = match.get("status", "")
            matched_file = match.get("matched_file") or "—"
            row = [str(row_data.get(key, "")) for key in row_keys] + [status, matched_file]
            ws_matches.append(row)
            fill = green_fill if status == "MATCHED" else red_fill
            for cell in ws_matches[ws_matches.max_row]:
                cell.fill = fill
    else:
        _header_row(ws_matches, ["No match data"])
    _autofit(ws_matches)

    ws_fields = wb.create_sheet("Field Extractions")
    _header_row(ws_fields, ["Filename", "Document Type", "Field", "Value", "Confidence"])
    for extraction in data.get("extractions", []):
        filename = extraction.get("filename", "")
        doc_type = extraction.get("document_type", "")
        fields = extraction.get("fields", {})
        for field_name, field_val in fields.items():
            if isinstance(field_val, dict):
                value = str(field_val.get("value", ""))
                confidence = field_val.get("confidence", "")
            elif isinstance(field_val, list):
                value = str(field_val)
                confidence = ""
            else:
                value = str(field_val)
                confidence = ""
            ws_fields.append([filename, doc_type, field_name, value, confidence])
    _autofit(ws_fields)

    wb.save(output_path)
