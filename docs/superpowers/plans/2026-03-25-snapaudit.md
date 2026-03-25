# SnapAudit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build SnapAudit — a DataSnipper-inspired web app to upload PDFs/Excel files, then extract, match, and query data using AI.

**Architecture:** FastAPI backend (Python 3.11+) with service modules for PDF/Excel/AI processing, plus a React 18 + TypeScript + Vite frontend. All data stored on local filesystem; no database. AI features call Anthropic Claude API (`claude-sonnet-4-6`).

**Tech Stack:** FastAPI, uvicorn, pdfplumber, pdf2image, pytesseract, openpyxl, pandas, anthropic; React 18, TypeScript, Vite, Tailwind CSS, pdf.js (CDN).

---

## File Map

### Backend
- Create: `backend/main.py` — FastAPI app, all routes, CORS config
- Create: `backend/requirements.txt` — all Python dependencies
- Create: `backend/services/pdf_service.py` — pdfplumber extraction + OCR fallback
- Create: `backend/services/excel_service.py` — openpyxl read/write
- Create: `backend/services/match_service.py` — document matching logic
- Create: `backend/services/ai_service.py` — Claude API calls
- Create: `backend/tests/test_pdf_service.py`
- Create: `backend/tests/test_excel_service.py`
- Create: `backend/tests/test_match_service.py`
- Create: `backend/tests/test_api.py` — integration tests for API routes

### Frontend
- Create: `frontend/package.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/tsconfig.json`
- Create: `frontend/index.html`
- Create: `frontend/tailwind.config.js`
- Create: `frontend/postcss.config.js`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/App.tsx` — tab routing only
- Create: `frontend/src/types.ts` — all shared TypeScript types
- Create: `frontend/src/api/client.ts` — all fetch calls
- Create: `frontend/src/components/Sidebar.tsx`
- Create: `frontend/src/components/TextSnip.tsx`
- Create: `frontend/src/components/TableSnip.tsx`
- Create: `frontend/src/components/FormExtraction.tsx`
- Create: `frontend/src/components/MatchPanel.tsx`
- Create: `frontend/src/components/DocuMine.tsx`
- Create: `frontend/src/index.css` — Tailwind base directives only

---

## Task 1: Backend Project Scaffold

**Files:**
- Create: `backend/requirements.txt`
- Create: `backend/main.py`
- Create: `backend/services/__init__.py`
- Create: `backend/tests/__init__.py`
- Create: `backend/tests/test_api.py` (health check only)

- [ ] **Step 1: Create `backend/requirements.txt`**

```
fastapi==0.111.0
uvicorn[standard]==0.29.0
python-multipart==0.0.9
pdfplumber==0.11.0
pdf2image==1.17.0
pytesseract==0.3.10
openpyxl==3.1.2
pandas==2.2.2
anthropic==0.28.0
pytest==8.2.0
httpx==0.27.0
pytest-asyncio==0.23.6
Pillow==10.3.0
```

- [ ] **Step 2: Install dependencies**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Expected: all packages install without error.

- [ ] **Step 3: Create empty `__init__` files**

```bash
mkdir -p backend/services backend/tests
touch backend/services/__init__.py backend/tests/__init__.py
```

- [ ] **Step 4: Create `backend/main.py` skeleton**

```python
import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

UPLOAD_DIR = Path(__file__).parent / "uploads"
OUTPUT_DIR = Path(__file__).parent / "outputs"
UPLOAD_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)

app = FastAPI(title="SnapAudit")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}
```

- [ ] **Step 5: Write health-check test in `backend/tests/test_api.py`**

```python
import pytest
from httpx import AsyncClient, ASGITransport
from main import app


@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
```

- [ ] **Step 6: Run the test**

```bash
cd backend
source .venv/bin/activate
pytest tests/test_api.py -v
```

Expected: `test_health PASSED`

- [ ] **Step 7: Verify server starts**

```bash
uvicorn main:app --reload --port 8000
```

Expected: `Application startup complete.` — visit http://localhost:8000/api/health → `{"status":"ok"}`

Stop server with Ctrl+C.

- [ ] **Step 8: Commit**

```bash
git add backend/
git commit -m "feat: backend project scaffold with health check"
```

---

## Task 2: File Upload / List / Delete Endpoints

**Files:**
- Modify: `backend/main.py` — add /api/upload, /api/files, /api/files/{filename}
- Modify: `backend/tests/test_api.py` — add upload/list/delete tests

- [ ] **Step 1: Write failing tests**

Append to `backend/tests/test_api.py`:

```python
import io
from pathlib import Path


@pytest.mark.asyncio
async def test_upload_pdf():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        fake_pdf = io.BytesIO(b"%PDF-1.4 fake content")
        resp = await client.post(
            "/api/upload",
            files={"file": ("test.pdf", fake_pdf, "application/pdf")},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["filename"] == "test.pdf"
    assert data["type"] == "pdf"


@pytest.mark.asyncio
async def test_upload_rejects_wrong_type():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/upload",
            files={"file": ("test.txt", io.BytesIO(b"hello"), "text/plain")},
        )
    assert resp.status_code == 415


@pytest.mark.asyncio
async def test_list_files():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/files")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_delete_file():
    # Upload first, then delete
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        fake_pdf = io.BytesIO(b"%PDF-1.4 fake content")
        upload = await client.post(
            "/api/upload",
            files={"file": ("todel.pdf", fake_pdf, "application/pdf")},
        )
        assert upload.status_code == 200
        resp = await client.delete("/api/files/todel.pdf")
    assert resp.status_code == 200
```

- [ ] **Step 2: Run to confirm failure**

```bash
pytest tests/test_api.py::test_upload_pdf -v
```

Expected: FAIL with 404 or connection error (route doesn't exist yet).

- [ ] **Step 3: Implement routes in `backend/main.py`**

Add these imports at the top:

```python
import datetime
from fastapi import File, UploadFile, HTTPException
from fastapi.responses import JSONResponse
```

Add routes after the health check:

```python
ALLOWED_EXTENSIONS = {".pdf", ".xlsx", ".xls"}
MAX_SIZE_BYTES = 20 * 1024 * 1024  # 20MB


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    suffix = Path(file.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    content = await file.read()
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(status_code=413, detail="File too large (max 20MB)")
    dest = UPLOAD_DIR / file.filename
    dest.write_bytes(content)
    file_type = "pdf" if suffix == ".pdf" else "excel"
    return {
        "filename": file.filename,
        "type": file_type,
        "size_bytes": len(content),
        "uploaded_at": datetime.datetime.utcnow().isoformat(),
    }


@app.get("/api/files")
def list_files():
    files = []
    for f in UPLOAD_DIR.iterdir():
        if f.suffix.lower() in ALLOWED_EXTENSIONS:
            file_type = "pdf" if f.suffix.lower() == ".pdf" else "excel"
            files.append({
                "filename": f.name,
                "type": file_type,
                "size_bytes": f.stat().st_size,
            })
    return files


@app.delete("/api/files/{filename}")
def delete_file(filename: str):
    target = UPLOAD_DIR / filename
    if not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    target.unlink()
    return {"deleted": filename}
```

- [ ] **Step 4: Run all tests**

```bash
pytest tests/test_api.py -v
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/main.py backend/tests/test_api.py
git commit -m "feat: file upload, list, delete endpoints"
```

---

## Task 3: Frontend Scaffold + Sidebar

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/vite.config.ts`
- Create: `frontend/tsconfig.json`
- Create: `frontend/index.html`
- Create: `frontend/tailwind.config.js`
- Create: `frontend/postcss.config.js`
- Create: `frontend/src/main.tsx`
- Create: `frontend/src/index.css`
- Create: `frontend/src/types.ts`
- Create: `frontend/src/api/client.ts`
- Create: `frontend/src/App.tsx`
- Create: `frontend/src/components/Sidebar.tsx`

- [ ] **Step 1: Scaffold frontend**

```bash
cd frontend
npm create vite@latest . -- --template react-ts
# When asked "Current directory is not empty..." choose "Ignore files and continue"
npm install
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
npm install pdfjs-dist
```

- [ ] **Step 2: Configure Tailwind — `frontend/tailwind.config.js`**

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```

- [ ] **Step 3: `frontend/src/index.css`** (replace all content)

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 4: `frontend/src/types.ts`**

```typescript
export interface UploadedFile {
  filename: string;
  type: "pdf" | "excel";
  size_bytes: number;
}

export interface SnipResult {
  text: string;
  method: "pdfplumber" | "ocr";
  page_number: number;
}

export interface ExtractedTable {
  page_number: number;
  table_index: number;
  headers: string[];
  rows: string[][];
}

export interface TablesResponse {
  tables: ExtractedTable[];
  total_count: number;
}

export interface FieldValue {
  value: string;
  confidence: number;
}

export interface FormExtractionResult {
  document_type: string;
  confidence: number;
  fields: Record<string, FieldValue | FieldValue[]>;
}

export interface MatchResult {
  row_data: Record<string, string | number>;
  status: "MATCHED" | "UNMATCHED";
  matched_file: string | null;
}

export interface MatchResponse {
  results: MatchResult[];
  summary: {
    total: number;
    matched: number;
    unmatched: number;
    match_rate: number;
  };
}

export interface QueryResponse {
  answer: string;
  source_quote: string;
  source_file: string;
  source_page: number;
  confidence: "high" | "medium" | "low";
}

export interface ExcelColumnsResponse {
  columns: string[];
  preview_rows: (string | number)[][];
}
```

- [ ] **Step 5: `frontend/src/api/client.ts`**

```typescript
const BASE = "http://localhost:8000/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${BASE}${path}`, init);
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error(body.detail ?? `HTTP ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

export async function listFiles() {
  return request<import("../types").UploadedFile[]>("/files");
}

export async function uploadFile(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return request<import("../types").UploadedFile>("/upload", { method: "POST", body: fd });
}

export async function deleteFile(filename: string) {
  return request<{ deleted: string }>(`/files/${encodeURIComponent(filename)}`, { method: "DELETE" });
}

export async function extractRegion(payload: {
  filename: string;
  page_number: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}) {
  return request<import("../types").SnipResult>("/extract/region", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function extractPageText(filename: string, page_number: number) {
  return request<{ text: string; page_number: number }>("/extract/page-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, page_number }),
  });
}

export async function extractTables(filename: string) {
  return request<import("../types").TablesResponse>("/extract/tables", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function exportTables(filename: string, selected_table_indices: number[]) {
  const resp = await fetch(`${BASE}/export/tables`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, selected_table_indices }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function extractFields(filename: string, document_type: string) {
  return request<import("../types").FormExtractionResult>("/extract/fields", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, document_type }),
  });
}

export async function exportFields(fields: Record<string, import("../types").FieldValue | import("../types").FieldValue[]>, output_filename: string) {
  const resp = await fetch(`${BASE}/export/fields`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields, output_filename }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function getExcelColumns(filename: string) {
  return request<import("../types").ExcelColumnsResponse>(`/files/excel-columns?filename=${encodeURIComponent(filename)}`);
}

export async function runMatch(payload: {
  excel_file: string;
  pdf_files: string[];
  match_column: string;
  tolerance: number;
  match_type: "exact" | "contains" | "numeric";
}) {
  return request<import("../types").MatchResponse>("/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function exportMatch(results: import("../types").MatchResult[], output_filename: string) {
  const resp = await fetch(`${BASE}/export/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ results, output_filename }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function queryDocuments(pdf_files: string[], question: string) {
  return request<import("../types").QueryResponse>("/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pdf_files, question }),
  });
}
```

- [ ] **Step 6: `frontend/src/components/Sidebar.tsx`**

```tsx
import { useEffect, useRef, useState } from "react";
import { listFiles, uploadFile, deleteFile } from "../api/client";
import type { UploadedFile } from "../types";

