from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query
from concurrent.futures import ThreadPoolExecutor, as_completed
import threading

from infra.service import app_state
from utils.stock_industry_classification import (
    get_all_industries,
    get_category_stocks,
    get_fourth_level_peer_stocks,
    get_stocks_by_codes,
)

router = APIRouter(
    prefix="/api/industry",
    tags=["Industry"],
)

_industry_ranking_cache = {}
_industry_ranking_cache_lock = threading.Lock()


@router.get("/ranking/{symbol}")
def get_industry_ranking(symbol: str):
    """按行业内上市公司的真实指标生成排名。"""
    try:
        normalized_symbol = str(symbol).strip().upper()
        with _industry_ranking_cache_lock:
            cached = _industry_ranking_cache.get(normalized_symbol)
        if cached is not None:
            return cached

        rows, levels = get_fourth_level_peer_stocks(symbol)
        if not rows:
            return {
                "success": True,
                "symbol": symbol,
                "classification_path": levels,
                "data": [],
                "source": "中证指数行业分类 + 银河行情/财务",
            }

        financial_service = app_state.require_financial_service()

        peer_symbols = []
        peer_names = {}
        for row in rows:
            peer_symbol = str(row.get("symbol") or "").strip()
            if peer_symbol:
                peer_symbols.append(peer_symbol)
                peer_names[peer_symbol] = row.get("name") or peer_symbol
            if len(peer_symbols) >= 20:
                break

        normalized_current = str(symbol).strip().split(".", 1)[0]
        if normalized_current not in peer_symbols:
            current_name = next(
                (
                    str(row.get("name") or "")
                    for row in rows
                    if str(row.get("symbol") or "").strip().split(".", 1)[0]
                    == normalized_current
                ),
                normalized_current,
            )
            peer_symbols.append(normalized_current)
            peer_names[normalized_current] = current_name

        def build_ranking_row(peer_symbol: str) -> dict:
            try:
                financial = financial_service.get_financial_data(peer_symbol)
                summary = (financial or {}).get("summary") or {}
            except Exception:
                summary = {}

            return {
                "symbol": peer_symbol,
                "name": peer_names.get(peer_symbol) or peer_symbol,
                "market_cap": None,
                "pe_ttm": None,
                "revenue": summary.get("revenue"),
                "net_profit": summary.get("net_profit"),
                "net_margin": summary.get("net_margin"),
                "debt_ratio": summary.get("debt_ratio"),
            }

        ranking_rows = []
        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [
                executor.submit(build_ranking_row, peer_symbol)
                for peer_symbol in peer_symbols
            ]
            for future in as_completed(futures):
                try:
                    ranking_rows.append(future.result())
                except Exception:
                    continue

        result = {
            "success": True,
            "symbol": symbol,
            "classification_path": levels,
            "count": len(ranking_rows),
            "data": ranking_rows,
            "source": "中证指数行业分类 + 银河行情/财务",
            "note": "仅展示有可用指标的同行公司；缺失值不参与排名。",
        }
        with _industry_ranking_cache_lock:
            _industry_ranking_cache[normalized_symbol] = result
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/peers/{symbol}")
def get_fourth_level_peers(symbol: str):
    """获取与指定股票四级行业完整分类路径一致的同行候选。"""
    try:
        rows, levels = get_fourth_level_peer_stocks(symbol)
        return {
            "success": True,
            "symbol": symbol,
            "classification_path": levels,
            "level": 4,
            "count": len(rows),
            "data": rows,
            "source": "中证指数行业分类",
            "note": "同分类公司仅为同行候选，不代表已验证的直接竞争关系。",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/stocks")
def get_industry_stocks(
    code: str = Query(..., min_length=1, max_length=40, description="中证行业代码或名称"),
    level: int = Query(..., ge=1, le=4),
):
    """获取指定中证行业层级的成分股证券索引。"""
    try:
        symbols = get_category_stocks(code, level=level)
        rows = get_stocks_by_codes(symbols)
        return {
            "success": True,
            "industry_code": code,
            "level": level,
            "count": len(rows),
            "data": rows,
            "source": "中证指数行业分类",
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ============================================================
# Daily Performance
# ============================================================

@router.get("/categories")
def get_industry_categories(
    level: int = Query(
        default=1,
        ge=1,
        le=4,
        description="行业层级：1 / 2 / 3 / 4",
    ),
):
    industries = get_all_industries(level)

    return [
        {
            "code": industry.symbol,
            "name": industry.name,
            "level": level,
        }
        for industry in industries
    ]


@router.get("/performance")
def get_industry_performance(
    date: str | None = Query(
        default=None,
        description="交易日期，例如 2026-09-22",
    ),
    level: int = Query(
        default=2,
        ge=1,
        le=4,
        description="行业层级：1 / 2 / 3 / 4",
    ),
    method: str = Query(
        default="weighted",
        description="计算方式：weighted / equal",
    ),
):
    """
    获取指定日期的行业行情表现。
    """

    service = app_state.require_industry_performance_service()

    try:
        result = service.get_daily_performance(
            date=date,
            level=level,
            method=method,
        )

        return result.to_dict()

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc


# ============================================================
# Period Performance
# ============================================================


@router.get("/performance/range")
def get_industry_performance_range(
    start_date: str = Query(
        ...,
        description="开始日期，例如 2026-09-01",
    ),
    end_date: str = Query(
        ...,
        description="结束日期，例如 2026-09-22",
    ),
    level: int = Query(
        default=2,
        ge=1,
        le=4,
        description="行业层级：1 / 2 / 3 / 4",
    ),
    method: str = Query(
        default="weighted",
        description="计算方式：weighted / equal",
    ),
):
    """
    获取指定时间区间的行业行情表现。
    """

    service = app_state.require_industry_performance_service()

    try:
        result = service.get_period_performance(
            start_date=start_date,
            end_date=end_date,
            level=level,
            method=method,
        )

        return result.to_dict()

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        ) from exc
