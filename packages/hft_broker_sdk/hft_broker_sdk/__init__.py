"""Broker Adapter SDK — normalized interface over brokerage APIs (RUD Module 2)."""

from hft_broker_sdk.base import (
    BrokerAdapter,
    BrokerCredentials,
    BrokerId,
    NormalizedBalance,
    NormalizedOrder,
    NormalizedOrderRequest,
    NormalizedPosition,
    OAuthCallbackResult,
    OAuthStartResult,
    OrderSide,
    OrderStatus,
    OrderType,
)
from hft_broker_sdk.paper import PaperBrokerAdapter

__all__ = [
    "BrokerAdapter",
    "BrokerCredentials",
    "BrokerId",
    "NormalizedBalance",
    "NormalizedOrder",
    "NormalizedOrderRequest",
    "NormalizedPosition",
    "OAuthCallbackResult",
    "OAuthStartResult",
    "OrderSide",
    "OrderStatus",
    "OrderType",
    "PaperBrokerAdapter",
]
