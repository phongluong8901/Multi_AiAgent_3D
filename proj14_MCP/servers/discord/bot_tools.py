import json
import os
from typing import Any
from urllib.parse import quote
import requests
from config import (
    DISCORD_API_BASE,
    get_bot_token,
    get_default_channel_id,
    get_default_guild_id,
)

CHANNEL_TYPE_MAP = {
    0: "text",
    2: "voice",
    4: "category",
    5: "announcement",
    10: "announcement_thread",
    11: "public_thread",
    12: "private_thread",
    13: "stage_voice",
    15: "forum",
}


def _discord_request(
    method: str,
    path: str,
    json_body: dict[str, Any] | None = None,
    params: dict[str, Any] | None = None,
    files: dict[str, Any] | None = None,
    data: dict[str, Any] | None = None,
) -> Any:
    headers = {
        "Authorization": f"Bot {get_bot_token()}",
        "User-Agent": "MCP-Discord-Server/1.0",
    }
    url = f"{DISCORD_API_BASE}{path}"
    resp = requests.request(
        method=method,
        url=url,
        headers=headers,
        json=json_body,
        params=params,
        files=files,
        data=data,
        timeout=30,
    )
    if resp.status_code == 204:
        return None
    if not resp.ok:
        raise RuntimeError(f"Discord API loi ({resp.status_code}): {resp.text}")
    return resp.json()


def _resolve_guild_id(guild_id: str) -> str:
    resolved = guild_id.strip() or get_default_guild_id()
    if not resolved:
        raise ValueError(
            "Thieu guild_id. Hay truyen guild_id (lay tu discord_list_guilds) hoac dat DISCORD_DEFAULT_GUILD_ID trong .env."
        )
    return resolved


def _resolve_channel_id(channel_id: str) -> str:
    resolved = channel_id.strip() or get_default_channel_id()
    if not resolved:
        raise ValueError(
            "Thieu channel_id. Hay truyen channel_id (lay tu discord_list_channels) hoac dat DISCORD_DEFAULT_CHANNEL_ID trong .env."
        )
    return resolved


