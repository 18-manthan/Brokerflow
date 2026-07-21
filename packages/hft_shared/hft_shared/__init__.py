"""Brokerflow — shared domain types and Kafka topic names."""

from enum import StrEnum


class UserRole(StrEnum):
    TRADER = "TRADER"
    GURU = "GURU"
    ADMIN = "ADMIN"


class KafkaTopics:
    USER_CREATED = "identity.user.created"
    TRADE_SIGNAL = "execution.signal.created"
    ORDER_SUBMITTED = "execution.order.submitted"
    ORDER_FILLED = "execution.order.filled"
    PORTFOLIO_UPDATED = "portfolio.updated"
    NOTIFICATION = "notification.dispatch"
