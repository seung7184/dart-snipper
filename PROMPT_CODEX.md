# SnapAudit — Codex Autonomous Build Agent

## CRITICAL RULES — READ FIRST
- You are running FULLY AUTONOMOUS with full-auto approval.
- Never touch files owned by Claude Code (listed in FILE OWNERSHIP below).
- After completing each PHASE, run verification, commit, then proceed to next PHASE.
- If a step fails, fix it and retry. Never skip a failing step.
- Log progress by appending to CODEX_PROGRESS.log at each phase completion.

## FILE OWNERSHIP — Codex owns ONLY these:
- backend/services/match_service.py ← MODIFY
- backend/services/workpaper_service.py ← CREATE
- backend/tests/test_match_service.py ← MODIFY
- backend/tests/test_workpaper_service.py ← CREATE
- backend/tests/test_fin_service.py ← CREATE
- backend/tests/test_disclosure_service.py ← CREATE
- backend/main.py ← only for adding WorkpaperRequest model and /api/export/workpaper route

## DO NOT TOUCH (Claude Code owns these):
- frontend/ (entire directory)
- backend/services/ai_service.py
- backend/services/fin_service.py
- backend/services/disclosure_service.py
- backend/services/pdf_service.py
- backend/services/excel_service.py

## PROJECT CONTEXT
SnapAudit: FastAPI backend, pdfplumber, openpyxl, anthropic SDK.
Python 3.11+. Always use pathlib.Path. Pure functions, no class state.
All services return dicts. All type hints required.
Run tests from: cd backend && source .venv/bin/activate && pytest tests/ -q

---

# PHASE A: Fix match_service.py Precision Issues

## Problem
The "exact" match type uses simple `str.lower() in text` which causes
false positives (e.g., "100" matches "1000", "ABC" matches "ABCDEF").

## Step A.1 — Fix exact match in match_service.py

Open backend/services/match_service.py.
Find the run_match function where match_type == "exact" is handled.
Replace the simple `in` check with word-boundary regex:

```python
# BEFORE (buggy):
if str(cell_value).lower() in text:

# AFTER (correct):
import re
pattern = r'\b' + re.escape(str(cell_value).lower()) + r'\b'
if re.search(pattern, text):
```

## Step A.2 — Add "fuzzy" match type to match_service.py

After the "numeric" elif block, add:

```python
elif match_type == "fuzzy":
    from difflib import SequenceMatcher
    threshold = max(0.0, min(1.0, tolerance if tolerance > 0 else 0.85))
    target = str(cell_value).lower()
    # Check ratio against any 200-char window in text
    best_ratio = 0.0
    for i in range(0, max(1, len(text) - len(target)), 50):
        window = text[i:i + len(target) + 20]
        ratio = SequenceMatcher(None, target, window[:len(target)]).ratio()
        if ratio > best_ratio:
            best_ratio = ratio
    if best_ratio >= threshold:
        matched_file = fname
        break
```

Also update the MatchRequest model in main.py to accept "fuzzy" as valid match_type:
In the existing MatchRequest model validation comment, note that "fuzzy" is now valid.
(No code change needed in main.py for this since match_type is just a str field.)

## Step A.3 — Update tests in test_match_service.py

Add these test functions to the existing file:

```python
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
```

## Step A.4 — Verification + Commit
cd backend && source .venv/bin/activate && pytest tests/test_match_service.py -v
All tests must pass including new ones. Fix any failures.
git add backend/services/match_service.py backend/tests/test_match_service.py
git commit -m "fix(phase-a): exact match word boundary + fuzzy match mode"
echo "PHASE A COMPLETE $(date)" >> CODEX_PROGRESS.log

---

# PHASE B: Pagination for Match Results

## Problem
Large Excel files return thousands of rows at once. Need server-side pagination.

## Step B.1 — Update run_match() in match_service.py

Add two new parameters to run_match():

```python
def run_match(
    excel_path: Path,
    pdf_paths: list[Path],
    match_column: str,
    tolerance: float,
    match_type: str,
    page: int = 1,
    page_size: int = 100,
) -> dict:
```

Before the final return, add pagination logic:

```python
    total = len(results)
    matched = sum(1 for r in results if r["status"] == "MATCHED")
    
    # Apply pagination
    page = max(1, page)
    page_size = max(1, min(500, page_size))
    start = (page - 1) * page_size
    end = start + page_size
    paginated_results = results[start:end]
    total_pages = (total + page_size - 1) // page_size if total > 0 else 1
    
    return {
        "results": paginated_results,
        "summary": {
            "total": total,
            "matched": matched,
            "unmatched": total - matched,
            "match_rate": matched / total if total else 0.0,
        },
        "pagination": {
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "has_next": page < total_pages,
            "has_prev": page > 1,
        }
    }
```

