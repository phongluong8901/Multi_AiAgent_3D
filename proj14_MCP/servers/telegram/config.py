import os
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

SESSION_PATH = os.path.join(BASE_DIR, "user")


def get_bot_token() -> str:
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    if not token:
        raise ValueError(
            "Thieu TELEGRAM_BOT_TOKEN trong file .env. "
            "Hay tao bot qua @BotFather va dien TELEGRAM_BOT_TOKEN vao .env."
        )
    return token


def get_default_chat_id() -> str:
    return os.getenv("TELEGRAM_DEFAULT_CHAT_ID", "").strip()


def get_user_api_credentials() -> tuple[int, str]:
    api_id_raw = os.getenv("TELEGRAM_API_ID", "").strip()
    api_hash = os.getenv("TELEGRAM_API_HASH", "").strip()
    if not api_id_raw or not api_hash:
        raise ValueError(
            "Thieu TELEGRAM_API_ID hoac TELEGRAM_API_HASH trong file .env. "
            "Hay lay tai https://my.telegram.org/apps va dien vao .env."
        )
    try:
        api_id = int(api_id_raw)
    except ValueError as exc:
        raise ValueError("TELEGRAM_API_ID phai la so nguyen.") from exc
    return api_id, api_hash
