import pytest
from pathlib import Path
from unittest.mock import patch, MagicMock
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))
from services.ai_service import _parse_query_response, extract_fields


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


def test_extract_fields_returns_error_when_api_unavailable():
    """When anthropic raises an exception, return AI_UNAVAILABLE."""
    with patch("services.ai_service.extract_all_text", return_value="some invoice text"):
        with patch("anthropic.Anthropic") as mock_cls:
            mock_cls.return_value.messages.create.side_effect = Exception("API error")
            result = extract_fields(Path("fake.pdf"), "auto")
    assert result.get("error") == "AI_UNAVAILABLE"


def test_extract_fields_includes_requested_document_type():
    response = MagicMock()
    response.content = [MagicMock(text='{"document_type":"invoice","confidence":0.9,"fields":{}}')]

    with patch("services.ai_service.extract_all_text", return_value="some invoice text"):
        with patch("anthropic.Anthropic") as mock_cls:
            with patch.dict("os.environ", {"ANTHROPIC_API_KEY": "test-key"}):
                mock_cls.return_value.messages.create.return_value = response
                result = extract_fields(Path("fake.pdf"), "invoice")

    assert result["document_type"] == "invoice"
    kwargs = mock_cls.return_value.messages.create.call_args.kwargs
    assert "Requested document_type: invoice" in kwargs["messages"][0]["content"]


def test_extract_fields_returns_error_when_no_text():
    """Empty text should return AI_UNAVAILABLE immediately."""
    with patch("services.ai_service.extract_all_text", return_value=""):
        result = extract_fields(Path("fake.pdf"), "auto")
    assert result.get("error") == "AI_UNAVAILABLE"
