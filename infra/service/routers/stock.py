from __future__ import annotations

from dataclasses import asdict, is_dataclass
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query

from infra.service.app_state import (
    require_data,
    require_financial_service,
)
from utils.stock_industry_classification import (
    get_stock_industry_category,
    search_stock_universe,
)


router = APIRouter(
    prefix="/api",
    tags=["stock"],
)


@router.get("/stocks/search")
def search_stocks(
    q: str = Query(..., min_length=1, max_length=40, description="股票代码或简称"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    """搜索中证行业分类证券索引；基础证券索引不依赖行情 Provider。"""
    try:
        rows = search_stock_universe(q, limit=limit, offset=offset)
        return {
            "success": True,
            "query": q,
            "count": len(rows),
            "data": rows,
            "source": "中证指数行业分类",
        }
    except Exception as exc:
        return {
            "success": False,
            "query": q,
            "message": str(exc),
            "data": [],
        }


def success(
    symbol: str,
    data_value: Any = None,
) -> dict[str, Any]:
    return {
        "success": True,
        "symbol": symbol,
        "data": data_value,
    }


def failure(
    symbol: str,
    message: str = "暂无数据",
) -> dict[str, Any]:
    return {
        "success": False,
        "symbol": symbol,
        "message": message,
        "data": None,
    }


def serialize(value: Any) -> Any:
    """
    将数据模型转换成 JSON 可序列化的数据。
    """

    if value is None:
        return None

    if hasattr(value, "to_dict"):
        return value.to_dict()

    if is_dataclass(value) and not isinstance(value, type):
        return asdict(value)

    if isinstance(value, list):
        return [serialize(item) for item in value]

    if isinstance(value, tuple):
        return [serialize(item) for item in value]

    if isinstance(value, dict):
        return {
            key: serialize(item)
            for key, item in value.items()
        }

    return value



@router.get("/stocks/pool")
def get_stock_pool(
    category: str = Query(default="全部", max_length=40),
    q: str = Query(default="", max_length=40),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=40, ge=1, le=100),
):
    """读取项目观察池，并通过当前股票 Provider 批量获取行情。"""
    from tools.watchlists import WATCHLIST_PATH, load_watchlists

    try:
        watchlists = load_watchlists()
        config_error = None
    except Exception as exc:
        watchlists = {}
        config_error = str(exc)

    categories = [
        {"name": name, "count": len(stocks)}
        for name, stocks in watchlists.items()
    ]

    grouped: dict[str, dict[str, Any]] = {}
    selected_groups = watchlists.items() if category == "全部" else (
        [(category, watchlists[category])] if category in watchlists else []
    )

    for group_name, stocks in selected_groups:
        for name, symbol in stocks.items():
            key = str(symbol).strip()
            if not key:
                continue
            if key not in grouped:
                grouped[key] = {
                    "symbol": key,
                    "name": name,
                    "categories": [],
                }
            if group_name not in grouped[key]["categories"]:
                grouped[key]["categories"].append(group_name)

    keyword = q.strip().casefold()
    rows = list(grouped.values())
    if keyword:
        rows = [
            row for row in rows
            if keyword in row["symbol"].casefold()
            or keyword in row["name"].casefold()
            or any(keyword in item.casefold() for item in row["categories"])
        ]

    total = len(rows)
    page_rows = rows[offset:offset + limit]
    quote_error = None
    quote_count = 0

    if page_rows:
        try:
            manager = require_data().stock
            quotes = manager.get_quotes([row["symbol"] for row in page_rows])
            quote_map = {}
            for quote in quotes or []:
                item = serialize(quote)
                if not isinstance(item, dict):
                    continue
                quote_symbol = str(item.get("symbol") or "").split(".")[0]
                if quote_symbol:
                    quote_map[quote_symbol] = item
            quote_count = len(quote_map)
            for row in page_rows:
                row["quote"] = quote_map.get(row["symbol"])
        except Exception as exc:
            quote_error = str(exc)
            for row in page_rows:
                row["quote"] = None

    return {
        "success": True,
        "categories": categories,
        "category": category,
        "count": len(page_rows),
        "total": total,
        "unique_count": len({str(symbol) for group in watchlists.values() for symbol in group.values()}),
        "quote_count": quote_count,
        "offset": offset,
        "limit": limit,
        "data": page_rows,
        "source": "银河行情" if quote_count else "银河行情未返回数据",
        "quote_error": quote_error,
        "config_path": str(WATCHLIST_PATH),
        "config_error": config_error,
        "config_exists": WATCHLIST_PATH.exists(),
    }


@router.get("/indices")
def get_indices():
    """获取主要指数行情。"""

    data = require_data()

    try:
        result = data.stock.get_indices()

        return {
            "success": True,
            "data": serialize(result),
        }

    except Exception as exc:
        return {
            "success": False,
            "message": str(exc),
            "data": None,
        }


@router.get("/stock/{symbol}")
def get_stock(symbol: str):
    """获取股票基本信息。"""

    data = require_data()

    try:
        result = data.stock.get_basic_info(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/industry_category/{symbol}")
def get_industry_category(symbol: str):
    """获取股票行业分类。"""
    try:
        result = get_stock_industry_category(symbol)
        print(result)
        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/quote/{symbol}")
def get_quote(symbol: str):
    """获取股票实时行情。"""

    data = require_data()

    try:
        result = data.stock.get_quote(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/kline/{symbol}")
def get_kline(
    symbol: str,
    interval: str = Query(
        default="1d",
        description="K线周期：1m/5m/15m/30m/60m/1d/1w/1M",
    ),
    start_time: datetime | None = Query(
        default=None,
        description="开始时间",
    ),
    end_time: datetime | None = Query(
        default=None,
        description="结束时间",
    ),
    limit: int = Query(
        default=200,
        ge=1,
        le=5000,
        description="返回数量",
    ),
):
    """获取股票 K 线数据。"""

    data = require_data()

    try:
        result = data.stock.get_kline(
            symbol=symbol,
            interval=interval,
            start_time=start_time,
            end_time=end_time,
            limit=limit,
        )

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/financial/{symbol}")
def get_financial(symbol: str):
    """获取股票财务数据。"""

    service = require_financial_service()

    try:
        result = service.get_financial_data(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/valuation/{symbol}")
def get_valuation(symbol: str):
    """获取股票估值数据。"""

    data = require_data()

    try:
        result = data.stock.get_valuation(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/industry/{symbol}")
def get_industry(symbol: str):
    """获取股票行业研究数据。"""

    try:
        result = get_stock_industry_category(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/technical/{symbol}")
def get_technical(symbol: str):
    """获取股票技术分析数据。"""

    data = require_data()

    try:
        result = data.stock.get_technical(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/news/{symbol}")
def get_news(symbol: str):
    """获取股票相关新闻。"""

    data = require_data()

    try:
        result = data.stock.get_news(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/announcement/{symbol}")
def get_announcement(symbol: str):
    """获取股票公告。"""

    data = require_data()

    try:
        result = data.stock.get_announcement(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))


@router.get("/ai/{symbol}")
def get_ai(symbol: str):
    """获取股票 AI 研究结果。"""

    # 当前 StockManager 尚未接入 AI 研究服务。
    # 明确返回未接入状态，避免把静态内容或模拟预测伪装成模型结果。
    return failure(
        symbol,
        "AI 研究服务尚未接入，当前不提供三年盈利预测或估值情景。",
    )


@router.get("/stock/{symbol}/financial")
def get_stock_financial(symbol: str):
    """
    获取股票完整财务数据。

    保留原有接口，避免影响现有前端。
    """

    service = require_financial_service()

    try:
        result = service.get_financial(symbol)

        if result is None:
            return failure(symbol)

        return success(
            symbol,
            serialize(result),
        )

    except Exception as exc:
        return failure(symbol, str(exc))