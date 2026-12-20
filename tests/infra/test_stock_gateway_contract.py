import inspect

from infra.gateways.stock_data import StockDataGateway


def test_equity_structure_gateway_methods_include_self():
    single = inspect.signature(StockDataGateway.fetch_equity_structure)
    batch = inspect.signature(StockDataGateway.fetch_equity_structures)

    assert list(single.parameters)[0] == "self"
    assert list(batch.parameters)[0] == "self"


def test_cash_flow_gateway_accepts_report_period_range():
    parameters = inspect.signature(
        StockDataGateway.fetch_cash_flow
    ).parameters

    assert list(parameters) == [
        "self",
        "symbol",
        "start_year",
        "start_quarter",
        "end_year",
        "end_quarter",
    ]


def test_etf_default_does_not_reference_missing_gateway_attribute():
    source = inspect.getsource(StockDataGateway.fetch_etf_composition)

    assert "self.gateway" not in source
    assert "NotImplementedError" in source
