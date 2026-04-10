from pathlib import Path
import os
from unittest.mock import MagicMock, patch
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))


def test_sum_check_returns_ai_unavailable_when_no_text():
    from services.fin_service import check_sum_consistency

    with patch("services.fin_service.extract_all_text", return_value=""):
        result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_sum_check_returns_ai_unavailable_on_api_error():
    from services.fin_service import check_sum_consistency

    with patch(
        "services.fin_service.extract_all_text",
        return_value="Revenue: 100\nExpenses: 80\nProfit: 20",
    ):
        with patch("anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("API error")
            result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_sum_check_parses_valid_response():
    from services.fin_service import check_sum_consistency

    mock_response = (
        '{"checks": [{"description": "Revenue check", "items": ["Revenue: 100"], '
        '"expected_total": "100", "calculated_total": "100", "status": "PASS", '
        '"page_hint": "page 1"}], "overall_status": "PASS"}'
    )
    with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"}):
        with patch("services.fin_service.extract_all_text", return_value="Revenue: 100"):
            with patch("anthropic.Anthropic") as mock_cls:
                msg = MagicMock()
                msg.content = [MagicMock(text=mock_response)]
                mock_cls.return_value.messages.create.return_value = msg
                result = check_sum_consistency(Path("fake.pdf"))
    assert result.get("overall_status") == "PASS"
    assert len(result.get("checks", [])) == 1


def test_cross_reference_returns_error_on_empty():
    from services.fin_service import check_cross_references

    with patch("services.fin_service.extract_all_text", return_value=""):
        result = check_cross_references(Path("fake.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_prior_year_compare_returns_error_when_file_empty():
    from services.fin_service import compare_prior_year

    with patch("services.fin_service.extract_all_text", return_value=""):
        result = compare_prior_year(Path("current.pdf"), Path("prior.pdf"))
    assert result.get("error") == "AI_UNAVAILABLE"


def test_prior_year_parses_comparisons():
    from services.fin_service import compare_prior_year

    mock_response = (
        '{"comparisons": [{"line_item": "Revenue", "current": "1000", '
        '"prior": "800", "change_pct": 25.0, "flag": false}]}'
    )
    with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-key"}):
        with patch("services.fin_service.extract_all_text", return_value="Revenue 1000"):
            with patch("anthropic.Anthropic") as mock_cls:
                msg = MagicMock()
                msg.content = [MagicMock(text=mock_response)]
                mock_cls.return_value.messages.create.return_value = msg
                result = compare_prior_year(Path("current.pdf"), Path("prior.pdf"))
    assert "comparisons" in result
    assert result["comparisons"][0]["line_item"] == "Revenue"
