import os
import datetime
from pathlib import Path
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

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
