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
