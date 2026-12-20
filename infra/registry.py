from typing import Type

from infra.gateways.crypto_data import CryptoDataGateway
from infra.gateways.stock_data import StockDataGateway
from infra.gateways.forex_data import ForexDataGateway


class _GatewayRegistry:
    """按数据领域隔离的数据网关注册表。"""

    gateway_type: type
    _gateways: dict[str, type]

    @classmethod
    def register(cls, name: str):
        provider_name = name.strip().lower()
        if not provider_name:
            raise ValueError("数据源名称不能为空")

        def decorator(gateway_class: type):
            if not issubclass(gateway_class, cls.gateway_type):
                raise TypeError(
                    f"{gateway_class.__name__} 必须继承 "
                    f"{cls.gateway_type.__name__}"
                )

            registered = cls._gateways.get(provider_name)
            if registered is not None and registered is not gateway_class:
                raise ValueError(f"数据源重复注册：{provider_name}")

            cls._gateways[provider_name] = gateway_class
            return gateway_class

        return decorator

    @classmethod
    def create(cls, name: str, config: dict | None = None):
        provider_name = name.strip().lower()
        gateway_class = cls.get(provider_name)
        return gateway_class(config=config or {})

    @classmethod
    def names(cls) -> list[str]:
        return sorted(cls._gateways)

    @classmethod
    def contains(cls, name: str) -> bool:
        return name.strip().lower() in cls._gateways

    @classmethod
    def count(cls) -> int:
        return len(cls._gateways)

    @classmethod
    def get(cls, name: str):
        provider_name = name.strip().lower()
        gateway_class = cls._gateways.get(provider_name)
        if gateway_class is None:
            available = ", ".join(cls.names())
            raise ValueError(
                f"不支持的数据源：{provider_name!r}；"
                f"当前支持：{available or '无'}"
            )
        return gateway_class


class GatewayRegistry(_GatewayRegistry):
    """股票数据源注册表；保留旧名称以兼容现有调用。"""

    gateway_type = StockDataGateway
    _gateways: dict[str, type[StockDataGateway]] = {}


class CryptoGatewayRegistry(_GatewayRegistry):
    """加密货币数据源注册表，与股票数据源完全隔离。"""

    gateway_type = CryptoDataGateway
    _gateways: dict[str, type[CryptoDataGateway]] = {}


class ForexGatewayRegistry(_GatewayRegistry):
    """外汇数据源注册表，与股票及加密货币数据源隔离。"""

    gateway_type = ForexDataGateway
    _gateways: dict[str, type[ForexDataGateway]] = {}
