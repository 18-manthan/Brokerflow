from hft_broker_sdk import PaperBrokerAdapter
from hft_broker_sdk.base import BrokerAdapter, BrokerId

from app.models import BrokerProvider

_ADAPTERS: dict[BrokerProvider, BrokerAdapter] = {
    BrokerProvider.PAPER: PaperBrokerAdapter(),
}

_CATALOG: list[tuple[BrokerProvider, str, bool]] = [
    (BrokerProvider.PAPER, "Paper Trading", True),
    (BrokerProvider.ALPACA, "Alpaca", False),
    (BrokerProvider.INTERACTIVE_BROKERS, "Interactive Brokers", False),
    (BrokerProvider.ZERODHA, "Zerodha Kite", False),
    (BrokerProvider.TRADIER, "Tradier / Schwab", False),
]


def list_brokers() -> list[tuple[BrokerProvider, str, bool, bool]]:
    """Return (id, display_name, supported, oauth_ready)."""
    result: list[tuple[BrokerProvider, str, bool, bool]] = []
    for broker_id, name, supported in _CATALOG:
        oauth_ready = broker_id in _ADAPTERS
        result.append((broker_id, name, supported, oauth_ready))
    return result


def get_adapter(broker_id: BrokerProvider) -> BrokerAdapter:
    adapter = _ADAPTERS.get(broker_id)
    if adapter is None:
        raise KeyError(f"No adapter registered for {broker_id}")
    return adapter


def to_sdk_broker_id(broker_id: BrokerProvider) -> BrokerId:
    return BrokerId(broker_id.value)
