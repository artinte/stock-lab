"""股票量化基础设施入口。

Provider 采用按需加载，避免导入基础模块时强制依赖所有第三方 SDK。
"""

from importlib import import_module

from .data_manager import DataManager
from .registry import (
    GatewayRegistry,
    CryptoGatewayRegistry,
    ForexGatewayRegistry,
)

_PROVIDER_EXPORTS = {
    "YinheGateway": "infra.providers.yinhe.gateway",
    "AkShareGateway": "infra.providers.akshare.gateway",
    "TencentGateway": "infra.providers.tencent.gateway",
}


def __getattr__(name: str):
    """兼容旧的 from infra import *Gateway 用法，同时延迟加载 SDK。"""
    module_path = _PROVIDER_EXPORTS.get(name)
    if module_path is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module = import_module(module_path)
    return getattr(module, name)


__all__ = [
    "DataManager",
    "GatewayRegistry",
    "CryptoGatewayRegistry",
    "ForexGatewayRegistry",
    "YinheGateway",
    "AkShareGateway",
    "TencentGateway",
]
