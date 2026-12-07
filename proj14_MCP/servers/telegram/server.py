import asyncio
import sys
from mcp.server.mcpserver import MCPServer
from bot_tools import register_bot_tools
from config import SESSION_PATH, get_user_api_credentials
from user_tools import register_user_tools

mcp = MCPServer("telegram")
register_bot_tools(mcp)
register_user_tools(mcp)


async def run_user_auth():
    try:
        from telethon import TelegramClient
    except ImportError as exc:
        raise RuntimeError("Chua cai dat telethon. Hay chay: pip install telethon") from exc

    api_id, api_hash = get_user_api_credentials()
    client = TelegramClient(SESSION_PATH, api_id, api_hash)
    await client.start()
    me = await client.get_me()
    print(f"Dang nhap Telegram thanh cong: {me.first_name} (@{me.username or 'no_username'}, ID={me.id})")
    print(f"Da luu session tai: {SESSION_PATH}.session")
    await client.disconnect()


if __name__ == "__main__":
    if "--auth" in sys.argv:
        asyncio.run(run_user_auth())
    else:
        mcp.run(transport="stdio")
