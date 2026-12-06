# SnapAudit

SnapAudit helps me compare a PDF with spreadsheet records and put the results in an Excel workpaper. The [PDF reader](backend/services/pdf_service.py) extracts text and tables, the [matching code](backend/services/match_service.py) compares records, and the [Excel export](backend/services/workpaper_service.py) puts the results together.

## Run locally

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

Use sample documents for local evaluation. The backend stores uploaded files and generated outputs on disk. Run `python -m pytest tests` from the backend directory to run the [service tests](backend/tests).
