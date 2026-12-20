"""本地股票观察池配置读取。

观察名单保存在项目根目录 data/watchlists.json。
该文件已被 .gitignore 忽略，不进入 Git 版本控制。
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

WATCHLIST_PATH = Path(__file__).resolve().parents[1] / "data" / "watchlists.json"


def load_watchlists() -> dict[str, dict[str, str]]:
    """每次从本地 JSON 读取观察池，支持运行期间直接修改文件。"""
    if not WATCHLIST_PATH.exists():
        return {}

    with WATCHLIST_PATH.open("r", encoding="utf-8") as file:
        raw: Any = json.load(file)

    if not isinstance(raw, dict):
        raise ValueError("data/watchlists.json 顶层必须是 JSON 对象")

    result: dict[str, dict[str, str]] = {}
    for category, stocks in raw.items():
        if not isinstance(category, str) or not category.strip():
            raise ValueError("观察池分类名称不能为空")
        if not isinstance(stocks, dict):
            raise ValueError(f"分类“{category}”的内容必须是对象")

        normalized: dict[str, str] = {}
        for name, symbol in stocks.items():
            name = str(name).strip()
            symbol = str(symbol).strip()
            if not name or not symbol.isdigit() or len(symbol) != 6:
                raise ValueError(
                    f"分类“{category}”中存在无效股票记录：{name} / {symbol}"
                )
            normalized[name] = symbol
        result[category.strip()] = normalized

    return result


def all_symbols() -> list[str]:
    """获取观察池全部股票代码，跨分类去重。"""
    return list(dict.fromkeys(
        symbol
        for stocks in load_watchlists().values()
        for symbol in stocks.values()
    ))


def all_names() -> list[str]:
    """获取观察池全部股票名称，跨分类去重。"""
    return list(dict.fromkeys(
        name for stocks in load_watchlists().values() for name in stocks
    ))


def all_stocks() -> dict[str, str]:
    """将分类观察池展开为股票名称到代码的字典。"""
    return {
        name: symbol
        for stocks in load_watchlists().values()
        for name, symbol in stocks.items()
    }


def contains(name_or_symbol: str) -> bool:
    """判断股票名称或代码是否存在于本地观察池。"""
    value = name_or_symbol.strip().upper()
    return any(
        name.upper() == value or symbol.upper() == value
        for stocks in load_watchlists().values()
        for name, symbol in stocks.items()
    )


def count() -> int:
    """获取观察池中的唯一股票数量。"""
    return len(all_symbols())


# 兼容旧代码的导入方式；需要实时数据时请调用 load_watchlists()。
WATCHLISTS = load_watchlists()
