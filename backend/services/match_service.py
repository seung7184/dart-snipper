import re
from pathlib import Path
import openpyxl
from services.pdf_service import extract_all_text


def _numeric_match(value: str, pdf_text: str, tolerance: float) -> bool:
    try:
        target = float(str(value).replace(",", ""))
    except ValueError:
        return False
    numbers = [float(m.replace(",", "")) for m in re.findall(r"-?\d[\d,]*\.?\d*", pdf_text)]
    return any(abs(n - target) <= tolerance for n in numbers)


def run_match(
    excel_path: Path,
    pdf_paths: list[Path],
    match_column: str,
    tolerance: float,
    match_type: str,
) -> dict:
    # Read Excel
    wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
    ws = wb.active
    rows_raw = list(ws.iter_rows(values_only=True))
    wb.close()
    if not rows_raw:
        return {
            "results": [],
            "summary": {"total": 0, "matched": 0, "unmatched": 0, "match_rate": 0.0},
        }

    headers = [str(c) if c is not None else "" for c in rows_raw[0]]
    if match_column not in headers:
        raise ValueError(f"Column '{match_column}' not found in Excel file")
    col_idx = headers.index(match_column)

    # Extract PDF texts
    pdf_texts: dict[str, str] = {}
    for p in pdf_paths:
        pdf_texts[p.name] = extract_all_text(p).lower()

    results = []
    for row_tuple in rows_raw[1:]:
        row_data = {
            headers[i]: (row_tuple[i] if i < len(row_tuple) else None)
            for i in range(len(headers))
        }
        cell_value = row_tuple[col_idx] if col_idx < len(row_tuple) else None
        if cell_value is None:
            results.append({"row_data": row_data, "status": "UNMATCHED", "matched_file": None})
            continue

        matched_file = None
        for fname, text in pdf_texts.items():
            if match_type == "exact":
                pattern = r'\b' + re.escape(str(cell_value).lower()) + r'\b'
                if re.search(pattern, text):
                    matched_file = fname
                    break
            elif match_type == "contains":
                if str(cell_value).lower() in text:
                    matched_file = fname
                    break
            elif match_type == "numeric":
                if _numeric_match(str(cell_value), text, tolerance):
                    matched_file = fname
                    break

        results.append({
            "row_data": row_data,
            "status": "MATCHED" if matched_file else "UNMATCHED",
            "matched_file": matched_file,
        })

    total = len(results)
    matched = sum(1 for r in results if r["status"] == "MATCHED")
    return {
        "results": results,
        "summary": {
            "total": total,
            "matched": matched,
            "unmatched": total - matched,
            "match_rate": matched / total if total else 0.0,
        },
    }
