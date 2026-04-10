import uuid
import datetime
import pdfplumber
from pathlib import Path
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from services.pdf_service import (
    extract_region as svc_extract_region,
    extract_page_text as svc_extract_page_text,
    extract_all_tables,
)
from services.excel_service import (
    export_tables_to_xlsx,
    export_fields_to_xlsx,
    export_match_results_to_xlsx,
    read_excel_columns,
)
from services.ai_service import (
    extract_fields as svc_extract_fields,
    query_documents as svc_query_documents,
    find_quote_bbox,
)
from services.match_service import run_match as svc_run_match

UPLOAD_DIR = Path(__file__).parent / "uploads"
OUTPUT_DIR = Path(__file__).parent / "outputs"
UPLOAD_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)

app = FastAPI(title="SnapAudit")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1):\d+",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}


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
    try:
        dest.resolve().relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid filename")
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
    # Guard against path traversal
    try:
        target.resolve().relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid filename")
    if not target.exists():
        raise HTTPException(status_code=404, detail="File not found")
    target.unlink()
    return {"deleted": filename}


@app.get("/api/files/excel-columns")
def excel_columns_endpoint(filename: str):
    path = UPLOAD_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return read_excel_columns(path)


@app.get("/api/files/{filename}/raw")
def serve_file_raw(filename: str):
    path = UPLOAD_DIR / filename
    try:
        path.resolve().relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid filename")
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(str(path))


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
    selected = [t for i, t in enumerate(all_tables) if i in req.selected_table_indices]
    out_path = OUTPUT_DIR / f"tables_{uuid.uuid4().hex}.xlsx"
    export_tables_to_xlsx(selected, out_path)
    return FileResponse(
        str(out_path),
        filename="tables.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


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
    return FileResponse(
        str(out_path),
        filename=req.output_filename or "fields.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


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
        return svc_run_match(
            excel_path, pdf_paths, req.match_column, req.tolerance, req.match_type
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/export/match")
def export_match_endpoint(req: ExportMatchRequest):
    out_path = OUTPUT_DIR / f"match_{uuid.uuid4().hex}.xlsx"
    export_match_results_to_xlsx(req.results, out_path)
    return FileResponse(
        str(out_path),
        filename=req.output_filename or "match.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


class QueryRequest(BaseModel):
    pdf_files: list[str]
    question: str


@app.post("/api/query")
def query_endpoint(req: QueryRequest):
    pdf_texts = []
    pdf_paths_map: dict[str, Path] = {}
    for filename in req.pdf_files:
        path = UPLOAD_DIR / filename
        if not path.exists():
            raise HTTPException(status_code=404, detail=f"File not found: {filename}")
        pages = []
        with pdfplumber.open(path) as pdf:
            for page in pdf.pages:
                pages.append(page.extract_text() or "")
        pdf_texts.append({"filename": filename, "pages": pages})
        pdf_paths_map[filename] = path
    result = svc_query_documents(pdf_texts, req.question, pdf_paths_map)
    if result.get("error") == "AI_UNAVAILABLE":
        raise HTTPException(status_code=503, detail=result)
    return result


class FindQuoteRequest(BaseModel):
    filename: str
    page: int
    quote: str


@app.post("/api/find-quote")
def find_quote_endpoint(req: FindQuoteRequest):
    path = UPLOAD_DIR / req.filename
    try:
        path.resolve().relative_to(UPLOAD_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid filename")
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return find_quote_bbox(path, req.page, req.quote)
