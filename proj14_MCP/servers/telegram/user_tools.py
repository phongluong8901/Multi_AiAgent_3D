import os
from contextlib import asynccontextmanager
from typing import Any
from config import SESSION_PATH, get_user_api_credentials


def _parse_chat_target(chat: str) -> int | str:
    value = chat.strip()
    if value.lstrip("-").isdigit():
        return int(value)
    return value


@asynccontextmanager
async def _get_authorized_client():
    try:
        from telethon import TelegramClient
    except ImportError as exc:
        raise RuntimeError(
            "Chua cai dat thu vien telethon. Hay chay: pip install telethon"
        ) from exc

    api_id, api_hash = get_user_api_credentials()
    client = TelegramClient(SESSION_PATH, api_id, api_hash)
    await client.connect()
    try:
        if not await client.is_user_authorized():
            raise RuntimeError(
                "Chua dang nhap tai khoan Telegram ca nhan. "
                "Hay chay: .\\.venv\\Scripts\\python.exe servers/telegram/server.py --auth"
            )
        yield client
    finally:
        await client.disconnect()


def register_user_tools(mcp):
    @mcp.tool()
    async def tg_user_get_me() -> dict:
        """Lay thong tin tai khoan Telegram ca nhan dang dang nhap qua Telethon."""
        async with _get_authorized_client() as client:
            me = await client.get_me()
            return {
                "id": me.id,
                "username": me.username or "",
                "first_name": me.first_name or "",
                "last_name": me.last_name or "",
                "phone": me.phone or "",
            }

    @mcp.tool()
    async def tg_user_list_dialogs(limit: int = 20) -> list[dict]:
        """Liet ke danh sach cuoc tro chuyen gan nhat (ca nhan, nhom, kenh) cua tai khoan Telegram ca nhan."""
        async with _get_authorized_client() as client:
            dialogs = []
            async for d in client.iter_dialogs(limit=limit):
                chat_type = "user"
                if d.is_channel:
                    chat_type = "channel"
                elif d.is_group:
                    chat_type = "group"
                dialogs.append({
                    "chat_id": d.id,
                    "name": d.name or "",
                    "username": getattr(d.entity, "username", None) or "",
                    "type": chat_type,
                    "unread_count": d.unread_count,
                    "last_message": (d.message.message or "")[:200] if d.message else "",
                })
            return dialogs

    @mcp.tool()
    async def tg_user_get_messages(chat: str, limit: int = 20) -> list[dict]:
        """Doc tin nhan gan nhat trong mot cuoc tro chuyen (chat co the la chat_id, '@username', hoac 'me')."""
        target = _parse_chat_target(chat)
        async with _get_authorized_client() as client:
            messages = []
            async for msg in client.iter_messages(target, limit=limit):
                sender = await msg.get_sender()
                sender_name = ""
                if sender:
                    sender_name = (
                        getattr(sender, "username", None)
                        or getattr(sender, "first_name", None)
                        or getattr(sender, "title", None)
                        or str(sender.id)
                    )
                messages.append({
                    "id": msg.id,
                    "date": msg.date.isoformat() if msg.date else "",
                    "sender": sender_name,
                    "out": bool(msg.out),
                    "text": msg.message or "",
                    "has_media": bool(msg.media),
                })
            return messages

    @mcp.tool()
    async def tg_user_search_messages(query: str, chat: str = "", limit: int = 20) -> list[dict]:
        """Tim kiem tin nhan theo tu khoa trong 1 cuoc tro chuyen cu the hoac toan bo tai khoan (neu de trong chat)."""
        entity: Any = _parse_chat_target(chat) if chat.strip() else None
        async with _get_authorized_client() as client:
            results = []
            async for msg in client.iter_messages(entity, search=query, limit=limit):
                chat_obj = await msg.get_chat()
                chat_title = (
                    getattr(chat_obj, "title", None)
                    or getattr(chat_obj, "username", None)
                    or getattr(chat_obj, "first_name", None)
                    or ""
                )
                results.append({
                    "id": msg.id,
                    "chat_id": msg.chat_id,
                    "chat_title": chat_title,
                    "date": msg.date.isoformat() if msg.date else "",
                    "text": msg.message or "",
                })
            return results

    @mcp.tool()
    async def tg_user_send_message(chat: str, text: str) -> dict:
        """Gui tin nhan tu tai khoan Telegram ca nhan toi chat_id, '@username', so dien thoai, hoac 'me'."""
        target = _parse_chat_target(chat)
        async with _get_authorized_client() as client:
            sent = await client.send_message(target, text)
            return {
                "message_id": sent.id,
                "chat_id": sent.chat_id,
                "date": sent.date.isoformat() if sent.date else "",
            }

    @mcp.tool()
    async def tg_user_reply_message(chat: str, message_id: int, text: str) -> dict:
        """Tra loi (reply) mot tin nhan cu the bang tai khoan Telegram ca nhan."""
        target = _parse_chat_target(chat)
        async with _get_authorized_client() as client:
            sent = await client.send_message(target, text, reply_to=message_id)
            return {
                "message_id": sent.id,
                "chat_id": sent.chat_id,
                "reply_to": message_id,
            }

    @mcp.tool()
    async def tg_user_forward_message(from_chat: str, message_id: int, to_chat: str) -> dict:
        """Chuyen tiep (forward) mot tin nhan sang cuoc tro chuyen khac bang tai khoan ca nhan."""
        src = _parse_chat_target(from_chat)
        dst = _parse_chat_target(to_chat)
        async with _get_authorized_client() as client:
            fwd = await client.forward_messages(dst, message_id, from_peer=src)
            fwd_msg = fwd[0] if isinstance(fwd, list) else fwd
            return {
                "message_id": fwd_msg.id,
                "to_chat_id": fwd_msg.chat_id,
            }

    @mcp.tool()
    async def tg_user_mark_as_read(chat: str) -> str:
        """Danh dau da doc toan bo tin nhan trong mot cuoc tro chuyen."""
        target = _parse_chat_target(chat)
        async with _get_authorized_client() as client:
            await client.send_read_acknowledge(target)
            return f"Da danh dau da doc cuoc tro chuyen: {chat}"

    @mcp.tool()
    async def tg_user_send_file(chat: str, file_path: str, caption: str = "") -> dict:
        """Gui file hoac anh tu may tinh bang tai khoan Telegram ca nhan."""
        if not os.path.isfile(file_path):
            raise FileNotFoundError(f"Khong tim thay file: {file_path}")
        target = _parse_chat_target(chat)
        async with _get_authorized_client() as client:
            sent = await client.send_file(target, file_path, caption=caption or None)
            return {
                "message_id": sent.id,
                "chat_id": sent.chat_id,
                "file_name": os.path.basename(file_path),
            }