## Step B.2 — Update MatchRequest in main.py

Find the MatchRequest class and add:
```python
page: int = 1
page_size: int = 100
```

Find the match_endpoint and pass these to svc_run_match:
```python
return svc_run_match(
    excel_path, pdf_paths, req.match_column, req.tolerance, req.match_type,
    req.page, req.page_size
)
```

## Step B.3 — Add pagination tests to test_match_service.py

```python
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
    assert len(result["results"]) == 5  # 25 total, page 3 of 10 = items 21-25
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
```

## Step B.4 — Verification + Commit
cd backend && source .venv/bin/activate && pytest tests/test_match_service.py -v
All tests pass. Fix any failures.
git add backend/services/match_service.py backend/tests/test_match_service.py backend/main.py
git commit -m "feat(phase-b): pagination for match results"
echo "PHASE B COMPLETE $(date)" >> CODEX_PROGRESS.log

---

# PHASE C: Workpaper Export Service

## Goal
Backend service that bundles all evidence (snips, matches, extractions)
into a single downloadable Excel workpaper file.

## Step C.1 — Create backend/services/workpaper_service.py

```python
from pathlib import Path
from datetime import datetime
import openpyxl
from openpyxl.utils import get_column_letter
from openpyxl.styles import Font, PatternFill, Alignment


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
        max_len = max((len(str(c.value or "")) for c in col_cells), default=8)
        ws.column_dimensions[get_column_letter(col_idx)].width = min(max_len + 2, 60)


def build_workpaper(data: dict, output_path: Path) -> None:
    """
    data = {
      "title": str,
      "created_at": str,
      "snips": [ { "filename": str, "page": int, "text": str, "method": str } ],
      "matches": [ { "row_data": dict, "status": str, "matched_file": str|null } ],
      "extractions": [ { "filename": str, "document_type": str, "fields": dict } ]
    }
    """
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    # === Cover sheet ===
    ws_cover = wb.create_sheet("Cover")
    ws_cover["A1"] = data.get("title", "SnapAudit Workpaper")
    ws_cover["A1"].font = Font(bold=True, size=16)
    ws_cover["A2"] = f"Generated: {data.get('created_at', datetime.utcnow().isoformat())}"
    ws_cover["A3"] = f"Text Snips: {len(data.get('snips', []))}"
    ws_cover["A4"] = f"Match Results: {len(data.get('matches', []))}"
    ws_cover["A5"] = f"Field Extractions: {len(data.get('extractions', []))}"

    # === Text Snips sheet ===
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

    # === Match Results sheet ===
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
            row = [str(row_data.get(k, "")) for k in row_keys] + [status, matched_file]
            ws_matches.append(row)
            fill = green_fill if status == "MATCHED" else red_fill
            for cell in ws_matches[ws_matches.max_row]:
                cell.fill = fill
    else:
        _header_row(ws_matches, ["No match data"])
    _autofit(ws_matches)

    # === Field Extractions sheet ===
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
```

## Step C.2 — Add route to main.py

Add after the existing export routes:

```python
from services.workpaper_service import build_workpaper

class WorkpaperSnip(BaseModel):
    filename: str
    page: int
    text: str
    method: str

class WorkpaperMatch(BaseModel):
    row_data: dict
    status: str
    matched_file: str | None = None

class WorkpaperExtraction(BaseModel):
    filename: str
    document_type: str
    fields: dict

class WorkpaperRequest(BaseModel):
    title: str = "SnapAudit Workpaper"
    created_at: str = ""
    snips: list[WorkpaperSnip] = []
    matches: list[WorkpaperMatch] = []
    extractions: list[WorkpaperExtraction] = []
    output_filename: str = "workpaper.xlsx"

@app.post("/api/export/workpaper")
def export_workpaper_endpoint(req: WorkpaperRequest):
    import datetime
    out_path = OUTPUT_DIR / f"workpaper_{uuid.uuid4().hex}.xlsx"
    data = req.model_dump()
    if not data["created_at"]:
        data["created_at"] = datetime.datetime.utcnow().isoformat()
    build_workpaper(data, out_path)
    return FileResponse(
        str(out_path),
        filename=req.output_filename or "workpaper.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
```

