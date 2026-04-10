from pathlib import Path
import os
from unittest.mock import MagicMock, patch
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_get_checklists_returns_list():
    from services.disclosure_service import get_checklists

    result = get_checklists()
    assert isinstance(result, list)
    assert len(result) >= 2
    assert "IFRS_basic" in result
    assert "internal_audit" in result


def test_run_checklist_empty_text_returns_error():
    from services.disclosure_service import run_checklist

    with patch("services.disclosure_service.extract_all_text", return_value=""):
        result = run_checklist(Path("fake.pdf"), ["Is the audit scope defined?"])
    assert result.get("error") == "AI_UNAVAILABLE"


def test_run_checklist_api_error_returns_unavailable():
    from services.disclosure_service import run_checklist

    with patch("services.disclosure_service.extract_all_text", return_value="Some document text"):
        with patch("anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("API down")
            result = run_checklist(Path("fake.pdf"), ["Is the scope defined?"])
    assert result.get("error") == "AI_UNAVAILABLE"


def test_run_checklist_parses_valid_response():
    from services.disclosure_service import run_checklist

    mock_response = (
        '{"results": [{"item": "Is the scope defined?", "status": "MET", '
        '"evidence": "Scope defined on page 1", "page_hint": "page 1"}], '
        '"summary": {"met": 1, "not_met": 0, "partial": 0, "unclear": 0}}'
    )
    with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"}):
        with patch(
            "services.disclosure_service.extract_all_text",
            return_value="Scope: This audit covers...",
        ):
            with patch("anthropic.Anthropic") as mock_cls:
                msg = MagicMock()
                msg.content = [MagicMock(text=mock_response)]
                mock_cls.return_value.messages.create.return_value = msg
                result = run_checklist(Path("fake.pdf"), ["Is the scope defined?"])
    assert result["summary"]["met"] == 1
    assert result["results"][0]["status"] == "MET"


def test_built_in_ifrs_checklist_has_items():
    from services.disclosure_service import BUILT_IN_CHECKLISTS

    assert "IFRS_basic" in BUILT_IN_CHECKLISTS
    assert len(BUILT_IN_CHECKLISTS["IFRS_basic"]) >= 5


def test_run_checklist_with_multiple_items():
    from services.disclosure_service import run_checklist

    items = ["Item 1", "Item 2", "Item 3"]
    mock_response = (
        '{"results": [{"item": "Item 1", "status": "MET", "evidence": "Found", '
        '"page_hint": "p1"}, {"item": "Item 2", "status": "NOT_MET", '
        '"evidence": "Not found", "page_hint": ""}, {"item": "Item 3", '
        '"status": "UNCLEAR", "evidence": "Cannot determine", "page_hint": ""}], '
        '"summary": {"met": 1, "not_met": 1, "partial": 0, "unclear": 1}}'
    )
    with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"}):
        with patch("services.disclosure_service.extract_all_text", return_value="Some text"):
            with patch("anthropic.Anthropic") as mock_cls:
                msg = MagicMock()
                msg.content = [MagicMock(text=mock_response)]
                mock_cls.return_value.messages.create.return_value = msg
                result = run_checklist(Path("fake.pdf"), items)
    assert len(result["results"]) == 3
    statuses = [row["status"] for row in result["results"]]
    assert "MET" in statuses
    assert "NOT_MET" in statuses
