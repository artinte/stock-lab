"""股票量化基础设施入口。"""

from .data_manager import DataManager
from .registry import GatewayRegistry, CryptoGatewayRegistry, ForexGatewayRegistry

# 显式加载内置股票 Provider，使其注册行为可预测。
from .providers.akshare.gateway import AkShareGateway
from .providers.yinhe.gateway import YinheGateway
from .providers.tencent.gateway import TencentGateway

__all__ = [
    "DataManager",
    "GatewayRegistry",
    "CryptoGatewayRegistry",
    "ForexGatewayRegistry",
    "AkShareGateway",
    "YinheGateway",
    "TencentGateway",
]
