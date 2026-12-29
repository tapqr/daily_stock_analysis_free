# -*- coding: utf-8 -*-
"""Offline tests for the DeepSeek news search provider."""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import requests

from src.config import Config
from src.search_service import DeepSeekSearchProvider, SearchService

POST = "src.search_service._post_with_retry"


def _response(status_code=200, payload=None, text=""):
    response = MagicMock(status_code=status_code, text=text)
    if payload is None:
        response.json.side_effect = ValueError("not json")
    else:
        response.json.return_value = payload
    return response


def test_search_sends_time_window_and_maps_results() -> None:
    payload = {
        "type": "text",
        "results": [
            {
                "title": "贵州茅台分红",
                "url": "https://www.stcn.com/article/1.html",
                "snippet": "短摘要",
                "summary": "长" * 800,
                "date": "2026-12-28T00:00:00+08:00",
            },
            {"title": "无日期", "url": "", "snippet": "短摘要", "summary": "", "date": None},
            {"title": "超出数量", "url": "https://a.com", "snippet": "", "summary": "", "date": None},
        ],
    }
    with patch(POST, return_value=_response(payload=payload)) as post:
        response = DeepSeekSearchProvider(["key"]).search("贵州茅台", max_results=2, days=3)

    expected_after = datetime.now(timezone(timedelta(hours=8))).date() - timedelta(days=3)
    assert post.call_args.kwargs["json"] == {"query": f"贵州茅台 after:{expected_after}", "count": 2}
    assert post.call_args.kwargs["headers"]["Authorization"] == "Bearer key"
    assert response.success and response.provider == "DeepSeek" and response.query == "贵州茅台"
    first, second = response.results
    assert (first.source, first.published_date, len(first.snippet)) == ("stcn.com", "2026-12-28", 500)
    assert (second.source, second.published_date, second.snippet) == ("未知来源", None, "短摘要")


def test_search_caps_requested_count() -> None:
    with patch(POST, return_value=_response(payload={"results": []})) as post:
        response = DeepSeekSearchProvider(["key"]).search("x", max_results=80)
    assert post.call_args.kwargs["json"]["count"] == 50
    assert response.success and response.results == []


def test_search_reports_http_and_network_errors() -> None:
    provider = DeepSeekSearchProvider(["key"])
    with patch(POST, return_value=_response(402, {"error": {"message": "Insufficient Balance"}})):
        assert provider.search("x").error_message == "HTTP 402: Insufficient Balance"
    with patch(POST, return_value=_response(502, text="bad gateway")):
        assert provider.search("x").error_message == "HTTP 502: bad gateway"
    with patch(POST, side_effect=requests.exceptions.Timeout("slow")):
        response = provider.search("x")
    assert not response.success and response.error_message == "slow"


def test_llm_key_alone_does_not_enable_billed_search(monkeypatch, tmp_path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("", encoding="utf-8")
    monkeypatch.setenv("ENV_FILE", str(env_file))
    for name in ("BOCHA", "MINIMAX", "TAVILY", "SERPAPI", "BRAVE", "ANSPIRE", "DEEPSEEK_SEARCH"):
        monkeypatch.delenv(f"{name}_API_KEYS", raising=False)
    monkeypatch.setenv("SEARXNG_BASE_URLS", "")
    monkeypatch.setenv("SEARXNG_PUBLIC_INSTANCES_ENABLED", "false")
    monkeypatch.setenv("DEEPSEEK_API_KEY", "sk-llm-only")
    assert not Config._load_from_env().has_search_capability_enabled()

    monkeypatch.setenv("DEEPSEEK_SEARCH_API_KEYS", "k1, k2")
    config = Config._load_from_env()
    assert config.deepseek_search_api_keys == ["k1", "k2"]
    assert config.has_search_capability_enabled()
    service = SearchService(deepseek_keys=config.deepseek_search_api_keys)
    assert [provider.name for provider in service._providers] == ["DeepSeek"]
