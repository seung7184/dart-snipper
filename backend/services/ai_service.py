import os
import json
import anthropic
import pdfplumber
from pathlib import Path
from services.pdf_service import extract_all_text

CLAUDE_MODEL = "claude-sonnet-4-6"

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

QUERY_SYSTEM = """You are a document analyst. Answer questions based ONLY on the provided document text.
Structure your response as:
ANSWER: {concise answer}
SOURCE: "{exact quote from document, max 100 words}" (File: {filename}, Page: {N})
CONFIDENCE: {high|medium|low}

If the answer cannot be found, respond:
ANSWER: Not found in the provided documents.
SOURCE: N/A
CONFIDENCE: low"""


def extract_fields(pdf_path: Path, document_type: str) -> dict:
    """Use Claude to extract structured fields from a PDF."""
    text = extract_all_text(pdf_path)
    if not text.strip():
        return {"error": "AI_UNAVAILABLE", "detail": "No text could be extracted from the PDF."}

    try:
        requested_type = document_type or "auto"
        client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
        message = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=1000,
            system=FIELD_PROMPT,
            messages=[
                {
                    "role": "user",
                    "content": (
                        f"Requested document_type: {requested_type}\n\n"
                        f"Document text:\n{text[:8000]}"
                    ),
                }
            ],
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


def query_documents(pdf_texts: list[dict], question: str, pdf_paths_map: dict[str, Path] = {}) -> dict:
    """Ask Claude a question about multiple PDFs.

    pdf_texts: list of { filename: str, pages: list[str] }
    pdf_paths_map: optional mapping of filename -> Path for citation bbox lookup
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
            messages=[
                {
                    "role": "user",
                    "content": f"Documents:\n{context[:12000]}\n\nQuestion: {question}",
                }
            ],
        )
        raw = message.content[0].text.strip()
        return _parse_query_response(raw, pdf_paths_map)
    except Exception as e:
        return {"error": "AI_UNAVAILABLE", "detail": str(e)}


def _parse_query_response(raw: str, pdf_paths_map: dict[str, Path] = {}) -> dict:
    import re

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
            m = re.search(r'\(File:\s*(.+?),\s*Page:\s*(\d+)\)', source_raw)
            if m:
                source_file = m.group(1).strip()
                source_page = int(m.group(2))
                source_quote = source_raw[: m.start()].strip().strip('"')
        elif line.startswith("CONFIDENCE:"):
            conf_raw = line[len("CONFIDENCE:"):].strip().lower()
            if conf_raw in {"high", "medium", "low"}:
                confidence = conf_raw

    result: dict = {
        "answer": answer,
        "source_quote": source_quote,
        "source_file": source_file,
        "source_page": source_page,
        "confidence": confidence,
    }
    if source_file and source_page > 0:
        pdf_path = pdf_paths_map.get(source_file)
        if pdf_path:
            result["citation_bbox"] = find_quote_bbox(pdf_path, source_page, source_quote)
        else:
            result["citation_bbox"] = None
    else:
        result["citation_bbox"] = None
    return result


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
            words = p.extract_words()
            if not words:
                return {"found": False, "page": page, "bbox": None}
            page_text = p.extract_text() or ""
            clean_quote = _re.sub(r'\s+', ' ', quote.strip().lower())[:100]
            clean_page = _re.sub(r'\s+', ' ', page_text.lower())
            pos = clean_page.find(clean_quote[:40])
            if pos == -1:
                shorter = clean_quote[:20]
                pos = clean_page.find(shorter)
            if pos == -1:
                return {"found": False, "page": page, "bbox": None}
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