def register_bot_tools(mcp):
    @mcp.tool()
    def discord_get_me() -> dict:
        """Kiem tra thong tin Discord Bot hien tai (id, username)."""
        me = _discord_request("GET", "/users/@me")
        return {
            "id": me.get("id", ""),
            "username": me.get("username", ""),
            "global_name": me.get("global_name", ""),
            "bot": me.get("bot", True),
        }

    @mcp.tool()
    def discord_list_guilds() -> list[dict]:
        """Liet ke danh sach cac Server (Guild) ma Discord Bot da tham gia."""
        guilds = _discord_request("GET", "/users/@me/guilds")
        return [
            {
                "id": g.get("id", ""),
                "name": g.get("name", ""),
                "owner": g.get("owner", False),
            }
            for g in guilds
        ]

    @mcp.tool()
    def discord_list_channels(guild_id: str = "") -> list[dict]:
        """Liet ke danh sach cac kenh (text, voice, category, forum) trong mot Server Discord."""
        gid = _resolve_guild_id(guild_id)
        channels = _discord_request("GET", f"/guilds/{gid}/channels")
        return [
            {
                "id": c.get("id", ""),
                "name": c.get("name", ""),
                "type": CHANNEL_TYPE_MAP.get(c.get("type", -1), str(c.get("type"))),
                "parent_id": c.get("parent_id", ""),
                "topic": c.get("topic") or "",
            }
            for c in channels
        ]

    @mcp.tool()
    def discord_get_messages(channel_id: str = "", limit: int = 20) -> list[dict]:
        """Doc danh sach tin nhan gan nhat trong mot kenh Discord (limit toi da 100)."""
        cid = _resolve_channel_id(channel_id)
        clamped_limit = max(1, min(limit, 100))
        messages = _discord_request("GET", f"/channels/{cid}/messages", params={"limit": clamped_limit})
        output = []
        for m in messages:
            author = m.get("author", {})
            output.append({
                "id": m.get("id", ""),
                "author": author.get("username", ""),
                "author_id": author.get("id", ""),
                "is_bot": author.get("bot", False),
                "timestamp": m.get("timestamp", ""),
                "content": m.get("content", ""),
                "attachments": [a.get("filename", "") for a in m.get("attachments", [])],
            })
        return output

    @mcp.tool()
    def discord_send_message(content: str, channel_id: str = "") -> dict:
        """Gui tin nhan van ban vao mot kenh Discord (de trong channel_id de dung DISCORD_DEFAULT_CHANNEL_ID)."""
        cid = _resolve_channel_id(channel_id)
        sent = _discord_request("POST", f"/channels/{cid}/messages", json_body={"content": content})
        return {
            "message_id": sent.get("id", ""),
            "channel_id": sent.get("channel_id", cid),
            "timestamp": sent.get("timestamp", ""),
        }

    @mcp.tool()
    def discord_reply_message(channel_id: str, message_id: str, content: str) -> dict:
        """Tra loi (reply) mot tin nhan cu the trong kenh Discord."""
        cid = _resolve_channel_id(channel_id)
        payload = {
            "content": content,
            "message_reference": {"message_id": message_id},
        }
        sent = _discord_request("POST", f"/channels/{cid}/messages", json_body=payload)
        return {
            "message_id": sent.get("id", ""),
            "channel_id": sent.get("channel_id", cid),
            "reply_to": message_id,
        }

    @mcp.tool()
    def discord_send_embed(
        title: str,
        description: str,
        channel_id: str = "",
        color: int = 5814783,
    ) -> dict:
        """Gui tin nhan dang the Embed (co tieu de, mo ta, mau sac) vao kenh Discord."""
        cid = _resolve_channel_id(channel_id)
        payload = {
            "embeds": [
                {
                    "title": title,
                    "description": description,
                    "color": color,
                }
            ]
        }
        sent = _discord_request("POST", f"/channels/{cid}/messages", json_body=payload)
        return {
            "message_id": sent.get("id", ""),
            "channel_id": sent.get("channel_id", cid),
        }

    @mcp.tool()
    def discord_send_file(file_path: str, content: str = "", channel_id: str = "") -> dict:
        """Gui file hoac anh tu may tinh vao mot kenh Discord."""
        if not os.path.isfile(file_path):
            raise FileNotFoundError(f"Khong tim thay file: {file_path}")
        cid = _resolve_channel_id(channel_id)
        file_name = os.path.basename(file_path)
        payload_json = json.dumps({"content": content}) if content else json.dumps({})
        with open(file_path, "rb") as f:
            sent = _discord_request(
                "POST",
                f"/channels/{cid}/messages",
                data={"payload_json": payload_json},
                files={"files[0]": (file_name, f)},
            )
        return {
            "message_id": sent.get("id", ""),
            "channel_id": sent.get("channel_id", cid),
            "file_name": file_name,
        }

    @mcp.tool()
    def discord_add_reaction(channel_id: str, message_id: str, emoji: str) -> str:
        """Tha reaction vao mot tin nhan Discord (emoji la ky tu Unicode hoac 'name:id' cho custom emoji)."""
        cid = _resolve_channel_id(channel_id)
        encoded_emoji = quote(emoji, safe="")
        _discord_request("PUT", f"/channels/{cid}/messages/{message_id}/reactions/{encoded_emoji}/@me")
        return f"Da tha reaction '{emoji}' vao tin nhan {message_id}."

    @mcp.tool()
    def discord_pin_message(channel_id: str, message_id: str) -> str:
        """Ghim mot tin nhan trong kenh Discord."""
        cid = _resolve_channel_id(channel_id)
        _discord_request("PUT", f"/channels/{cid}/pins/{message_id}")
        return f"Da ghim tin nhan {message_id} trong kenh {cid}."

    @mcp.tool()
    def discord_delete_message(channel_id: str, message_id: str) -> str:
        """Xoa mot tin nhan trong kenh Discord."""
        cid = _resolve_channel_id(channel_id)
        _discord_request("DELETE", f"/channels/{cid}/messages/{message_id}")
        return f"Da xoa tin nhan {message_id} trong kenh {cid}."

    @mcp.tool()
    def discord_create_thread(channel_id: str, name: str, message_id: str = "") -> dict:
        """Tao thread moi trong kenh Discord (tu mot message_id co san hoac thread doc lap)."""
        cid = _resolve_channel_id(channel_id)
        if message_id.strip():
            thread = _discord_request(
                "POST",
                f"/channels/{cid}/messages/{message_id.strip()}/threads",
                json_body={"name": name},
            )
        else:
            thread = _discord_request(
                "POST",
                f"/channels/{cid}/threads",
                json_body={"name": name, "type": 11},
            )
        return {
            "thread_id": thread.get("id", ""),
            "name": thread.get("name", ""),
            "parent_id": thread.get("parent_id", cid),
        }

    @mcp.tool()
    def discord_send_dm(user_id: str, content: str) -> dict:
        """Gui tin nhan truc tiep (DM) tu Bot toi mot nguoi dung Discord theo user_id."""
        dm_channel = _discord_request("POST", "/users/@me/channels", json_body={"recipient_id": user_id})
        dm_id = dm_channel["id"]
        sent = _discord_request("POST", f"/channels/{dm_id}/messages", json_body={"content": content})
        return {
            "message_id": sent.get("id", ""),
            "dm_channel_id": dm_id,
            "recipient_id": user_id,
        }
