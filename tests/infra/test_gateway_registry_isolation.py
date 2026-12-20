from types import SimpleNamespace

import pytest

from infra.data_manager import DataManager
from infra.gateways.crypto_data import CryptoDataGateway
from infra.gateways.stock_data import StockDataGateway
from infra.registry import CryptoGatewayRegistry, GatewayRegistry


def test_stock_and_crypto_registries_are_isolated():
    class StockStub(StockDataGateway):
        pass

    class CryptoStub(CryptoDataGateway):
        pass

    stock_name = "test_stock_registry_isolation"
    crypto_name = "test_crypto_registry_isolation"

    GatewayRegistry.register(stock_name)(StockStub)
    CryptoGatewayRegistry.register(crypto_name)(CryptoStub)

    assert GatewayRegistry.contains(stock_name)
    assert not GatewayRegistry.contains(crypto_name)
    assert CryptoGatewayRegistry.contains(crypto_name)
    assert not CryptoGatewayRegistry.contains(stock_name)


def test_registry_rejects_gateway_from_another_domain():
    class CryptoStub(CryptoDataGateway):
        pass

    with pytest.raises(TypeError):
        GatewayRegistry.register("wrong_domain_crypto")(CryptoStub)


def test_data_manager_does_not_create_crypto_by_default(monkeypatch):
    stock_gateway = object()
    monkeypatch.setattr(
        GatewayRegistry,
        "contains",
        lambda name: True,
    )
    monkeypatch.setattr(
        GatewayRegistry,
        "create",
        lambda name, config=None: stock_gateway,
    )
    monkeypatch.setattr(
        "infra.data_manager.StockManager",
        lambda gateway: SimpleNamespace(gateway=gateway),
    )

    def unexpected_crypto_create(*args, **kwargs):
        raise AssertionError("股票 DataManager 不应创建 Crypto Gateway")

    monkeypatch.setattr(CryptoGatewayRegistry, "create", unexpected_crypto_create)

    manager = DataManager(provider_name="test-stock")

    assert manager.stock.gateway is stock_gateway
    assert manager.crypto is None
    assert manager.crypto_provider is None
    assert manager.start() is True
    assert manager.health_check() is True