## Step C.3 — Create backend/tests/test_workpaper_service.py

```python
import pytest
from pathlib import Path
import tempfile
import openpyxl
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.workpaper_service import build_workpaper


def test_empty_workpaper_creates_4_sheets():
    data = {"title": "Test", "created_at": "2024-01-01", "snips": [], "matches": [], "extractions": []}
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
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
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Text Snips"]
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0] == ("Filename", "Page", "Method", "Extracted Text")
    assert rows[1][0] == "invoice.pdf"
    assert "Total: $500" in str(rows[1][3])
    assert len(rows) == 3  # header + 2 snips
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
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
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
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Field Extractions"]
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0] == ("Filename", "Document Type", "Field", "Value", "Confidence")
    field_names = [r[2] for r in rows[1:]]
    assert "invoice_number" in field_names
    assert "total_amount" in field_names
    path.unlink()


def test_cover_sheet_has_title():
    data = {"title": "My Audit 2024", "created_at": "2024-01-01", "snips": [], "matches": [], "extractions": []}
    with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as f:
        path = Path(f.name)
    build_workpaper(data, path)
    wb = openpyxl.load_workbook(path)
    ws = wb["Cover"]
    assert ws["A1"].value == "My Audit 2024"
    path.unlink()
```

## Step C.4 — Verification + Commit
cd backend && source .venv/bin/activate && pytest tests/test_workpaper_service.py -v
All 5 tests must pass. Fix any failures.
git add backend/services/workpaper_service.py backend/tests/test_workpaper_service.py backend/main.py
git commit -m "feat(phase-c): workpaper export service with 4-sheet Excel"
echo "PHASE C COMPLETE $(date)" >> CODEX_PROGRESS.log

---

# PHASE D: Tests for fin_service and disclosure_service

Note: fin_service.py and disclosure_service.py are created by Claude Code.
Wait until those files exist before running this phase.
Check by running: ls backend/services/fin_service.py backend/services/disclosure_service.py
If they don't exist yet, sleep 60 and check again (retry up to 10 times).

## Step D.1 — Create backend/tests/test_fin_service.py

```python
import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_sum_check_returns_ai_unavailable_when_no_text():
    from services.fin_service import check_sum_consistency
    with patch("services.fin_service.extract_all_text", return_value=""):
        result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_sum_check_returns_ai_unavailable_on_api_error():
    from services.fin_service import check_sum_consistency
    with patch("services.fin_service.extract_all_text", return_value="Revenue: 100\nExpenses: 80\nProfit: 20"):
        with patch("anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("API error")
            result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_sum_check_parses_valid_response():
    from services.fin_service import check_sum_consistency
    mock_response = '{"checks": [{"description": "Revenue check", "items": ["Revenue: 100"], "expected_total": "100", "calculated_total": "100", "status": "PASS", "page_hint": "page 1"}], "overall_status": "PASS"}'
    with patch("services.fin_service.extract_all_text", return_value="Revenue: 100"):
        with patch("anthropic.Anthropic") as mock_cls:
            msg = MagicMock()
            msg.content = [MagicMock(text=mock_response)]
            mock_cls.return_value.messages.create.return_value = msg
            result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("overall_status") == "PASS"
    assert len(result.get("checks", [])) == 1


def test_cross_reference_returns_error_on_empty():
    from services.fin_service import check_cross_references
    with patch("services.fin_service.extract_all_text", return_value=""):
        result = check_cross_references(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_prior_year_compare_returns_error_when_file_empty():
    from services.fin_service import compare_prior_year
    with patch("services.fin_service.extract_all_text", return_value=""):
        result = compare_prior_year(Path("current.pdf"), Path("prior.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_prior_year_parses_comparisons():
    from services.fin_service import compare_prior_year
    mock_response = '{"comparisons": [{"line_item": "Revenue", "current": "1000", "prior": "800", "change_pct": 25.0, "flag": false}]}'
    with patch("services.fin_service.extract_all_text", return_value="Revenue 1000"):
        with patch("anthropic.Anthropic") as mock_cls:
            msg = MagicMock()
            msg.content = [MagicMock(text=mock_response)]
            mock_cls.return_value.messages.create.return_value = msg
            result = compare_prior_year(Path("current.pdf"), Path("prior.pdf"))
    assert "comparisons" in result
    assert result["comparisons"][0]["line_item"] == "Revenue"
```

## Step D.2 — Create backend/tests/test_disclosure_service.py

