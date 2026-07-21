import json

from cryptography.fernet import Fernet, InvalidToken

from app.config import get_settings
from hft_broker_sdk.base import BrokerCredentials

# Local-dev default — override with CREDENTIALS_FERNET_KEY in production.
_DEV_FERNET_KEY = "nosC5cvRBSX-lZH3Wq872u-vHAsnbO77Y675phFxA9I="


def _fernet() -> Fernet:
    settings = get_settings()
    key = (settings.credentials_fernet_key or _DEV_FERNET_KEY).strip()
    return Fernet(key.encode())


def encrypt_credentials(credentials: BrokerCredentials) -> str:
    payload = credentials.model_dump_json()
    return _fernet().encrypt(payload.encode()).decode()


def decrypt_credentials(token: str) -> BrokerCredentials:
    try:
        raw = _fernet().decrypt(token.encode()).decode()
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt broker credentials") from exc
    return BrokerCredentials.model_validate(json.loads(raw))
