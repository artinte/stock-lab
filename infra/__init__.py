"""股票量化基础设施入口。

Provider 采用按需加载，避免导入基础模块时强制依赖所有第三方 SDK。
"""

from .data_manager import DataManager
from .registry import (
    GatewayRegistry,
    CryptoGatewayRegistry,
    ForexGatewayRegistry,
)

__all__ = [
    "DataManager",
    "GatewayRegistry",
    "CryptoGatewayRegistry",
    "ForexGatewayRegistry",
]
