# SnapAudit · Audit document workbench

SnapAudit pairs a React interface with a FastAPI backend to inspect PDFs, reconcile spreadsheet records and export Excel workpapers. The repository name is `dart-snipper`.

## Explore the implementation

- [PDF extraction](backend/services/pdf_service.py) reads text and tables from documents.
- [Matching](backend/services/match_service.py) compares records, and the [workpaper builder](backend/services/workpaper_service.py) assembles results for review.
- [Backend tests](backend/tests) cover document extraction, matching, Excel output and API behavior.

## Local development

From the repository root, start the backend in a Python virtual environment:

```bash
cd backend
python -m pip install -r requirements.txt
python -m uvicorn main:app --port 8000
```

In a second terminal, start the frontend:

```bash
cd frontend
npm ci
VITE_API_BASE=http://localhost:8000/api npm run dev
```

Use sample documents for local evaluation. The backend stores uploaded files and generated outputs on disk. Run `python -m pytest tests` from the backend directory to exercise the service tests.
