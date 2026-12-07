import os
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))

DISCORD_API_BASE = "https://discord.com/api/v10"


def get_bot_token() -> str:
    token = os.getenv("DISCORD_BOT_TOKEN", "").strip()
    if not token:
        raise ValueError(
            "Thieu DISCORD_BOT_TOKEN trong file .env. "
            "Hay tao Bot tai https://discord.com/developers/applications va dien DISCORD_BOT_TOKEN vao .env."
        )
    return token


def get_default_guild_id() -> str:
    return os.getenv("DISCORD_DEFAULT_GUILD_ID", "").strip()


def get_default_channel_id() -> str:
    return os.getenv("DISCORD_DEFAULT_CHANNEL_ID", "").strip()


def get_default_webhook_url() -> str:
    return os.getenv("DISCORD_WEBHOOK_URL", "").strip()