interface SidebarProps {
  selectedFiles: string[];
  onSelectionChange: (files: string[]) => void;
}

export default function Sidebar({ selectedFiles, onSelectionChange }: SidebarProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function reload() {
    try {
      const data = await listFiles();
      setFiles(data);
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => { reload(); }, []);

  async function handleUpload(fileList: FileList | null) {
    if (!fileList) return;
    for (const f of Array.from(fileList)) {
      try {
        await uploadFile(f);
      } catch (e) {
        setError(String(e));
      }
    }
    reload();
  }

  async function handleDelete(filename: string) {
    try {
      await deleteFile(filename);
      onSelectionChange(selectedFiles.filter((f) => f !== filename));
      reload();
    } catch (e) {
      setError(String(e));
    }
  }

  function toggleSelect(filename: string) {
    if (selectedFiles.includes(filename)) {
      onSelectionChange(selectedFiles.filter((f) => f !== filename));
    } else {
      onSelectionChange([...selectedFiles, filename]);
    }
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  }

  return (
    <div className="w-64 min-h-screen bg-[#1e1e2e] text-white flex flex-col shrink-0">
      <div className="p-4 border-b border-white/10">
        <h1 className="text-lg font-bold text-blue-400">SnapAudit</h1>
      </div>

      {/* Drop zone */}
      <div
        className={`m-3 border-2 border-dashed rounded p-4 text-center cursor-pointer text-sm transition-colors ${dragging ? "border-blue-400 bg-blue-500/10" : "border-white/20 hover:border-white/40"}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleUpload(e.dataTransfer.files); }}
      >
        <p className="text-white/60">Drop PDF or Excel</p>
        <p className="text-white/40 text-xs">or click to browse</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls"
          className="hidden"
          onChange={(e) => handleUpload(e.target.files)}
        />
      </div>

      {error && (
        <div className="mx-3 mb-2 bg-red-500/20 text-red-300 text-xs p-2 rounded">
          {error}
          <button className="ml-2 underline" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {files.length === 0 && (
          <p className="text-white/30 text-xs text-center mt-4">No files uploaded yet</p>
        )}
        {files.map((f) => {
          const selected = selectedFiles.includes(f.filename);
          return (
            <div
              key={f.filename}
              onClick={() => toggleSelect(f.filename)}
              className={`flex items-center gap-2 p-2 rounded cursor-pointer group ${selected ? "bg-blue-500/20 border border-blue-500/50" : "hover:bg-white/5"}`}
            >
              <span className="text-lg shrink-0">{f.type === "pdf" ? "📄" : "📊"}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{f.filename}</p>
                <p className="text-xs text-white/40">{formatSize(f.size_bytes)}</p>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); handleDelete(f.filename); }}
                className="hidden group-hover:block text-white/40 hover:text-red-400 text-xs shrink-0"
              >
                🗑
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 7: `frontend/src/App.tsx` (initial stub — 5 empty tabs)**

```tsx
import { useState } from "react";
import Sidebar from "./components/Sidebar";

type Tab = "text" | "table" | "form" | "match" | "mine";

const TABS: { id: Tab; label: string }[] = [
  { id: "text", label: "Text Snip" },
  { id: "table", label: "Table Snip" },
  { id: "form", label: "Form Extraction" },
  { id: "match", label: "Document Match" },
  { id: "mine", label: "DocuMine" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("text");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar selectedFiles={selectedFiles} onSelectionChange={setSelectedFiles} />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Tab bar */}
        <div className="border-b border-gray-200 px-4 flex gap-0 bg-white">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === t.id
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Tab content */}
        <div className="flex-1 overflow-auto bg-white p-6">
          {activeTab === "text" && <p className="text-gray-400 text-sm">Text Snip — coming soon</p>}
          {activeTab === "table" && <p className="text-gray-400 text-sm">Table Snip — coming soon</p>}
          {activeTab === "form" && <p className="text-gray-400 text-sm">Form Extraction — coming soon</p>}
          {activeTab === "match" && <p className="text-gray-400 text-sm">Document Match — coming soon</p>}
          {activeTab === "mine" && <p className="text-gray-400 text-sm">DocuMine — coming soon</p>}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: `frontend/src/main.tsx`** (replace default content)

```tsx
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

- [ ] **Step 9: Type check**

```bash
cd frontend
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 10: Verify UI runs**

```bash
npm run dev
```

Open http://localhost:5173 — sidebar with "SnapAudit", 5 tabs, drop zone visible.

- [ ] **Step 11: Commit**

```bash
git add frontend/
git commit -m "feat: frontend scaffold + Sidebar component"
```

---

## Task 4: PDF Service (pdfplumber + OCR)

**Files:**
- Create: `backend/services/pdf_service.py`
- Create: `backend/tests/test_pdf_service.py`
- Modify: `backend/main.py` — add /api/extract/region and /api/extract/page-text

- [ ] **Step 1: Create `backend/services/pdf_service.py`**

```python
from pathlib import Path
import pdfplumber


def extract_region(
    pdf_path: Path,
    page_number: int,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
) -> dict:
    """Extract text from a bounding box (percentages 0.0–1.0) on a PDF page."""
    with pdfplumber.open(pdf_path) as pdf:
        page = pdf.pages[page_number - 1]
        w, h = page.width, page.height
        bbox = (x0 * w, y0 * h, x1 * w, y1 * h)
        cropped = page.within_bbox(bbox)
        text = cropped.extract_text() or ""

    if text.strip():
        return {"text": text.strip(), "method": "pdfplumber", "page_number": page_number}

    # OCR fallback
    try:
        from pdf2image import convert_from_path
        import pytesseract
        from PIL import Image

        images = convert_from_path(pdf_path, dpi=200, first_page=page_number, last_page=page_number)
        img = images[0]
        iw, ih = img.size
        crop_box = (int(x0 * iw), int(y0 * ih), int(x1 * iw), int(y1 * ih))
        cropped_img = img.crop(crop_box)
        ocr_text = pytesseract.image_to_string(cropped_img).strip()
        return {"text": ocr_text, "method": "ocr", "page_number": page_number}
    except ImportError:
        return {"error": "OCR_UNAVAILABLE", "text": "", "method": "ocr", "page_number": page_number}


def extract_page_text(pdf_path: Path, page_number: int) -> str:
    """Extract full text from a single page."""
    with pdfplumber.open(pdf_path) as pdf:
        page = pdf.pages[page_number - 1]
        return page.extract_text() or ""


def extract_all_text(pdf_path: Path) -> str:
    """Extract text from all pages concatenated."""
    with pdfplumber.open(pdf_path) as pdf:
        return "\n\n".join(p.extract_text() or "" for p in pdf.pages)


def extract_all_tables(pdf_path: Path) -> list[dict]:
    """Extract all tables from all pages. Returns list of table dicts."""
    results = []
    with pdfplumber.open(pdf_path) as pdf:
        for page_idx, page in enumerate(pdf.pages):
            tables = page.extract_tables()
            for table_idx, raw_table in enumerate(tables):
                if not raw_table or len(raw_table) == 0:
                    continue
                first_row = raw_table[0]
                all_strings = all(isinstance(c, str) for c in first_row if c is not None)
                has_no_numbers = not any(
                    isinstance(c, str) and c.replace(".", "").replace("-", "").isdigit()
                    for c in first_row
                    if c is not None
                )
                if all_strings and has_no_numbers:
                    headers = [str(c) if c is not None else "" for c in first_row]
                    rows = [
                        [str(cell) if cell is not None else "" for cell in row]
                        for row in raw_table[1:]
                    ]
                else:
                    headers = [f"Column {i + 1}" for i in range(len(first_row))]
                    rows = [
                        [str(cell) if cell is not None else "" for cell in row]
                        for row in raw_table
                    ]
                results.append({
                    "page_number": page_idx + 1,
                    "table_index": table_idx,
                    "headers": headers,
                    "rows": rows,
                })
    return results
```

- [ ] **Step 2: Create `backend/tests/test_pdf_service.py`**

```python
import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.pdf_service import extract_page_text, extract_region, extract_all_tables


# We'll use a tiny real PDF created in-memory with fpdf if available,
# otherwise we mock pdfplumber.

def make_mock_page(text: str, width: float = 612, height: float = 792):
    page = MagicMock()
    page.width = width
    page.height = height
    page.extract_text.return_value = text
    page.within_bbox.return_value = page
    return page


def test_extract_page_text_returns_string():
    mock_page = make_mock_page("Hello world")
    with patch("pdfplumber.open") as mock_open:
        ctx = MagicMock()
        ctx.__enter__ = lambda s: ctx
        ctx.__exit__ = MagicMock(return_value=False)
        ctx.pages = [mock_page]
        mock_open.return_value = ctx
        result = extract_page_text(Path("fake.pdf"), 1)
    assert result == "Hello world"


def test_extract_region_returns_pdfplumber_when_text_found():
    mock_page = make_mock_page("Invoice Total: $500")
    with patch("pdfplumber.open") as mock_open:
        ctx = MagicMock()
        ctx.__enter__ = lambda s: ctx
        ctx.__exit__ = MagicMock(return_value=False)
        ctx.pages = [mock_page]
        mock_open.return_value = ctx
        result = extract_region(Path("fake.pdf"), 1, 0.0, 0.0, 1.0, 1.0)
    assert result["method"] == "pdfplumber"
    assert "Invoice Total" in result["text"]


def test_extract_region_returns_ocr_unavailable_when_no_text_and_no_tesseract():
    mock_page = make_mock_page("")  # no text → triggers OCR path
    with patch("pdfplumber.open") as mock_open:
        ctx = MagicMock()
        ctx.__enter__ = lambda s: ctx
        ctx.__exit__ = MagicMock(return_value=False)
        ctx.pages = [mock_page]
        mock_open.return_value = ctx
        # Simulate pdf2image import error
        with patch.dict("sys.modules", {"pdf2image": None}):
            result = extract_region(Path("fake.pdf"), 1, 0.0, 0.0, 1.0, 1.0)
    assert result["method"] == "ocr"


def test_extract_all_tables_empty_pdf():
    mock_page = MagicMock()
    mock_page.extract_tables.return_value = []
    with patch("pdfplumber.open") as mock_open:
        ctx = MagicMock()
        ctx.__enter__ = lambda s: ctx
        ctx.__exit__ = MagicMock(return_value=False)
        ctx.pages = [mock_page]
        mock_open.return_value = ctx
        result = extract_all_tables(Path("fake.pdf"))
    assert result == []


def test_extract_all_tables_with_header_row():
    mock_page = MagicMock()
    mock_page.extract_tables.return_value = [
        [["Name", "Amount"], ["Alice", "100"], ["Bob", "200"]]
    ]
    with patch("pdfplumber.open") as mock_open:
        ctx = MagicMock()
        ctx.__enter__ = lambda s: ctx
        ctx.__exit__ = MagicMock(return_value=False)
        ctx.pages = [mock_page]
        mock_open.return_value = ctx
        result = extract_all_tables(Path("fake.pdf"))
    assert len(result) == 1
    assert result[0]["headers"] == ["Name", "Amount"]
    assert result[0]["rows"] == [["Alice", "100"], ["Bob", "200"]]
```

- [ ] **Step 3: Run tests to confirm they pass**

```bash
cd backend
source .venv/bin/activate
pytest tests/test_pdf_service.py -v
```

Expected: all 5 tests PASS.

- [ ] **Step 4: Add routes to `backend/main.py`**

Add imports at top:

```python
from pydantic import BaseModel
from services.pdf_service import extract_region as svc_extract_region, extract_page_text as svc_extract_page_text
```

Add route models and endpoints:

```python
class RegionRequest(BaseModel):
    filename: str
    page_number: int
    x0: float
    y0: float
    x1: float
    y1: float


class PageTextRequest(BaseModel):
    filename: str
    page_number: int


@app.post("/api/extract/region")
def extract_region_endpoint(req: RegionRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    result = svc_extract_region(path, req.page_number, req.x0, req.y0, req.x1, req.y1)
    if result.get("error") == "OCR_UNAVAILABLE":
        raise HTTPException(status_code=503, detail={"error": "OCR_UNAVAILABLE"})
    return result


@app.post("/api/extract/page-text")
def extract_page_text_endpoint(req: PageTextRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    text = svc_extract_page_text(path, req.page_number)
    return {"text": text, "page_number": req.page_number}
```

- [ ] **Step 5: Run all tests**

```bash
pytest tests/ -v
```

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/services/pdf_service.py backend/tests/test_pdf_service.py backend/main.py
git commit -m "feat: PDF extraction service + region/page-text endpoints"
```

---

## Task 5: Text Snip Frontend (TextSnip.tsx)

**Files:**
- Create: `frontend/src/components/TextSnip.tsx`
- Modify: `frontend/src/App.tsx` — wire Text Snip tab

- [ ] **Step 1: Create `frontend/src/components/TextSnip.tsx`**

```tsx
import { useEffect, useRef, useState } from "react";
import { extractRegion } from "../api/client";
import type { SnipResult } from "../types";

// pdf.js via CDN — loaded in index.html
declare global {
  interface Window {
    pdfjsLib: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: { url?: string; data?: Uint8Array }) => {
        promise: Promise<PDFDocumentProxy>;
      };
    };
  }
}

interface PDFDocumentProxy {
  numPages: number;
  getPage: (n: number) => Promise<PDFPageProxy>;
}

interface PDFPageProxy {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (ctx: { canvasContext: CanvasRenderingContext2D; viewport: { width: number; height: number } }) => { promise: Promise<void> };
}

interface TextSnipProps {
  selectedFiles: string[];
}

interface SnipEntry extends SnipResult {
  id: number;
}

export default function TextSnip({ selectedFiles }: TextSnipProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [snips, setSnips] = useState<SnipEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);
  const snipCounter = useRef(0);
  const currentFile = selectedFiles.find((f) => f.endsWith(".pdf")) ?? null;

  // Load pdf.js CDN
  useEffect(() => {
    if (!document.getElementById("pdfjs-script")) {
      const script = document.createElement("script");
      script.id = "pdfjs-script";
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      };
      document.head.appendChild(script);
    }
  }, []);

  // Open PDF when file changes
  useEffect(() => {
    if (!currentFile) { setPdfDoc(null); return; }
    const url = `http://localhost:8000/api/files/${encodeURIComponent(currentFile)}/raw`;
    // We'll load via fetch + ArrayBuffer since the API serves the file
    fetch(`http://localhost:8000/uploads/${encodeURIComponent(currentFile)}`)
      .catch(() => null); // ignore — we load via /api/upload path
    // Actually, load from the backend uploads endpoint we'll add in Task 5b
    void (async () => {
      try {
        const resp = await fetch(`http://localhost:8000/api/files/${encodeURIComponent(currentFile)}/raw`);
        const buf = await resp.arrayBuffer();
        const lib = window.pdfjsLib;
        if (!lib) return;
        const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setPageNum(1);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [currentFile]);

  // Render current page
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    void (async () => {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = canvasRef.current!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport }).promise;
    })();
  }, [pdfDoc, pageNum]);

  function getRelativePos(e: React.MouseEvent<HTMLDivElement>) {
    const div = overlayRef.current!;
    const bounds = div.getBoundingClientRect();
    return {
      x: (e.clientX - bounds.left) / bounds.width,
      y: (e.clientY - bounds.top) / bounds.height,
    };
  }

  function onMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    const pos = getRelativePos(e);
    setStartPos(pos);
    setDrawing(true);
    setRect(null);
  }

  function onMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!drawing || !startPos) return;
    const pos = getRelativePos(e);
    setRect({
      x: Math.min(startPos.x, pos.x),
      y: Math.min(startPos.y, pos.y),
      w: Math.abs(pos.x - startPos.x),
      h: Math.abs(pos.y - startPos.y),
    });
  }

  async function onMouseUp(e: React.MouseEvent<HTMLDivElement>) {
    if (!drawing || !startPos || !currentFile) return;
    setDrawing(false);
    const pos = getRelativePos(e);
    const x0 = Math.min(startPos.x, pos.x);
    const y0 = Math.min(startPos.y, pos.y);
    const x1 = Math.max(startPos.x, pos.x);
    const y1 = Math.max(startPos.y, pos.y);
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return; // too small
    setLoading(true);
    try {
      const result = await extractRegion({ filename: currentFile, page_number: pageNum, x0, y0, x1, y1 });
      snipCounter.current += 1;
      setSnips((prev) => [{ ...result, id: snipCounter.current }, ...prev]);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
      setRect(null);
    }
  }

  if (!currentFile) {
    return <p className="text-gray-400 text-sm">Select a PDF file from the sidebar.</p>;
  }

  return (
    <div className="flex gap-6 h-full">
      {/* PDF Viewer */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex items-center gap-3 mb-3">
          <button
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            disabled={pageNum <= 1}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-600">Page {pageNum} / {totalPages}</span>
          <button
            onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
            disabled={pageNum >= totalPages}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            Next →
          </button>
        </div>
        <div
          ref={overlayRef}
          className="relative overflow-auto border border-gray-200 rounded select-none"
          style={{ cursor: "crosshair" }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
        >
          <canvas ref={canvasRef} className="block" />
          {rect && (
            <div
              className="absolute border-2 border-blue-500 border-dashed bg-blue-500/10 pointer-events-none"
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
              }}
            />
          )}
        </div>
      </div>

      {/* Results panel */}
      <div className="w-80 flex flex-col gap-3 overflow-y-auto">
        {error && (
          <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
            {error}
            <button className="ml-2 underline text-xs" onClick={() => setError(null)}>dismiss</button>
          </div>
        )}
        {loading && (
          <div className="text-sm text-blue-600 animate-pulse">Extracting text...</div>
        )}
        {snips.length > 0 && (
          <button
            onClick={() => setSnips([])}
            className="text-xs text-gray-400 underline self-end"
          >
            Clear all
          </button>
        )}
        {snips.map((s) => (
          <div key={s.id} className="border border-gray-200 rounded p-3 text-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-gray-400">Page {s.page_number}</span>
              <span className={`text-xs px-2 py-0.5 rounded ${s.method === "ocr" ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"}`}>
                {s.method === "ocr" ? "OCR" : "PDF Text"}
              </span>
            </div>
            <textarea
              className="w-full text-xs text-gray-700 border-none resize-none outline-none"
              rows={4}
              value={s.text}
              onChange={(e) => setSnips((prev) => prev.map((x) => x.id === s.id ? { ...x, text: e.target.value } : x))}
            />
            <button
              onClick={() => navigator.clipboard.writeText(s.text)}
              className="text-xs text-blue-500 underline mt-1"
            >
              Copy
            </button>
          </div>
        ))}
        {snips.length === 0 && !loading && (
          <p className="text-gray-400 text-xs">Draw a rectangle on the PDF to extract text.</p>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Add `/api/files/{filename}/raw` endpoint to `backend/main.py`**

```python
from fastapi.responses import FileResponse

@app.get("/api/files/{filename}/raw")
def serve_file_raw(filename: str):
    path = UPLOAD_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(str(path))
```

- [ ] **Step 3: Wire TextSnip in `frontend/src/App.tsx`**

Add import at top:

```tsx
import TextSnip from "./components/TextSnip";
```

Replace the `{activeTab === "text" && ...}` line with:

```tsx
{activeTab === "text" && <TextSnip selectedFiles={selectedFiles} />}
```

- [ ] **Step 4: Type check**

```bash
cd frontend && npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/TextSnip.tsx frontend/src/App.tsx backend/main.py
git commit -m "feat: Text Snip frontend + raw file serve endpoint"
```

---

## Task 6: Table Snip

**Files:**
- Modify: `backend/main.py` — add /api/extract/tables, /api/export/tables
- Create: `backend/services/excel_service.py` — export tables as xlsx
- Create: `backend/tests/test_excel_service.py`
- Create: `frontend/src/components/TableSnip.tsx`
- Modify: `frontend/src/App.tsx` — wire Table Snip tab

- [ ] **Step 1: Create `backend/services/excel_service.py`**

```python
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
```

- [ ] **Step 2: Create `backend/tests/test_excel_service.py`**

```python
import pytest
from pathlib import Path
import tempfile
import openpyxl
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.excel_service import export_tables_to_xlsx, export_fields_to_xlsx, read_excel_columns


def test_export_tables_creates_file():
    tables = [
        {"page_number": 1, "table_index": 0, "headers": ["Name", "Amount"], "rows": [["Alice", "100"]]},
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
```

- [ ] **Step 3: Run tests**

```bash
cd backend && source .venv/bin/activate && pytest tests/test_excel_service.py -v
```

Expected: 3 tests PASS.

- [ ] **Step 4: Add table routes to `backend/main.py`**

Add imports:

```python
import uuid
from fastapi.responses import FileResponse
from services.pdf_service import extract_all_tables
from services.excel_service import export_tables_to_xlsx, export_fields_to_xlsx, export_match_results_to_xlsx, read_excel_columns
```

Add routes:

```python
class TablesRequest(BaseModel):
    filename: str


class ExportTablesRequest(BaseModel):
    filename: str
    selected_table_indices: list[int]


@app.post("/api/extract/tables")
def extract_tables_endpoint(req: TablesRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    tables = extract_all_tables(path)
    return {"tables": tables, "total_count": len(tables)}


@app.post("/api/export/tables")
def export_tables_endpoint(req: ExportTablesRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    all_tables = extract_all_tables(path)
    selected = [t for t in all_tables if t["table_index"] in req.selected_table_indices]
    out_path = OUTPUT_DIR / f"tables_{uuid.uuid4().hex}.xlsx"
    export_tables_to_xlsx(selected, out_path)
    return FileResponse(str(out_path), filename="tables.xlsx", media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
```

- [ ] **Step 5: Create `frontend/src/components/TableSnip.tsx`**

```tsx
import { useState } from "react";
import { extractTables, exportTables } from "../api/client";
import type { ExtractedTable } from "../types";

interface TableSnipProps {
  selectedFiles: string[];
}

export default function TableSnip({ selectedFiles }: TableSnipProps) {
  const [tables, setTables] = useState<ExtractedTable[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));
  const [activeFile, setActiveFile] = useState<string>("");

  async function handleExtract() {
    if (!activeFile) return;
    setLoading(true);
    setError(null);
    try {
      const result = await extractTables(activeFile);
      setTables(result.tables);
      setSelectedIndices(new Set(result.tables.map((_, i) => i)));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!activeFile || selectedIndices.size === 0) return;
    try {
      const blob = await exportTables(activeFile, Array.from(selectedIndices));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "tables.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  function toggleIndex(i: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
          {error}
          <button className="ml-2 underline text-xs" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      <div className="flex items-center gap-3">
        <select
          className="border rounded px-3 py-2 text-sm"
          value={activeFile}
          onChange={(e) => { setActiveFile(e.target.value); setTables([]); }}
        >
          <option value="">Select a PDF…</option>
          {pdfFiles.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <button
          onClick={handleExtract}
          disabled={!activeFile || loading}
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          {loading ? "Extracting…" : "Extract All Tables"}
        </button>
        {tables.length > 0 && (
          <button
            onClick={handleExport}
            disabled={selectedIndices.size === 0}
            className="px-4 py-2 bg-green-600 text-white text-sm rounded disabled:opacity-40"
          >
            Export Selected to Excel
          </button>
        )}
      </div>

      {tables.length === 0 && !loading && activeFile && (
        <p className="text-gray-400 text-sm">Click "Extract All Tables" to begin.</p>
      )}
      {tables.length === 0 && !loading && !activeFile && (
        <p className="text-gray-400 text-sm">No tables found or no file selected.</p>
      )}

      <div className="space-y-4">
        {tables.map((table, i) => (
          <div key={i} className="border border-gray-200 rounded p-4">
            <label className="flex items-center gap-2 mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedIndices.has(i)}
                onChange={() => toggleIndex(i)}
              />
              <span className="font-medium text-sm">Page {table.page_number}, Table {table.table_index + 1}</span>
            </label>
            <div className="overflow-x-auto">
              <table className="text-xs border-collapse w-full">
                <thead>
                  <tr>
                    {table.headers.map((h, hi) => (
                      <th key={hi} className="border border-gray-200 px-2 py-1 bg-gray-50 text-left font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 5).map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="border border-gray-200 px-2 py-1">{cell}</td>
                      ))}
                    </tr>
                  ))}
                  {table.rows.length > 5 && (
                    <tr>
                      <td colSpan={table.headers.length} className="text-xs text-gray-400 px-2 py-1 italic">
                        ...{table.rows.length - 5} more rows
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Wire in `App.tsx`**

Add import:

```tsx
import TableSnip from "./components/TableSnip";
```

Replace table tab placeholder:

```tsx
{activeTab === "table" && <TableSnip selectedFiles={selectedFiles} />}
```

- [ ] **Step 7: Type check + run tests**

```bash
cd frontend && npx tsc --noEmit
cd ../backend && pytest tests/ -v
```

Expected: zero TS errors, all tests pass.

- [ ] **Step 8: Commit**

```bash
git add backend/services/excel_service.py backend/tests/test_excel_service.py backend/main.py frontend/src/components/TableSnip.tsx frontend/src/App.tsx
git commit -m "feat: Table Snip — table extraction + Excel export"
```

---

## Task 7: Form Extraction (AI Field Extraction)

**Files:**
- Create: `backend/services/ai_service.py`
- Create: `backend/tests/test_ai_service.py`
- Modify: `backend/main.py` — add /api/extract/fields, /api/export/fields
- Create: `frontend/src/components/FormExtraction.tsx`
- Modify: `frontend/src/App.tsx` — wire Form Extraction tab

- [ ] **Step 1: Create `backend/services/ai_service.py`**

```python
import os
import json
import anthropic
from pathlib import Path
from services.pdf_service import extract_all_text

CLAUDE_MODEL = "claude-sonnet-4-6"

DOC_TYPES = [
    "invoice", "bank_statement", "contract", "receipt",
    "purchase_order", "payslip", "tax_form", "balance_sheet",
    "income_statement", "lease_agreement", "customs_declaration", "other",
]

FIELD_PROMPT = """You are a document field extractor. Analyze the document text and:
1. If document_type is "auto", first identify the document type from this list:
   invoice, bank_statement, contract, receipt, purchase_order, payslip,
   tax_form, balance_sheet, income_statement, lease_agreement, customs_declaration, other
2. Extract all relevant fields for that document type.
3. Return ONLY a JSON object with this structure:
{
  "document_type": "detected type",
  "confidence": 0.0-1.0,
  "fields": {
    "field_name": { "value": "extracted value", "confidence": 0.0-1.0 }
  }
}

Field names should be snake_case. Common fields by type:
- invoice: invoice_number, invoice_date, due_date, vendor_name, vendor_address, client_name, client_address, subtotal, tax_rate, tax_amount, total_amount, currency, payment_terms, line_items (array of {description, quantity, unit_price, total})
- bank_statement: account_number, account_holder, bank_name, statement_period_start, statement_period_end, opening_balance, closing_balance, total_credits, total_debits, transactions (array of {date, description, amount, type})
- receipt: merchant_name, date, items (array), subtotal, tax, total, payment_method
- contract: parties (array), effective_date, expiry_date, governing_law, key_obligations (array)
- payslip: employee_name, employee_id, pay_period, gross_salary, net_salary, deductions (array)
Return raw JSON only. No markdown. No explanation."""


def extract_fields(pdf_path: Path, document_type: str) -> dict:
    """Use Claude to extract structured fields from a PDF."""
    text = extract_all_text(pdf_path)
    if not text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text could be extracted from the PDF."}

    try:
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
        message = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=1000,
            system=FIELD_PROMPT,
            messages=[{"role": "user", "content": f"Document text:\n{text[:8000]}"}],
        )
        raw = message.content[0].text.strip()
        # Strip markdown fences if Claude adds them
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        return json.loads(raw)
    except Exception as e:
        return {"error": "AI_UNAVAILABLE", "detail": str(e)}


QUERY_SYSTEM = """You are a document analyst. Answer questions based ONLY on the provided document text.
Structure your response as:
ANSWER: {concise answer}
SOURCE: "{exact quote from document, max 100 words}" (File: {filename}, Page: {N})
CONFIDENCE: {high|medium|low}

If the answer cannot be found, respond:
ANSWER: Not found in the provided documents.
SOURCE: N/A
CONFIDENCE: low"""


def query_documents(pdf_texts: list[dict], question: str) -> dict:
    """Ask Claude a question about multiple PDFs.

    pdf_texts: list of { filename: str, pages: list[str] }
    """
    context_parts = []
    for doc in pdf_texts:
        context_parts.append(f"[FILE: {doc['filename']}]")
        for i, page_text in enumerate(doc["pages"], start=1):
            context_parts.append(f"[Page {i}]\n{page_text}")
    context = "\n".join(context_parts)

    try:
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
        message = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=1000,
            system=QUERY_SYSTEM,
            messages=[{"role": "user", "content": f"Documents:\n{context[:12000]}\n\nQuestion: {question}"}],
        )
        raw = message.content[0].text.strip()
        return _parse_query_response(raw)
    except Exception as e:
        return {"error": "AI_UNAVAILABLE", "detail": str(e)}


def _parse_query_response(raw: str) -> dict:
    lines = raw.splitlines()
    answer = ""
    source_quote = "N/A"
    source_file = ""
    source_page = 0
    confidence = "low"

    for line in lines:
        if line.startswith("ANSWER:"):
            answer = line[len("ANSWER:"):].strip()
        elif line.startswith("SOURCE:"):
            source_raw = line[len("SOURCE:"):].strip()
            source_quote = source_raw
            # Try to parse (File: xxx, Page: N) from the end
            import re
            m = re.search(r'\(File:\s*(.+?),\s*Page:\s*(\d+)\)', source_raw)
            if m:
                source_file = m.group(1).strip()
                source_page = int(m.group(2))
                source_quote = source_raw[:m.start()].strip().strip('"')
        elif line.startswith("CONFIDENCE:"):
            conf_raw = line[len("CONFIDENCE:"):].strip().lower()
            if conf_raw in {"high", "medium", "low"}:
                confidence = conf_raw

    return {
        "answer": answer,
        "source_quote": source_quote,
        "source_file": source_file,
        "source_page": source_page,
        "confidence": confidence,
    }
```

- [ ] **Step 2: Create `backend/tests/test_ai_service.py`**

```python
import pytest
from unittest.mock import patch, MagicMock
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.ai_service import _parse_query_response


def test_parse_query_response_high_confidence():
    raw = """ANSWER: The total amount is $500.
SOURCE: "Total: $500.00" (File: invoice.pdf, Page: 2)
CONFIDENCE: high"""
    result = _parse_query_response(raw)
    assert result["answer"] == "The total amount is $500."
    assert result["confidence"] == "high"
    assert result["source_file"] == "invoice.pdf"
    assert result["source_page"] == 2
    assert "Total: $500" in result["source_quote"]


def test_parse_query_response_not_found():
    raw = """ANSWER: Not found in the provided documents.
SOURCE: N/A
CONFIDENCE: low"""
    result = _parse_query_response(raw)
    assert result["answer"] == "Not found in the provided documents."
    assert result["confidence"] == "low"
    assert result["source_quote"] == "N/A"


def test_extract_fields_returns_error_when_api_key_missing():
    """Without ANTHROPIC_API_KEY set, should return AI_UNAVAILABLE."""
    from services.ai_service import extract_fields
    from unittest.mock import patch
    with patch("os.environ", {}):
        # extract_all_text will fail on a fake path, so mock it
        with patch("services.ai_service.extract_all_text", return_value="some text"):
            result = extract_fields(Path("fake.pdf"), "auto")
    assert result.get("error") == "AI_UNAVAILABLE"
```

- [ ] **Step 3: Run tests**

```bash
cd backend && source .venv/bin/activate && pytest tests/test_ai_service.py -v
```

Expected: 3 tests PASS.

- [ ] **Step 4: Add routes to `backend/main.py`**

Add import:

```python
from services.ai_service import extract_fields as svc_extract_fields, query_documents as svc_query_documents
```

Add routes:

```python
class ExtractFieldsRequest(BaseModel):
    filename: str
    document_type: str = "auto"


class ExportFieldsRequest(BaseModel):
    fields: dict
    output_filename: str


@app.post("/api/extract/fields")
def extract_fields_endpoint(req: ExtractFieldsRequest):
    path = UPLOAD_DIR / req.filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    result = svc_extract_fields(path, req.document_type)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result


@app.post("/api/export/fields")
def export_fields_endpoint(req: ExportFieldsRequest):
    out_path = OUTPUT_DIR / f"fields_{uuid.uuid4().hex}.xlsx"
    export_fields_to_xlsx(req.fields, out_path)
    return FileResponse(str(out_path), filename=req.output_filename or "fields.xlsx",
                        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
```

- [ ] **Step 5: Create `frontend/src/components/FormExtraction.tsx`**

```tsx
import { useState } from "react";
import { extractFields, exportFields } from "../api/client";
import type { FormExtractionResult, FieldValue } from "../types";

const DOC_TYPES = [
  "auto", "invoice", "bank_statement", "contract", "receipt",
  "purchase_order", "payslip", "tax_form", "balance_sheet",
  "income_statement", "lease_agreement", "customs_declaration",
];

interface FormExtractionProps {
  selectedFiles: string[];
}

function confidenceColor(c: number) {
  if (c >= 0.8) return "bg-green-100 text-green-700";
  if (c >= 0.5) return "bg-yellow-100 text-yellow-700";
  return "bg-red-100 text-red-700";
}

export default function FormExtraction({ selectedFiles }: FormExtractionProps) {
  const [docType, setDocType] = useState("auto");
  const [result, setResult] = useState<FormExtractionResult | null>(null);
  const [editedFields, setEditedFields] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));
  const [activeFile, setActiveFile] = useState("");

  async function handleExtract() {
    if (!activeFile) return;
    setLoading(true);
    setError(null);
    try {
      const data = await extractFields(activeFile, docType);
      setResult(data);
      // Initialize editable values
      const init: Record<string, string> = {};
      for (const [key, val] of Object.entries(data.fields)) {
        if (Array.isArray(val)) {
          init[key] = JSON.stringify(val);
        } else {
          init[key] = (val as FieldValue).value;
        }
      }
      setEditedFields(init);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!result) return;
    try {
      const exportable: Record<string, FieldValue> = {};
      for (const [key, val] of Object.entries(result.fields)) {
        const edited = editedFields[key] ?? "";
        if (Array.isArray(val)) {
          exportable[key] = { value: edited, confidence: 1 };
        } else {
          exportable[key] = { value: edited, confidence: (val as FieldValue).confidence };
        }
      }
      const blob = await exportFields(exportable, `${activeFile}_fields.xlsx`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeFile}_fields.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
          {error}
          <button className="ml-2 underline text-xs" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <select className="border rounded px-3 py-2 text-sm" value={activeFile} onChange={(e) => setActiveFile(e.target.value)}>
          <option value="">Select a PDF…</option>
          {pdfFiles.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <select className="border rounded px-3 py-2 text-sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>{t === "auto" ? "Auto-detect" : t.replace(/_/g, " ")}</option>
          ))}
        </select>
        <button
          onClick={handleExtract}
          disabled={!activeFile || loading}
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          {loading ? "Extracting…" : "Extract Fields"}
        </button>
        {result && (
          <>
            <button onClick={handleExtract} className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded">Run Again</button>
            <button onClick={handleExport} className="px-4 py-2 bg-green-600 text-white text-sm rounded">Export to Excel</button>
          </>
        )}
      </div>

      {result && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="font-medium text-sm">{result.document_type.replace(/_/g, " ")}</span>
            <span className={`text-xs px-2 py-0.5 rounded ${confidenceColor(result.confidence)}`}>
              {(result.confidence * 100).toFixed(0)}% confidence
            </span>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className="border border-gray-200 px-3 py-2 text-left font-medium">Field</th>
                <th className="border border-gray-200 px-3 py-2 text-left font-medium">Value</th>
                <th className="border border-gray-200 px-3 py-2 text-left font-medium w-28">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(result.fields).map(([key, val]) => {
                const isArray = Array.isArray(val);
                const conf = isArray ? 1 : (val as FieldValue).confidence;
                return (
                  <tr key={key}>
                    <td className="border border-gray-200 px-3 py-2 text-gray-500 font-mono text-xs align-top">{key}</td>
                    <td className="border border-gray-200 px-3 py-2">
                      {isArray ? (
                        <details>
                          <summary className="cursor-pointer text-blue-500 text-xs">{(val as FieldValue[]).length} items</summary>
                          <pre className="text-xs mt-1 bg-gray-50 p-2 rounded overflow-x-auto">{JSON.stringify(val, null, 2)}</pre>
                        </details>
                      ) : (
                        <input
                          className="w-full outline-none text-sm"
                          value={editedFields[key] ?? ""}
                          onChange={(e) => setEditedFields((prev) => ({ ...prev, [key]: e.target.value }))}
                        />
                      )}
                    </td>
                    <td className="border border-gray-200 px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${confidenceColor(conf)}`}>
                        {(conf * 100).toFixed(0)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 6: Wire in `App.tsx`**

```tsx
import FormExtraction from "./components/FormExtraction";
// ...
{activeTab === "form" && <FormExtraction selectedFiles={selectedFiles} />}
```

- [ ] **Step 7: Type check + tests**

```bash
cd frontend && npx tsc --noEmit
cd ../backend && pytest tests/ -v
```

- [ ] **Step 8: Commit**

```bash
git add backend/services/ai_service.py backend/tests/test_ai_service.py backend/main.py frontend/src/components/FormExtraction.tsx frontend/src/App.tsx
git commit -m "feat: Form Extraction — AI field extraction with Claude"
```

---

## Task 8: Document Matching

**Files:**
- Create: `backend/services/match_service.py`
- Create: `backend/tests/test_match_service.py`
- Modify: `backend/main.py` — add /api/files/excel-columns, /api/match, /api/export/match
- Create: `frontend/src/components/MatchPanel.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: Create `backend/services/match_service.py`**

```python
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
        return {"results": [], "summary": {"total": 0, "matched": 0, "unmatched": 0, "match_rate": 0.0}}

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
        row_data = {headers[i]: (row_tuple[i] if i < len(row_tuple) else None) for i in range(len(headers))}
        cell_value = row_tuple[col_idx] if col_idx < len(row_tuple) else None
        if cell_value is None:
            results.append({"row_data": row_data, "status": "UNMATCHED", "matched_file": None})
            continue

        matched_file = None
        for fname, text in pdf_texts.items():
            if match_type == "exact":
                if str(cell_value).lower() in text:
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
```

- [ ] **Step 2: Create `backend/tests/test_match_service.py`**

```python
import pytest
from pathlib import Path
from unittest.mock import patch
import sys, tempfile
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
    with patch("services.match_service.extract_all_text", return_value="Document contains INV-001 here"):
        result = run_match(excel, [Path("doc.pdf")], "InvoiceNo", 0, "exact")
    assert result["results"][0]["status"] == "MATCHED"
    assert result["results"][1]["status"] == "UNMATCHED"
    excel.unlink()


def test_numeric_match_within_tolerance():
    excel = make_excel([["Amount"], ["500.00"]])
    with patch("services.match_service.extract_all_text", return_value="Total: 500.01"):
        result = run_match(excel, [Path("doc.pdf")], "Amount", 0.05, "numeric")
    assert result["results"][0]["status"] == "MATCHED"
    excel.unlink()


def test_numeric_match_outside_tolerance():
    excel = make_excel([["Amount"], ["500.00"]])
    with patch("services.match_service.extract_all_text", return_value="Total: 510.00"):
        result = run_match(excel, [Path("doc.pdf")], "Amount", 0.05, "numeric")
    assert result["results"][0]["status"] == "UNMATCHED"
    excel.unlink()


def test_summary_counts():
    excel = make_excel([["Ref"], ["A"], ["B"], ["C"]])
    with patch("services.match_service.extract_all_text", return_value="found A"):
        result = run_match(excel, [Path("doc.pdf")], "Ref", 0, "exact")
    assert result["summary"]["total"] == 3
    assert result["summary"]["matched"] == 1
    assert result["summary"]["unmatched"] == 2
    excel.unlink()
```

- [ ] **Step 3: Run tests**

```bash
cd backend && source .venv/bin/activate && pytest tests/test_match_service.py -v
```

Expected: 4 tests PASS.

- [ ] **Step 4: Add routes to `backend/main.py`**

Add import:

```python
from services.match_service import run_match as svc_run_match
```

Add routes:

```python
@app.get("/api/files/excel-columns")
def excel_columns(filename: str):
    path = UPLOAD_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    from services.excel_service import read_excel_columns
    return read_excel_columns(path)


class MatchRequest(BaseModel):
    excel_file: str
    pdf_files: list[str]
    match_column: str
    tolerance: float = 0.0
    match_type: str = "exact"


class ExportMatchRequest(BaseModel):
    results: list[dict]
    output_filename: str


@app.post("/api/match")
def match_endpoint(req: MatchRequest):
    excel_path = UPLOAD_DIR / req.excel_file
    if not excel_path.exists():
        raise HTTPException(status_code=404, detail="Excel file not found")
    pdf_paths = []
    for pf in req.pdf_files:
        p = UPLOAD_DIR / pf
        if not p.exists():
            raise HTTPException(status_code=404, detail=f"PDF file not found: {pf}")
        pdf_paths.append(p)
    try:
        return svc_run_match(excel_path, pdf_paths, req.match_column, req.tolerance, req.match_type)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/export/match")
def export_match_endpoint(req: ExportMatchRequest):
    out_path = OUTPUT_DIR / f"match_{uuid.uuid4().hex}.xlsx"
    export_match_results_to_xlsx(req.results, out_path)
    return FileResponse(str(out_path), filename=req.output_filename or "match.xlsx",
                        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
```

- [ ] **Step 5: Create `frontend/src/components/MatchPanel.tsx`**

```tsx
import { useEffect, useState } from "react";
import { getExcelColumns, runMatch, exportMatch } from "../api/client";
import type { MatchResult, MatchResponse } from "../types";

interface MatchPanelProps {
  selectedFiles: string[];
}

type Filter = "all" | "matched" | "unmatched";

export default function MatchPanel({ selectedFiles }: MatchPanelProps) {
  const [excelFile, setExcelFile] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [matchColumn, setMatchColumn] = useState("");
  const [matchType, setMatchType] = useState<"exact" | "contains" | "numeric">("exact");
  const [tolerance, setTolerance] = useState(0.01);
  const [selectedPdfs, setSelectedPdfs] = useState<Set<string>>(new Set());
  const [response, setResponse] = useState<MatchResponse | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const excelFiles = selectedFiles.filter((f) => f.endsWith(".xlsx") || f.endsWith(".xls"));
  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));

  useEffect(() => {
    if (!excelFile) { setColumns([]); setMatchColumn(""); return; }
    void (async () => {
      try {
        const data = await getExcelColumns(excelFile);
        setColumns(data.columns);
        setMatchColumn(data.columns[0] ?? "");
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [excelFile]);

  function togglePdf(f: string) {
    setSelectedPdfs((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f); else next.add(f);
      return next;
    });
  }

  async function handleRun() {
    if (!excelFile || selectedPdfs.size === 0 || !matchColumn) return;
    setLoading(true);
    setError(null);
    try {
      const data = await runMatch({
        excel_file: excelFile,
        pdf_files: Array.from(selectedPdfs),
        match_column: matchColumn,
        tolerance,
        match_type: matchType,
      });
      setResponse(data);
      setFilter("all");
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!response) return;
    try {
      const blob = await exportMatch(response.results, "match_results.xlsx");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "match_results.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  const displayResults = (response?.results ?? []).filter((r) => {
    if (filter === "matched") return r.status === "MATCHED";
    if (filter === "unmatched") return r.status === "UNMATCHED";
    return true;
  });

  const allColumns = response ? Object.keys(response.results[0]?.row_data ?? {}) : [];

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
          {error}
          <button className="ml-2 underline text-xs" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        {/* Step 1: Excel */}
        <div className="border rounded p-4">
          <p className="text-xs font-medium text-gray-500 mb-2">Step 1: Reference Excel</p>
          <select className="w-full border rounded px-2 py-1.5 text-sm" value={excelFile} onChange={(e) => setExcelFile(e.target.value)}>
            <option value="">Select Excel…</option>
            {excelFiles.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>

        {/* Step 2: PDFs */}
        <div className="border rounded p-4">
          <p className="text-xs font-medium text-gray-500 mb-2">Step 2: PDFs to search</p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {pdfFiles.map((f) => (
              <label key={f} className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={selectedPdfs.has(f)} onChange={() => togglePdf(f)} />
                <span className="truncate">{f}</span>
              </label>
            ))}
            {pdfFiles.length === 0 && <p className="text-xs text-gray-400">No PDFs selected in sidebar</p>}
          </div>
        </div>

        {/* Step 3: Config */}
        <div className="border rounded p-4 space-y-3">
          <p className="text-xs font-medium text-gray-500">Step 3: Configuration</p>
          <div>
            <label className="text-xs text-gray-500">Match Column</label>
            <select className="w-full border rounded px-2 py-1.5 text-sm mt-1" value={matchColumn} onChange={(e) => setMatchColumn(e.target.value)}>
              {columns.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-500">Match Type</label>
            <select className="w-full border rounded px-2 py-1.5 text-sm mt-1" value={matchType} onChange={(e) => setMatchType(e.target.value as "exact" | "contains" | "numeric")}>
              <option value="exact">Exact</option>
              <option value="contains">Contains</option>
              <option value="numeric">Numeric</option>
            </select>
          </div>
          {matchType === "numeric" && (
            <div>
              <label className="text-xs text-gray-500">Tolerance</label>
              <input type="number" step="0.01" className="w-full border rounded px-2 py-1.5 text-sm mt-1" value={tolerance} onChange={(e) => setTolerance(parseFloat(e.target.value))} />
            </div>
          )}
        </div>
      </div>

      <button
        onClick={handleRun}
        disabled={!excelFile || selectedPdfs.size === 0 || !matchColumn || loading}
        className="px-5 py-2.5 bg-blue-500 text-white text-sm rounded font-medium disabled:opacity-40 self-start"
      >
        {loading ? "Running…" : "Run Matching"}
      </button>

      {response && (
        <div>
          {/* Summary */}
          <div className="flex items-center gap-4 mb-3">
            <p className="text-sm font-medium">
              {response.summary.matched} of {response.summary.total} rows matched ({(response.summary.match_rate * 100).toFixed(0)}%)
            </p>
            <div className="flex-1 h-2 bg-gray-100 rounded overflow-hidden">
              <div className="h-full bg-green-500" style={{ width: `${response.summary.match_rate * 100}%` }} />
            </div>
            <button onClick={handleExport} className="px-3 py-1.5 bg-green-600 text-white text-xs rounded">Export Results</button>
          </div>

          {/* Filter */}
          <div className="flex gap-2 mb-3">
            {(["all", "matched", "unmatched"] as Filter[]).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 text-xs rounded ${filter === f ? "bg-blue-500 text-white" : "bg-gray-100 text-gray-600"}`}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="overflow-x-auto border rounded">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  {allColumns.map((c) => <th key={c} className="border-b border-gray-200 px-3 py-2 text-left font-medium">{c}</th>)}
                  <th className="border-b border-gray-200 px-3 py-2 text-left font-medium">Status</th>
                  <th className="border-b border-gray-200 px-3 py-2 text-left font-medium">Matched Document</th>
                </tr>
              </thead>
              <tbody>
                {displayResults.map((r, i) => (
                  <tr key={i} className={r.status === "MATCHED" ? "bg-green-50" : "bg-red-50"}>
                    {allColumns.map((c) => (
                      <td key={c} className={`border-b border-gray-100 px-3 py-1.5 ${r.status === "MATCHED" ? "text-green-800" : "text-red-800"}`}>
                        {String(r.row_data[c] ?? "")}
                      </td>
                    ))}
                    <td className={`border-b border-gray-100 px-3 py-1.5 font-medium ${r.status === "MATCHED" ? "text-green-700" : "text-red-700"}`}>
                      {r.status === "MATCHED" ? "✅ MATCHED" : "❌ UNMATCHED"}
                    </td>
                    <td className={`border-b border-gray-100 px-3 py-1.5 ${r.status === "MATCHED" ? "text-green-800" : "text-red-800"}`}>
                      {r.matched_file ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 6: Wire in `App.tsx`**

```tsx
import MatchPanel from "./components/MatchPanel";
// ...
{activeTab === "match" && <MatchPanel selectedFiles={selectedFiles} />}
```

- [ ] **Step 7: Type check + tests**

```bash
cd frontend && npx tsc --noEmit
cd ../backend && pytest tests/ -v
```

- [ ] **Step 8: Commit**

```bash
git add backend/services/match_service.py backend/tests/test_match_service.py backend/main.py frontend/src/components/MatchPanel.tsx frontend/src/App.tsx
git commit -m "feat: Document Matching — Excel vs PDF row matching"
```

---

## Task 9: DocuMine Q&A

**Files:**
- Modify: `backend/main.py` — add /api/query
- Create: `frontend/src/components/DocuMine.tsx`
- Modify: `frontend/src/App.tsx` — wire DocuMine tab

- [ ] **Step 1: Add `/api/query` route to `backend/main.py`**

Add import at top (already imported `ai_service`):

```python
import pdfplumber  # for page-by-page extraction in query
```

Add route:

```python
class QueryRequest(BaseModel):
    pdf_files: list[str]
    question: str


@app.post("/api/query")
def query_endpoint(req: QueryRequest):
    pdf_texts = []
    for filename in req.pdf_files:
        path = UPLOAD_DIR / filename
        if not path.exists():
            raise HTTPException(status_code=404, detail=f"File not found: {filename}")
        pages = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                pages.append(page.extract_text() or "")
        pdf_texts.append({"filename": filename, "pages": pages})
    result = svc_query_documents(pdf_texts, req.question)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result
```

- [ ] **Step 2: Create `frontend/src/components/DocuMine.tsx`**

```tsx
import { useState } from "react";
import { queryDocuments } from "../api/client";
import type { QueryResponse } from "../types";

interface DocuMineProps {
  selectedFiles: string[];
}

interface ChatEntry {
  id: number;
  question: string;
  response: QueryResponse;
  approval: "none" | "approved" | "rejected";
}

const SUGGESTED = [
  "What is the total amount?",
  "Who are the parties involved?",
  "What is the payment due date?",
  "Summarize this document.",
];

function confidenceBadge(c: string) {
  if (c === "high") return "bg-green-100 text-green-700";
  if (c === "medium") return "bg-yellow-100 text-yellow-700";
  return "bg-red-100 text-red-700";
}

let idCounter = 0;

export default function DocuMine({ selectedFiles }: DocuMineProps) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));
  const [selectedPdfs, setSelectedPdfs] = useState<Set<string>>(new Set());

  function togglePdf(f: string) {
    setSelectedPdfs((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f); else next.add(f);
      return next;
    });
  }

  async function handleAsk(q: string) {
    const text = q.trim();
    if (!text || selectedPdfs.size === 0) return;
    setLoading(true);
    setError(null);
    setQuestion("");
    try {
      const resp = await queryDocuments(Array.from(selectedPdfs), text);
      idCounter += 1;
      setHistory((prev) => [...prev, { id: idCounter, question: text, response: resp, approval: "none" }]);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  function setApproval(id: number, val: "approved" | "rejected") {
    setHistory((prev) => prev.map((e) => e.id === id ? { ...e, approval: val } : e));
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
          {error}
          <button className="ml-2 underline text-xs" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      {/* File selector */}
      <div className="border rounded p-3">
        <p className="text-xs font-medium text-gray-500 mb-2">Documents to query</p>
        <div className="flex flex-wrap gap-3">
          {pdfFiles.map((f) => (
            <label key={f} className="flex items-center gap-1.5 text-sm cursor-pointer">
              <input type="checkbox" checked={selectedPdfs.has(f)} onChange={() => togglePdf(f)} />
              {f}
            </label>
          ))}
          {pdfFiles.length === 0 && <p className="text-xs text-gray-400">No PDFs selected in sidebar</p>}
        </div>
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
        {history.length === 0 && !loading && (
          <div>
            <p className="text-sm text-gray-400 mb-3">Suggested questions:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => handleAsk(s)}
                  disabled={selectedPdfs.size === 0}
                  className="text-sm px-3 py-1.5 bg-gray-100 text-gray-700 rounded hover:bg-blue-50 hover:text-blue-600 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((entry) => (
          <div key={entry.id} className="space-y-2">
            {/* Question bubble */}
            <div className="flex justify-end">
              <div className="bg-blue-500 text-white text-sm px-4 py-2 rounded max-w-md">
                {entry.question}
              </div>
            </div>
            {/* Answer bubble */}
            <div className="flex justify-start">
              <div className="border border-gray-200 rounded p-4 max-w-2xl text-sm space-y-3">
                <p className="font-semibold text-gray-800">{entry.response.answer}</p>
                {entry.response.source_quote && entry.response.source_quote !== "N/A" && (
                  <blockquote className="bg-yellow-50 border-l-4 border-yellow-400 pl-3 py-1 text-xs text-gray-600 italic">
                    {entry.response.source_quote}
                    {entry.response.source_file && (
                      <span className="block mt-1 not-italic text-gray-500">
                        📄 {entry.response.source_file}{entry.response.source_page ? `, Page ${entry.response.source_page}` : ""}
                      </span>
                    )}
                  </blockquote>
                )}
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded ${confidenceBadge(entry.response.confidence)}`}>
                    {entry.response.confidence}
                  </span>
                  <button
                    onClick={() => setApproval(entry.id, "approved")}
                    className={`text-xs px-2 py-0.5 rounded border ${entry.approval === "approved" ? "bg-green-500 text-white border-green-500" : "border-gray-300 text-gray-500 hover:border-green-400"}`}
                  >
                    ✓ Approve
                  </button>
                  <button
                    onClick={() => setApproval(entry.id, "rejected")}
                    className={`text-xs px-2 py-0.5 rounded border ${entry.approval === "rejected" ? "bg-red-500 text-white border-red-500" : "border-gray-300 text-gray-500 hover:border-red-400"}`}
                  >
                    ✗ Reject
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="border border-gray-200 rounded px-4 py-3 text-sm text-gray-500">
              Analyzing documents<span className="animate-pulse">...</span>
            </div>
          </div>
        )}
      </div>

      {/* Input row */}
      <div className="flex gap-2 border-t pt-3">
        <input
          className="flex-1 border rounded px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-blue-500"
          placeholder={selectedPdfs.size === 0 ? "Select documents above first…" : "Ask a question…"}
          value={question}
          disabled={selectedPdfs.size === 0 || loading}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleAsk(question); }}
        />
        <button
          onClick={() => handleAsk(question)}
          disabled={!question.trim() || selectedPdfs.size === 0 || loading}
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          Ask
        </button>
        {history.length > 0 && (
          <button onClick={() => setHistory([])} className="px-3 py-2 text-xs text-gray-400 border rounded hover:bg-gray-50">
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Wire in `App.tsx`**

```tsx
import DocuMine from "./components/DocuMine";
// ...
{activeTab === "mine" && <DocuMine selectedFiles={selectedFiles} />}
```

- [ ] **Step 4: Type check + all backend tests**

```bash
cd frontend && npx tsc --noEmit
cd ../backend && pytest tests/ -v
```

Expected: zero TS errors, all backend tests pass.

- [ ] **Step 5: Commit**

```bash
git add backend/main.py frontend/src/components/DocuMine.tsx frontend/src/App.tsx
git commit -m "feat: DocuMine — AI document Q&A with source attribution"
```

---

## Task 10: Final Wiring + End-to-End Smoke Test

**Files:**
- Modify: `frontend/index.html` — ensure pdf.js CDN is loaded
- Modify: `frontend/src/App.tsx` — verify all tabs wired, error banner

- [ ] **Step 1: Add pdf.js CDN to `frontend/index.html`**

Open `frontend/index.html`. Before `</head>` add:

```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
```

- [ ] **Step 2: Add global error banner to `App.tsx`**

The per-component error handling is already in each component. Add a global banner slot to `App.tsx` just above the tab bar to catch top-level errors if needed. The current per-tab red banners satisfy the spec — verify they dismiss correctly.

- [ ] **Step 3: Smoke test backend**

```bash
cd backend
source .venv/bin/activate
ANTHROPIC_API_KEY=sk-... uvicorn main:app --reload --port 8000
```

Use curl to verify:

```bash
curl -s http://localhost:8000/api/health | python3 -m json.tool
# → {"status": "ok"}

curl -s http://localhost:8000/api/files | python3 -m json.tool
# → []
```

- [ ] **Step 4: Smoke test frontend**

```bash
cd frontend && npm run dev
```

Open http://localhost:5173:
- [ ] Sidebar renders with upload zone
- [ ] All 5 tabs switch correctly
- [ ] Upload a PDF — appears in sidebar
- [ ] Text Snip: PDF renders, draw rectangle → text appears in right panel
- [ ] Table Snip: extract tables → preview shows
- [ ] Form Extraction: extract fields → table with confidence badges
- [ ] Document Match: run match → results table with green/red rows
- [ ] DocuMine: select PDFs, ask a question → answer with source quote

- [ ] **Step 5: Run all backend tests one final time**

```bash
cd backend && pytest tests/ -v --tb=short
```

Expected: all tests PASS.

- [ ] **Step 6: Final commit**

```bash
git add .
git commit -m "feat: complete SnapAudit — all 6 features integrated"
```

---

## Self-Review

### Spec coverage check

| Spec requirement | Task |
|---|---|
| POST /api/upload (type/size validation) | Task 2 |
| GET /api/files, DELETE /api/files/{filename} | Task 2 |
| POST /api/extract/region + OCR fallback | Task 4 |
| POST /api/extract/page-text | Task 4 |
| Serve raw PDF for pdf.js viewer | Task 5 |
| POST /api/extract/tables | Task 6 |
| POST /api/export/tables | Task 6 |
| POST /api/extract/fields (12 doc types) | Task 7 |
| POST /api/export/fields | Task 7 |
| GET /api/files/excel-columns | Task 8 |
| POST /api/match (exact/contains/numeric) | Task 8 |
| POST /api/export/match | Task 8 |
| POST /api/query (DocuMine) | Task 9 |
| Sidebar: drag-drop, list, delete, multi-select | Task 3 |
| TextSnip.tsx: pdf.js viewer, draw rect, snip history, copy, export | Task 5 |
| TableSnip.tsx: extract, preview 5 rows, select, export | Task 6 |
| FormExtraction.tsx: dropdown, editable table, confidence badges, nested arrays | Task 7 |
| MatchPanel.tsx: 3-step config, summary bar, filter, export | Task 8 |
| DocuMine.tsx: multi-select, chat, source blockquote, approve/reject | Task 9 |
| Sidebar styling: bg-[#1e1e2e] | Task 3 |
| No rounded-full, no gradients | All components |
| Matched rows: bg-green-50 / bg-red-50 | Task 8 |
| Source quotes: bg-yellow-50 border-l-4 border-yellow-400 | Task 9 |
| Error banner: red, dismissible | All components |
| Claude model: claude-sonnet-4-6, max_tokens 1000 | Task 7 |
| API key: os.environ["ANTHROPIC_API_KEY"] | Task 7 |
| File size: 20MB limit | Task 2 |
| Uploads/outputs dirs auto-created | Task 1 |

### Placeholder scan
No TBD/TODO/placeholder text found.

### Type consistency
- `FieldValue` used consistently across `types.ts`, `client.ts`, `FormExtraction.tsx`, `ai_service.py`
- `MatchResult`/`MatchResponse` consistent across `types.ts`, `client.ts`, `MatchPanel.tsx`, `match_service.py`
- `extractTables` returns `TablesResponse` (correct shape everywhere)
- `getExcelColumns` returns `ExcelColumnsResponse` (columns + preview_rows) — matches backend
