from __future__ import annotations

from importlib import import_module
from typing import Optional

from infra.registry import GatewayRegistry, CryptoGatewayRegistry, ForexGatewayRegistry
from infra.gateways.crypto_data import CryptoDataGateway
from infra.gateways.forex_data import ForexDataGateway
from infra.gateways.stock_data import StockDataGateway
from infra.managers.stock_manager import StockManager
from infra.managers.crypto_manager import CryptoManager
from infra.managers.forex_manager import ForexManager


class DataManager:
    """按需装配各资产领域的数据管理器。"""

    DEFAULT_STOCK_PROVIDER = "yinhe"
    STOCK_PROVIDER_MODULES = {
        "yinhe": "infra.providers.yinhe.gateway",
        "akshare": "infra.providers.akshare.gateway",
        "tencent": "infra.providers.tencent.gateway",
    }
    CRYPTO_PROVIDER_MODULES = {
        "binance": "infra.providers.binance.gateway",
    }

    def __init__(
        self,
        provider_name: str = DEFAULT_STOCK_PROVIDER,
        config: Optional[dict] = None,
        crypto_provider_name: str | None = None,
        forex_provider_name: str | None = None,
    ) -> None:
        self.config = config or {}

        self.stock_provider = provider_name.strip().lower()
        if not GatewayRegistry.contains(self.stock_provider):
            module_path = self.STOCK_PROVIDER_MODULES.get(self.stock_provider)
            if module_path is None:
                raise ValueError(f"未配置股票 Provider：{self.stock_provider}")
            import_module(module_path)
        stock_gateway: StockDataGateway = GatewayRegistry.create(
            self.stock_provider,
            self.config,
        )
        self.stock = StockManager(stock_gateway)

        self.crypto_provider = None
        self.crypto = None
        if crypto_provider_name:
            self.crypto_provider = crypto_provider_name.strip().lower()
            if not CryptoGatewayRegistry.contains(self.crypto_provider):
                module_path = self.CRYPTO_PROVIDER_MODULES.get(self.crypto_provider)
                if module_path is None:
                    raise ValueError(f"未配置加密货币 Provider：{self.crypto_provider}")
                import_module(module_path)
            crypto_gateway: CryptoDataGateway = CryptoGatewayRegistry.create(
                self.crypto_provider,
                self.config,
            )
            self.crypto = CryptoManager(crypto_gateway)

        self.forex_provider = None
        self.forex = None
        if forex_provider_name:
            self.forex_provider = forex_provider_name.strip().lower()
            forex_gateway: ForexDataGateway = ForexGatewayRegistry.create(
                self.forex_provider,
                self.config,
            )
            self.forex = ForexManager(forex_gateway)

    def _configured_gateways(self) -> list:
        gateways = [self.stock.gateway]
        if self.crypto is not None:
            gateways.append(self.crypto.gateway)
        if self.forex is not None:
            gateways.append(self.forex.gateway)
        return gateways

    def start(self) -> bool:
        """启动已配置的数据源；未配置的资产领域不参与启动。"""
        results = []
        for gateway in self._configured_gateways():
            login_method = getattr(gateway, "login", None)
            results.append(bool(login_method(self.config)) if callable(login_method) else True)
        return all(results)

    def stop(self) -> None:
        """停止已配置的数据源。"""
        for gateway in reversed(self._configured_gateways()):
            logout_method = getattr(gateway, "logout", None)
            if callable(logout_method):
                logout_method()

    def health_check(self) -> bool:
        """检查已配置的数据源。"""
        results = []
        for gateway in self._configured_gateways():
            health_method = getattr(gateway, "health_check", None)
            results.append(bool(health_method()) if callable(health_method) else True)
        return all(results)

    @classmethod
    def available_providers(cls) -> list[str]:
        """返回代码中配置的股票 Provider 名称（不代表凭据或 SDK 已就绪）。"""
        return sorted(cls.STOCK_PROVIDER_MODULES)

    @classmethod
    def available_crypto_providers(cls) -> list[str]:
        """返回已注册的加密货币数据源名称。"""
        return CryptoGatewayRegistry.names()
