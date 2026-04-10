# SnapAudit — Claude Code Autonomous Build Agent

## CRITICAL RULES — READ FIRST
- You are running FULLY AUTONOMOUS. Never pause to ask questions.
- Never touch files owned by Codex (listed in FILE OWNERSHIP below).
- After completing each PHASE, immediately run verification, commit, then proceed to next PHASE.
- If a step fails, fix it and retry before moving on. Never skip a failing step.
- Run `npx tsc --noEmit` and `pytest backend/tests/ -q` after every phase.
- If either command fails, fix all errors before proceeding.
- Log your progress by appending to CLAUDE_PROGRESS.log at each phase completion.

## FILE OWNERSHIP — Claude Code owns ONLY these:
### Frontend (all of frontend/src/)
- frontend/src/components/DocuMine.tsx ← MODIFY
- frontend/src/components/FinancialVerify.tsx ← CREATE
- frontend/src/components/DisclosureAgent.tsx ← CREATE
- frontend/src/components/Dashboard.tsx ← CREATE
- frontend/src/components/WorkpaperPanel.tsx ← CREATE
- frontend/src/App.tsx ← MODIFY (add tabs only)
- frontend/src/types.ts ← MODIFY (add types only)
- frontend/src/api/client.ts ← MODIFY (add functions only)

### Backend — new service files only
- backend/services/fin_service.py ← CREATE
- backend/services/disclosure_service.py ← CREATE

### Backend — main.py: ADD new routes only, never remove existing routes
- backend/main.py ← MODIFY (append new routes only)

### DO NOT TOUCH (Codex owns these):
- backend/services/match_service.py
- backend/services/workpaper_service.py
- backend/services/pdf_service.py
- backend/services/excel_service.py
- backend/tests/test_match_service.py
- backend/tests/test_workpaper_service.py