```python
import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_get_checklists_returns_list():
    from services.disclosure_service import get_checklists
    result = get_checklists()
    assert isinstance(result, list)
    assert len(result) >= 2
    assert "IFRS_basic" in result
    assert "internal_audit" in result


def test_run_checklist_empty_text_returns_error():
    from services.disclosure_service import run_checklist
    with patch("services.disclosure_service.extract_all_text", return_value=""):
        result = run_checklist(Path("fake.pdf"), ["Is the audit scope defined?"])
    assert result.get("error") == "AI_UNAVAILABLE"


def test_run_checklist_api_error_returns_unavailable():
    from services.disclosure_service import run_checklist
    with patch("services.disclosure_service.extract_all_text", return_value="Some document text"):
        with patch("anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("API down")
            result = run_checklist(Path("fake.pdf"), ["Is the scope defined?"])
    assert result.get("error") == "AI_UNAVAILABLE"


def test_run_checklist_parses_valid_response():
    from services.disclosure_service import run_checklist
    mock_response = '{"results": [{"item": "Is the scope defined?", "status": "MET", "evidence": "Scope defined on page 1", "page_hint": "page 1"}], "summary": {"met": 1, "not_met": 0, "partial": 0, "unclear": 0}}'
    with patch("services.disclosure_service.extract_all_text", return_value="Scope: This audit covers..."):
        with patch("anthropic.Anthropic") as mock_cls:
            msg = MagicMock()
            msg.content = [MagicMock(text=mock_response)]
            mock_cls.return_value.messages.create.return_value = msg
            result = run_checklist(Path("fake.pdf"), ["Is the scope defined?"])
    assert result["summary"]["met"] == 1
    assert result["results"][0]["status"] == "MET"


def test_built_in_ifrs_checklist_has_items():
    from services.disclosure_service import BUILT_IN_CHECKLISTS
    assert "IFRS_basic" in BUILT_IN_CHECKLISTS
    assert len(BUILT_IN_CHECKLISTS["IFRS_basic"]) >= 5


def test_run_checklist_with_multiple_items():
    from services.disclosure_service import run_checklist
    items = ["Item 1", "Item 2", "Item 3"]
    mock_response = '{"results": [{"item": "Item 1", "status": "MET", "evidence": "Found", "page_hint": "p1"}, {"item": "Item 2", "status": "NOT_MET", "evidence": "Not found", "page_hint": ""}, {"item": "Item 3", "status": "UNCLEAR", "evidence": "Cannot determine", "page_hint": ""}], "summary": {"met": 1, "not_met": 1, "partial": 0, "unclear": 1}}'
    with patch("services.disclosure_service.extract_all_text", return_value="Some text"):
        with patch("anthropic.Anthropic") as mock_cls:
            msg = MagicMock()
            msg.content = [MagicMock(text=mock_response)]
            mock_cls.return_value.messages.create.return_value = msg
            result = run_checklist(Path("fake.pdf"), items)
    assert len(result["results"]) == 3
    statuses = [r["status"] for r in result["results"]]
    assert "MET" in statuses
    assert "NOT_MET" in statuses
```

## Step D.3 — Wait for Claude Code's services then run tests

```bash
# Check up to 10 times with 60s wait
for i in $(seq 1 10); do
  if [ -f backend/services/fin_service.py ] && [ -f backend/services/disclosure_service.py ]; then
    echo "Services found, running tests..."
    break
  fi
  echo "Waiting for Claude Code to create service files... attempt $i"
  sleep 60
done
```

Then run:
cd backend && source .venv/bin/activate && pytest tests/test_fin_service.py tests/test_disclosure_service.py -v

If files don't exist after 10 attempts, create stub versions for testing:
(Only if files still missing) Create minimal stubs that import correctly so tests can run.

## Step D.4 — Run ALL tests

cd backend && source .venv/bin/activate && pytest tests/ -v
All tests must pass. Fix any failures.

## Step D.5 — Commit
git add backend/tests/test_fin_service.py backend/tests/test_disclosure_service.py
git commit -m "test(phase-d): comprehensive tests for fin and disclosure services"
echo "PHASE D COMPLETE $(date)" >> CODEX_PROGRESS.log

---

# FINAL: Complete Verification

cd backend && source .venv/bin/activate && pytest tests/ -v
Report results to CODEX_PROGRESS.log:
echo "FINAL TEST RUN $(date)" >> CODEX_PROGRESS.log
pytest tests/ -v >> CODEX_PROGRESS.log 2>&1
echo "ALL CODEX PHASES COMPLETE $(date)" >> CODEX_PROGRESS.log