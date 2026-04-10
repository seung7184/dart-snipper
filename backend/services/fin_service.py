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