## PROJECT CONTEXT
SnapAudit is a DataSnipper clone. Stack: FastAPI + React/Vite/TypeScript/Tailwind.
Backend: localhost:8000. Frontend: localhost:5173.
Claude API model: always claude-sonnet-4-6, max_tokens: 1000.
API key: os.environ["ANTHROPIC_API_KEY"] — never hardcode.
No `any` TypeScript types. No rounded-full. No gradients. No inline styles.
Sidebar always bg-[#1e1e2e] text-white. Accent: blue-500.
All API calls go through frontend/src/api/client.ts only.
All shared types go in frontend/src/types.ts only.
PDF bbox format: normalized 0.0–1.0 relative to page dimensions.
All services are pure functions, no class state.

## CURRENT STATE (already implemented — do NOT rebuild):
- Text Snip: PDF viewer + drag-select extraction + OCR fallback ✓
- Table Snip: pdfplumber table detection + Excel export ✓  
- Form Extraction: Claude API, 12 doc types ✓
- Document Match: exact/contains/numeric matching ✓
- DocuMine: AI Q&A with source text attribution ✓

---

# PHASE 1: PDF Citation Highlighting in DocuMine

## Goal
When DocuMine returns an answer with source_file + source_page,
show the user WHERE in the PDF the answer came from, visually highlighted.

## Step 1.1 — Add find_quote_bbox to ai_service.py
Open backend/services/ai_service.py and add this function at the bottom:

```python
def find_quote_bbox(pdf_path: Path, page: int, quote: str) -> dict:
    """Find the bounding box of a quote on a PDF page. Returns normalized 0.0-1.0 coords."""
    import re as _re
    if not quote or quote == "N/A":
        return {"found": False, "page": page, "bbox": None}
    try:
        with pdfplumber.open(pdf_path) as pdf:
            if page < 1 or page > len(pdf.pages):
                return {"found": False, "page": page, "bbox": None}
            p = pdf.pages[page - 1]
            w, h = p.width, p.height
            # Try to find words that match the quote
            words = p.extract_words()
            if not words:
                return {"found": False, "page": page, "bbox": None}
            # Build full text with positions
            page_text = p.extract_text() or ""
            # Normalize both for comparison
            clean_quote = _re.sub(r'\s+', ' ', quote.strip().lower())[:100]
            clean_page = _re.sub(r'\s+', ' ', page_text.lower())
            pos = clean_page.find(clean_quote[:40])  # find first 40 chars
            if pos == -1:
                # Try shorter substring
                shorter = clean_quote[:20]
                pos = clean_page.find(shorter)
            if pos == -1:
                return {"found": False, "page": page, "bbox": None}
            # Find words near that text position — use a region covering ~25% of page
            # around the approximate location
            char_ratio = pos / max(len(clean_page), 1)
            approx_y = h * char_ratio
            y0 = max(0, approx_y - h * 0.1)
            y1 = min(h, approx_y + h * 0.15)
            return {
                "found": True,
                "page": page,
                "bbox": {
                    "x0": 0.0,
                    "y0": round(y0 / h, 4),
                    "x1": 1.0,
                    "y1": round(y1 / h, 4),
                }
            }
    except Exception as e:
        return {"found": False, "page": page, "bbox": None, "detail": str(e)}
```

## Step 1.2 — Update query_documents to include citation_bbox
In ai_service.py, modify query_documents() return value:
After building the result dict in _parse_query_response, call find_quote_bbox
and add "citation_bbox" key. Pass the first matching pdf_path for source_file.

Update _parse_query_response signature to also accept pdf_path_map: dict[str, Path] = {}
and at the end, call find_quote_bbox if source_file and source_page are set.

## Step 1.3 — New endpoint in main.py
Add to backend/main.py:

```python
class FindQuoteRequest(BaseModel):
    filename: str
    page: int
    quote: str

@app.post("/api/find-quote")
def find_quote_endpoint(req: FindQuoteRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    from services.ai_service import find_quote_bbox
    return find_quote_bbox(path, req.page, req.quote)
```

## Step 1.4 — Add to frontend/src/types.ts
Add these interfaces:
```typescript
export interface CitationBbox {
  found: boolean;
  page: number;
  bbox: { x0: number; y0: number; x1: number; y1: number } | null;
}
```
Update QueryResponse to add: `citation_bbox?: CitationBbox | null`

## Step 1.5 — Add to frontend/src/api/client.ts
```typescript
export async function findQuoteBbox(filename: string, page: number, quote: string) {
  return request<import("../types").CitationBbox>("/find-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, page, quote }),
  });
}
```

## Step 1.6 — Update DocuMine.tsx
In the answer bubble, after the blockquote source citation, add:
- A "View in PDF" button that appears when source_file and source_page exist
- Clicking it sets state: { showPdf: true, pdfFile: source_file, pdfPage: source_page, quote: source_quote }
- When showPdf is true, render a modal overlay (fixed inset-0 bg-black/50 z-50):
  - Modal content: white rounded p-4 max-w-3xl mx-auto mt-16
  - Inside: page nav (prev/next), close button (top right)
  - PDF canvas rendered using the same pattern as TextSnip.tsx
    (use fetchRawFile + window.pdfjsLib + canvas ref)
  - After rendering the page, call findQuoteBbox(source_file, source_page, source_quote)
  - If result.found and result.bbox: draw yellow SVG overlay rect (bg-yellow-400/40 border-2 border-yellow-500)
    positioned using bbox percentages as absolute positioning over the canvas
  - If not found: show small text "Source location could not be pinpointed on this page"

## Step 1.7 — Verification
Run: cd frontend && npx tsc --noEmit
Run: cd backend && source .venv/bin/activate && pytest tests/ -q
All must pass. Fix any errors before continuing.

## Step 1.8 — Commit
git add -A && git commit -m "feat(phase1): PDF citation highlighting in DocuMine"
echo "PHASE 1 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 2: Financial Statement Verification Tab

## Goal
New tab "Fin. Verify" that runs sum checks, cross-reference checks,
and prior year comparison using Claude AI.

## Step 2.1 — Create backend/services/fin_service.py

Create this file with these three functions:

```python
import os, json
from pathlib import Path
import anthropic
from services.pdf_service import extract_all_text

CLAUDE_MODEL = "claude-sonnet-4-6"

SUM_CHECK_PROMPT = """You are a financial statement auditor.
Identify all line items where numbers should add up to a total.
Check mathematical accuracy. Return ONLY this JSON (no markdown):
{
  "checks": [
    {
      "description": "what is being checked",
      "items": ["description: amount", ...],
      "expected_total": "stated total as string",
      "calculated_total": "your computed sum as string",
      "status": "PASS" or "FAIL" or "UNCERTAIN",
      "page_hint": "approximate location description"
    }
  ],
  "overall_status": "PASS" or "FAIL" or "UNCERTAIN"
}
Only mark FAIL if you are highly confident the math is wrong. Prefer UNCERTAIN if unsure."""

CROSS_REF_PROMPT = """You are a financial statement auditor.
Find numbers that appear in multiple places and verify consistency.
For example: net profit on income statement should match retained earnings movement.
Return ONLY this JSON (no markdown):
{
  "checks": [
    {
      "description": "what cross-reference is being checked",
      "value_a": "first occurrence and location",
      "value_b": "second occurrence and location",
      "status": "CONSISTENT" or "INCONSISTENT" or "UNCERTAIN",
      "note": "brief explanation"
    }
  ],
  "overall_status": "CONSISTENT" or "INCONSISTENT" or "UNCERTAIN"
}"""

PRIOR_YEAR_PROMPT = """You are a financial auditor comparing two years.
Identify matching line items in both documents and compute changes.
Return ONLY this JSON (no markdown):
{
  "comparisons": [
    {
      "line_item": "name of line item",
      "current": "current year value as string",
      "prior": "prior year value as string",
      "change_pct": number or null,
      "flag": true if change > 50% or unexpected, false otherwise
    }
  ]
}"""


def _call_claude(system: str, user_content: str) -> dict:
    try:
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
        msg = client.messages.create(
            model=CLAUDE_MODEL, max_tokens=1000,
            system=system,
            messages=[{"role": "user", "content": user_content}]
        )
        raw = msg.content[0].text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"): raw = raw[4:]
        return json.loads(raw)
    except Exception as e:
        return {"error": "AI_UNAVAILABLE", "detail": str(e)}


def check_sum_consistency(pdf_path: Path) -> dict:
    text = extract_all_text(pdf_path)[:8000]
    if not text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text extracted"}
    return _call_claude(SUM_CHECK_PROMPT, f"Document text:\n{text}")


def check_cross_references(pdf_path: Path) -> dict:
    text = extract_all_text(pdf_path)[:8000]
    if not text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text extracted"}
    return _call_claude(CROSS_REF_PROMPT, f"Document text:\n{text}")


def compare_prior_year(current_pdf: Path, prior_pdf: Path) -> dict:
    current_text = extract_all_text(current_pdf)[:5000]
    prior_text = extract_all_text(prior_pdf)[:5000]
    if not current_text.strip() or not prior_text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text extracted from one or both files"}
    user_content = f"CURRENT YEAR:\n{current_text}\n\nPRIOR YEAR:\n{prior_text}"
    return _call_claude(PRIOR_YEAR_PROMPT, user_content)
```

## Step 2.2 — Add routes to main.py

```python
from services.fin_service import (
    check_sum_consistency as svc_sum_check,
    check_cross_references as svc_cross_ref,
    compare_prior_year as svc_prior_year,
)

class SingleFileRequest(BaseModel):
    filename: str

class TwoFileRequest(BaseModel):
    current_file: str
    prior_file: str

@app.post("/api/financial/sum-check")
def sum_check_endpoint(req: SingleFileRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    result = svc_sum_check(path)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result

@app.post("/api/financial/cross-reference")
def cross_ref_endpoint(req: SingleFileRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    result = svc_cross_ref(path)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result

@app.post("/api/financial/prior-year-compare")
def prior_year_endpoint(req: TwoFileRequest):
    current_path = UPLOAD_DIR / req.current_file
    prior_path = UPLOAD_DIR / req.prior_file
    for p in [current_path, prior_path]:
        if not p.exists():
            raise HTTPException(status_code=404, detail=f"File not found: {p.name}")
    result = svc_prior_year(current_path, prior_path)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result
```

## Step 2.3 — Add types to frontend/src/types.ts

```typescript
export interface FinancialCheck {
  description: string;
  items?: string[];
  expected_total?: string;
  calculated_total?: string;
  value_a?: string;
  value_b?: string;
  status: "PASS" | "FAIL" | "UNCERTAIN" | "CONSISTENT" | "INCONSISTENT";
  page_hint?: string;
  note?: string;
}

export interface FinancialCheckResult {
  checks: FinancialCheck[];
  overall_status: string;
}

export interface PriorYearRow {
  line_item: string;
  current: string;
  prior: string;
  change_pct: number | null;
  flag: boolean;
}

export interface PriorYearResult {
  comparisons: PriorYearRow[];
}
```

## Step 2.4 — Add to frontend/src/api/client.ts

```typescript
export async function runSumCheck(filename: string) {
  return request<import("../types").FinancialCheckResult>("/financial/sum-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function runCrossReference(filename: string) {
  return request<import("../types").FinancialCheckResult>("/financial/cross-reference", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function runPriorYearCompare(current_file: string, prior_file: string) {
  return request<import("../types").PriorYearResult>("/financial/prior-year-compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_file, prior_file }),
  });
}
```

## Step 2.5 — Create frontend/src/components/FinancialVerify.tsx

Build this component with:
- Three section cards side by side (or stacked on narrow screens):
  1. "Sum Checks" card: file selector (PDF only) + "Run Sum Check" button
     Results: each check shows as a row — description | items (collapsed) | expected | calculated | status badge
     Status badge: PASS=green, FAIL=red, UNCERTAIN=yellow
     Overall status shown prominently at top of results
  2. "Cross References" card: same file selector (shared state) + "Run Cross-Reference" button
     Results: same pattern but with value_a | value_b | status
  3. "Prior Year Compare" card: two file selectors (current + prior) + "Compare" button
     Results: table — Line Item | Current | Prior | Change % | Flag
     Flag: ⚠️ badge in red if flag=true, ✓ in green if false
     Change %: red text if negative, green if positive

- All sections show loading spinner (animate-pulse text) while running
- All sections show red dismissible error banner on failure
- No `any` types. All Tailwind. No rounded-full. No gradients.

## Step 2.6 — Add tab to frontend/src/App.tsx
Import FinancialVerify and add to TABS:
```typescript
{ id: "fin", label: "Fin. Verify" }
```
Add to tab content:
```typescript
{activeTab === "fin" && <FinancialVerify selectedFiles={selectedFiles} />}
```
Update Tab type to include "fin".

## Step 2.7 — Verification + Commit
Run: cd frontend && npx tsc --noEmit
Run: cd backend && source .venv/bin/activate && pytest tests/ -q
Fix all errors. Then:
git add -A && git commit -m "feat(phase2): Financial Statement Verification tab"
echo "PHASE 2 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 3: Disclosure Agent Tab

## Goal
New tab "Disclosure" that runs IFRS/custom checklists against documents.

## Step 3.1 — Create backend/services/disclosure_service.py

```python
import os, json
from pathlib import Path
import anthropic
from services.pdf_service import extract_all_text

CLAUDE_MODEL = "claude-sonnet-4-6"

BUILT_IN_CHECKLISTS = {
    "IFRS_basic": [
        "Does the document disclose the basis of preparation?",
        "Are accounting policies disclosed?",
        "Is the reporting period clearly stated?",
        "Are comparative figures provided for the prior period?",
        "Is there a going concern disclosure?",
        "Are related party transactions disclosed?",
        "Is the functional currency stated?",
        "Are contingent liabilities disclosed or noted as nil?",
        "Is revenue recognition policy disclosed?",
        "Are key judgements and estimates disclosed?",
    ],
    "internal_audit": [
        "Is the audit scope clearly defined?",
        "Are key risks identified and ranked?",
        "Are findings ranked by severity?",
        "Is management response included for each finding?",
        "Are action owners specified?",
        "Are remediation deadlines specified?",
        "Is the audit methodology described?",
        "Are prior audit findings followed up?",
    ],
}

CHECKLIST_PROMPT = """You are an audit compliance checker.
For each checklist item, determine if the document satisfies it.
Return ONLY this JSON (no markdown):
{
  "results": [
    {
      "item": "exact checklist item text",
      "status": "MET" or "NOT_MET" or "PARTIAL" or "UNCLEAR",
      "evidence": "direct quote or description of where/how requirement is met, or why not",
      "page_hint": "approximate page or section reference"
    }
  ],
  "summary": { "met": int, "not_met": int, "partial": int, "unclear": int }
}
Base answers ONLY on document content. Use UNCLEAR if you cannot determine."""


def get_checklists() -> list[str]:
    return list(BUILT_IN_CHECKLISTS.keys())


def run_checklist(pdf_path: Path, items: list[str]) -> dict:
    text = extract_all_text(pdf_path)[:10000]
    if not text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text extracted"}
    checklist_text = "\n".join(f"{i+1}. {item}" for i, item in enumerate(items))
    user_content = f"CHECKLIST ITEMS:\n{checklist_text}\n\nDOCUMENT:\n{text}"
    try:
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
        msg = client.messages.create(
            model=CLAUDE_MODEL, max_tokens=1000,
            system=CHECKLIST_PROMPT,
            messages=[{"role": "user", "content": user_content}]
        )
        raw = msg.content[0].text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"): raw = raw[4:]
        return json.loads(raw)
    except Exception as e:
        return {"error": "AI_UNAVAILABLE", "detail": str(e)}
```

## Step 3.2 — Add routes to main.py

```python
from services.disclosure_service import (
    get_checklists as svc_get_checklists,
    run_checklist as svc_run_checklist,
    BUILT_IN_CHECKLISTS,
)

@app.get("/api/disclosure/checklists")
def list_checklists():
    return {"checklists": svc_get_checklists()}

class DisclosureRequest(BaseModel):
    filename: str
    checklist_name: str | None = None
    custom_items: list[str] | None = None

@app.post("/api/disclosure/run")
def disclosure_endpoint(req: DisclosureRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    if req.checklist_name:
        if req.checklist_name not in BUILT_IN_CHECKLISTS:
            raise HTTPException(status_code=400, detail="Unknown checklist")
        items = BUILT_IN_CHECKLISTS[req.checklist_name]
    elif req.custom_items:
        items = req.custom_items
    else:
        raise HTTPException(status_code=400, detail="Provide checklist_name or custom_items")
    result = svc_run_checklist(path, items)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result
```

## Step 3.3 — Add types to frontend/src/types.ts

```typescript
export interface DisclosureItem {
  item: string;
  status: "MET" | "NOT_MET" | "PARTIAL" | "UNCLEAR";
  evidence: string;
  page_hint: string;
}

export interface DisclosureResult {
  results: DisclosureItem[];
  summary: { met: number; not_met: number; partial: number; unclear: number };
}
```

## Step 3.4 — Add to frontend/src/api/client.ts

```typescript
export async function getDisclosureChecklists() {
  return request<{ checklists: string[] }>("/disclosure/checklists");
}

export async function runDisclosureCheck(
  filename: string,
  checklist_name: string | null,
  custom_items: string[] | null,
) {
  return request<import("../types").DisclosureResult>("/disclosure/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, checklist_name, custom_items }),
  });
}
```

## Step 3.5 — Create frontend/src/components/DisclosureAgent.tsx

Build this component:
- File selector (PDF only)
- Toggle: two radio-style buttons "Built-in Checklist" | "Custom Checklist"
- If built-in: dropdown populated from getDisclosureChecklists() API call on mount
- If custom: textarea placeholder="Enter one requirement per line..."
  Parse by splitting on newlines, filter empty lines
- "Run Disclosure Check" button (disabled if no file or no checklist selected)
- Summary bar (shows after results): "X/Y requirements met" as colored progress bar
  green portion = met, yellow = partial, red = not_met, gray = unclear
- Results table: # | Requirement | Status | Evidence | Location
  Status badges: MET=green, NOT_MET=red, PARTIAL=yellow, UNCLEAR=gray
  Evidence: truncated to 80 chars with "Show more" toggle
- CSV Export button (client-side, no API):
  Generate CSV string from results and trigger download via URL.createObjectURL
  Columns: Item,Status,Evidence,Page Hint

## Step 3.6 — Add tab to App.tsx
```typescript
{ id: "disclosure", label: "Disclosure" }
```
Update Tab type. Add:
```typescript
{activeTab === "disclosure" && <DisclosureAgent selectedFiles={selectedFiles} />}
```

## Step 3.7 — Verification + Commit
Run: cd frontend && npx tsc --noEmit
Run: cd backend && source .venv/bin/activate && pytest tests/ -q
Fix all errors. Then:
git add -A && git commit -m "feat(phase3): Disclosure Agent tab with IFRS checklist"
echo "PHASE 3 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# PHASE 4: Dashboard Tab

## Goal
Overview dashboard showing stats across all uploaded files.

## Step 4.1 — Add dashboard endpoint to main.py

```python
@app.get("/api/dashboard/stats")
def dashboard_stats():
    pdf_files = [f for f in UPLOAD_DIR.iterdir() if f.suffix.lower() == ".pdf"]
    excel_files = [f for f in UPLOAD_DIR.iterdir() if f.suffix.lower() in {".xlsx", ".xls"}]
    output_files = list(OUTPUT_DIR.iterdir()) if OUTPUT_DIR.exists() else []
    total_size = sum(f.stat().st_size for f in UPLOAD_DIR.iterdir() if f.is_file())
    return {
        "pdf_count": len(pdf_files),
        "excel_count": len(excel_files),
        "output_count": len(output_files),
        "total_size_mb": round(total_size / 1024 / 1024, 2),
        "pdf_files": [{"name": f.name, "size_mb": round(f.stat().st_size/1024/1024, 2)} for f in pdf_files],
    }
```

## Step 4.2 — Add types + client

In types.ts:
```typescript
export interface DashboardStats {
  pdf_count: number;
  excel_count: number;
  output_count: number;
  total_size_mb: number;
  pdf_files: Array<{ name: string; size_mb: number }>;
}
```

In client.ts:
```typescript
export async function getDashboardStats() {
  return request<import("../types").DashboardStats>("/dashboard/stats");
}
```

## Step 4.3 — Create frontend/src/components/Dashboard.tsx

On mount, call getDashboardStats() and display:
- 4 stat cards in a 2x2 grid:
  - PDFs uploaded (blue)
  - Excel files (green)
  - Exports generated (purple)
  - Total storage used (gray)
- A feature guide below the cards — 5 cards one per feature:
  Text Snip | Table Snip | Form Extraction | Document Match | DocuMine
  Each card: icon + name + one-line description + "Go to tab" button
  Clicking "Go to tab" should be a no-op for now (can add tab navigation later)
- Below that: list of uploaded PDF files with their sizes

No loading skeleton needed — just show a spinner (animate-spin border-4 border-blue-500 
border-t-transparent rounded w-8 h-8) while fetching.

## Step 4.4 — Add tab to App.tsx
```typescript
{ id: "dashboard", label: "Dashboard" }
```
Make Dashboard the DEFAULT tab (change initial state):
```typescript
const [activeTab, setActiveTab] = useState<Tab>("dashboard");
```
Add: `{activeTab === "dashboard" && <Dashboard />}`

## Step 4.5 — Verification + Commit
Run: cd frontend && npx tsc --noEmit
Run: cd backend && source .venv/bin/activate && pytest tests/ -q
Fix all errors. Then:
git add -A && git commit -m "feat(phase4): Dashboard overview tab"
echo "PHASE 4 COMPLETE $(date)" >> CLAUDE_PROGRESS.log

---

# FINAL: Full System Verification

## Run complete checks
cd backend && source .venv/bin/activate && pytest tests/ -v
cd frontend && npx tsc --noEmit
cd frontend && npm run build

If build fails: fix all errors.
If tests fail: fix all failures.

## Final commit
git add -A
git commit -m "feat: SnapAudit complete — all phases verified"
echo "ALL PHASES COMPLETE $(date)" >> CLAUDE_PROGRESS.log
echo "BUILD SUCCESSFUL" >> CLAUDE_PROGRESS.log

## Done
Claude Code work is complete. All 4 phases implemented and verified.