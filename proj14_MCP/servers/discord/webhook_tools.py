from typing import Any
import requests
from config import get_default_webhook_url


def _resolve_webhook(webhook_url: str) -> str:
    url = webhook_url.strip() or get_default_webhook_url()
    if not url:
        raise ValueError(
            "Thieu webhook_url. Hay truyen webhook_url hoac dat DISCORD_WEBHOOK_URL trong .env."
        )
    return url


def register_webhook_tools(mcp):
    @mcp.tool()
    def discord_webhook_send(content: str, username: str = "", webhook_url: str = "") -> str:
        """Gui tin nhan nhanh qua Discord Webhook (khong can DISCORD_BOT_TOKEN)."""
        url = _resolve_webhook(webhook_url)
        payload: dict[str, Any] = {"content": content}
        if username.strip():
            payload["username"] = username.strip()
        resp = requests.post(url, json=payload, timeout=30)
        if not resp.ok:
            raise RuntimeError(f"Discord Webhook loi ({resp.status_code}): {resp.text}")
        return "Da gui tin nhan qua Discord Webhook thanh cong."

    @mcp.tool()
    def discord_webhook_send_embed(
        title: str,
        description: str,
        username: str = "",
        color: int = 5814783,
        webhook_url: str = "",
    ) -> str:
        """Gui the Embed (tieu de, mo ta, mau sac) qua Discord Webhook."""
        url = _resolve_webhook(webhook_url)
        payload: dict[str, Any] = {
            "embeds": [
                {
                    "title": title,
                    "description": description,
                    "color": color,
                }
            ]
        }
        if username.strip():
            payload["username"] = username.strip()
        resp = requests.post(url, json=payload, timeout=30)
        if not resp.ok:
            raise RuntimeError(f"Discord Webhook loi ({resp.status_code}): {resp.text}")
        return "Da gui Embed qua Discord Webhook thanh cong."
