import os
from typing import Any
import requests
from config import get_bot_token, get_default_chat_id


def _bot_api_call(
    method: str,
    payload: dict[str, Any] | None = None,
    files: dict[str, Any] | None = None,
) -> Any:
    token = get_bot_token()
    url = f"https://api.telegram.org/bot{token}/{method}"
    if files:
        resp = requests.post(url, data=payload or {}, files=files, timeout=30)
    else:
        resp = requests.post(url, json=payload or {}, timeout=30)
    data = resp.json()
    if not data.get("ok"):
        raise RuntimeError(f"Telegram Bot API loi ({data.get('error_code')}): {data.get('description')}")
    return data.get("result")


def _resolve_chat_id(chat_id: str) -> str:
    resolved = chat_id.strip() or get_default_chat_id()
    if not resolved:
        raise ValueError(
            "Thieu chat_id. Hay truyen tham so chat_id hoac dat TELEGRAM_DEFAULT_CHAT_ID trong .env."
        )
    return resolved


def register_bot_tools(mcp):
    @mcp.tool()
    def tg_bot_get_me() -> dict:
        """Kiem tra thong tin Telegram Bot hien tai (id, username, ten bot)."""
        return _bot_api_call("getMe")

    @mcp.tool()
    def tg_bot_get_updates(limit: int = 20, offset: int = 0) -> list[dict]:
        """Lay danh sach tin nhan/su kien moi nhat gui toi Telegram Bot (dung de xem chat_id hoac doc tin nhan toi bot)."""
        payload: dict[str, Any] = {"limit": limit}
        if offset:
            payload["offset"] = offset
        updates = _bot_api_call("getUpdates", payload)
        results = []
        for u in updates:
            msg = u.get("message") or u.get("edited_message") or u.get("channel_post") or {}
            chat = msg.get("chat", {})
            sender = msg.get("from", {})
            results.append({
                "update_id": u.get("update_id"),
                "message_id": msg.get("message_id"),
                "chat_id": chat.get("id"),
                "chat_type": chat.get("type", ""),
                "chat_title": chat.get("title") or chat.get("username") or chat.get("first_name", ""),
                "from_user": sender.get("username") or sender.get("first_name", ""),
                "date": msg.get("date"),
                "text": msg.get("text") or msg.get("caption") or "",
            })
        return results

    @mcp.tool()
    def tg_bot_send_message(text: str, chat_id: str = "", parse_mode: str = "") -> dict:
        """Gui tin nhan van ban qua Telegram Bot. De trong chat_id de dung TELEGRAM_DEFAULT_CHAT_ID."""
        target = _resolve_chat_id(chat_id)
        payload: dict[str, Any] = {"chat_id": target, "text": text}
        if parse_mode in {"HTML", "Markdown", "MarkdownV2"}:
            payload["parse_mode"] = parse_mode
        res = _bot_api_call("sendMessage", payload)
        return {
            "message_id": res.get("message_id"),
            "chat_id": res.get("chat", {}).get("id"),
            "text": res.get("text", ""),
        }

    @mcp.tool()
    def tg_bot_send_photo(photo: str, caption: str = "", chat_id: str = "") -> dict:
        """Gui anh qua Telegram Bot. Tham so photo co the la URL cong khai hoac duong dan file anh cuc bo."""
        target = _resolve_chat_id(chat_id)
        payload: dict[str, Any] = {"chat_id": target}
        if caption:
            payload["caption"] = caption
        if os.path.isfile(photo):
            with open(photo, "rb") as f:
                res = _bot_api_call("sendPhoto", payload=payload, files={"photo": f})
        else:
            payload["photo"] = photo
            res = _bot_api_call("sendPhoto", payload=payload)
        return {
            "message_id": res.get("message_id"),
            "chat_id": res.get("chat", {}).get("id"),
        }

    @mcp.tool()
    def tg_bot_send_document(file_path: str, caption: str = "", chat_id: str = "") -> dict:
        """Gui file/tai lieu tu may tinh qua Telegram Bot."""
        if not os.path.isfile(file_path):
            raise FileNotFoundError(f"Khong tim thay file: {file_path}")
        target = _resolve_chat_id(chat_id)
        payload: dict[str, Any] = {"chat_id": target}
        if caption:
            payload["caption"] = caption
        with open(file_path, "rb") as f:
            res = _bot_api_call("sendDocument", payload=payload, files={"document": f})
        return {
            "message_id": res.get("message_id"),
            "chat_id": res.get("chat", {}).get("id"),
            "file_name": os.path.basename(file_path),
        }

    @mcp.tool()
    def tg_bot_get_chat(chat_id: str = "") -> dict:
        """Lay thong tin chi tiet cua mot cuoc tro chuyen, nhom hoac kenh ma Bot tham gia."""
        target = _resolve_chat_id(chat_id)
        return _bot_api_call("getChat", {"chat_id": target})

    @mcp.tool()
    def tg_bot_pin_message(chat_id: str, message_id: int, disable_notification: bool = True) -> str:
        """Ghim mot tin nhan trong nhom/kenh (Bot can co quyen ghim tin nhan)."""
        target = _resolve_chat_id(chat_id)
        _bot_api_call(
            "pinChatMessage",
            {
                "chat_id": target,
                "message_id": message_id,
                "disable_notification": disable_notification,
            },
        )
        return f"Da ghim tin nhan {message_id} trong chat {target}."

    @mcp.tool()
    def tg_bot_delete_message(chat_id: str, message_id: int) -> str:
        """Xoa mot tin nhan do Bot gui hoac trong nhom ma Bot co quyen quan tri."""
        target = _resolve_chat_id(chat_id)
        _bot_api_call("deleteMessage", {"chat_id": target, "message_id": message_id})
        return f"Da xoa tin nhan {message_id} trong chat {target}."
