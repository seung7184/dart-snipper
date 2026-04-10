# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview
SnapAudit is a web-based document intelligence tool.
Upload PDFs and Excel files, then extract, match, and query data using AI.
DataSnipper-inspired. Personal project / experiment.

---

## Tech Stack

### Backend
- Python 3.11+ + FastAPI + uvicorn
- PDF: pdfplumber (primary), pdf2image + pytesseract (OCR fallback)
- Excel: openpyxl, pandas
- AI: Anthropic Claude API (claude-sonnet-4-20250514)
- Storage: local filesystem only (./backend/uploads/, ./backend/outputs/)
- No database

### Frontend
- React 18 + TypeScript + Vite
- Tailwind CSS only (no other CSS frameworks)
- No state management library — React useState/useContext only

### Ports
- Backend: http://localhost:8000
- Frontend: http://localhost:5173
- CORS: allow http://localhost:5173 only

---

## Project Structure
```
snapaudit/
├── CLAUDE.md                        ← this file, DO NOT TOUCH
├── backend/
│   ├── main.py                      ← FastAPI app + all routes
│   ├── services/
│   │   ├── pdf_service.py           ← pdfplumber + OCR
│   │   ├── excel_service.py         ← openpyxl read/write
│   │   ├── match_service.py         ← document matching logic
│   │   └── ai_service.py            ← Claude API calls
│   ├── uploads/                     ← uploaded files (auto-created)
│   ├── outputs/                     ← exported files (auto-created)
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.tsx                  ← tab routing only
    │   ├── components/
    │   │   ├── Sidebar.tsx
    │   │   ├── TextSnip.tsx
    │   │   ├── TableSnip.tsx
    │   │   ├── FormExtraction.tsx
    │   │   ├── MatchPanel.tsx
    │   │   └── DocuMine.tsx
    │   ├── api/
    │   │   └── client.ts            ← all fetch calls here, nowhere else
    │   └── types.ts                 ← all shared TypeScript types
    └── package.json
```

---

## API Endpoints
```
POST   /api/upload
GET    /api/files
DELETE /api/files/{filename}

POST   /api/extract/region           ← Text Snip (+ OCR fallback)
POST   /api/extract/page-text

POST   /api/extract/tables           ← Table Snip
POST   /api/export/tables

POST   /api/extract/fields           ← Form Extraction (AI)
POST   /api/export/fields

GET    /api/files/excel-columns
POST   /api/match                    ← Document Matching
POST   /api/export/match

POST   /api/query                    ← DocuMine Q&A
```

---

## Coding Rules

### General
- Never use `any` in TypeScript — always type explicitly
- All API calls go through `src/api/client.ts` — no direct fetch() in components
- All shared types go in `src/types.ts`
- Run `npx tsc --noEmit` after every change — zero errors required

### Styling
- Tailwind CSS only — no inline styles, no CSS files (except index.css for base)
- Sidebar: always `bg-[#1e1e2e] text-white` regardless of anything else
- Accent color: `blue-500` (#3b82f6)
- No `rounded-full` anywhere — use `rounded` or `rounded-md` only
- No gradients
- Matched rows: `bg-green-50 text-green-800`
- Unmatched rows: `bg-red-50 text-red-800`
- DocuMine source quotes: `bg-yellow-50 border-l-4 border-yellow-400`

### Python
- All services are pure functions — no class state
- Always use `pathlib.Path` not `os.path`
- File size limit: 20MB — enforce in `/api/upload`
- Uploads dir: `Path(__file__).parent / "uploads"` — create if not exists
- Outputs dir: `Path(__file__).parent / "outputs"` — create if not exists
- Never hardcode paths

### Claude API calls (ai_service.py)
- Model: always `claude-sonnet-4-6`
- max_tokens: 1000
- API key: `os.environ["ANTHROPIC_API_KEY"]` — never hardcode
- Always wrap in try/except — return 503 on failure

---

## Error Handling Rules

| Situation | Response |
|---|---|
| Scanned PDF (no text) | Auto-run OCR, return `method: "ocr"` badge — never error |
| OCR not installed | Return `{ error: "OCR_UNAVAILABLE" }` |
| Claude API failure | Return HTTP 503 `{ error: "AI_UNAVAILABLE" }` |
| Wrong file type | Return HTTP 415 |
| File too large (>20MB) | Return HTTP 413 |
| Frontend error | Red dismissible banner at top of main area |

---

## DO NOT TOUCH
- `CLAUDE.md` — this file
- `.env` file
- `backend/uploads/` and `backend/outputs/` directory contents
- Any file the user explicitly marks as frozen

---

## Common Commands
```bash
# Backend
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev

# Type check (run after every change)
cd frontend && npx tsc --noEmit

# OCR dependency (macOS)
brew install tesseract

# OCR dependency (Ubuntu)
sudo apt install tesseract-ocr
```

---

## Build Order (for initial setup)
1. FastAPI skeleton + file upload/list/delete + Sidebar
2. Text Snip (pdfplumber region + OCR fallback)
3. Table Snip (extract all tables + export)
4. Form Extraction (Claude API, 12 doc types)
5. Document Matching
6. DocuMine Q&A
7. Wire all tabs in App.tsx, end-to-end test

Complete and verify each step before moving to the next.

---

## Lessons Learned
<!-- 실수와 정답 패턴 모두 기록 -->
<!-- 형식: YYYY-MM-DD Mistake: [무엇] → Fix: [어떻게] -->
<!-- 형식: YYYY-MM-DD Pattern: [무엇이 잘 됐는지] -->

## Current Status (2026-04)
All 5 core features are implemented and functional:
- Text Snip: PDF viewer with drag-select extraction + OCR fallback
- Table Snip: pdfplumber table detection + Excel export
- Form Extraction: Claude API, 12 document types, editable results
- Document Match: exact/contains/numeric modes, Excel ↔ PDF
- DocuMine: AI Q&A with source attribution

## Next Priority Features
1. PDF citation highlighting (show AI answer location visually in PDF)
2. Financial Statement Verification (sum checks, consistency)
3. Disclosure Agent (IFRS/GAAP checklist against document)
4. Workpaper export (all evidence in one file)
5. Dashboard tab

## Known Constraints
- No database — all state in localStorage or session; files on filesystem only
- No auth system — single user assumed
- Frontend uses pdf.js 3.11.174 via CDN — do NOT upgrade without testing
- Backend bbox format: percentage-based (0.0–1.0) normalized to page dimensions
- Frontend bbox drawn as percentage overlay on canvas — keep this consistent