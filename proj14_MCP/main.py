import asyncio
from dotenv import load_dotenv
from src.core.mcp_manager import MCPManager
from src.core.agent import MCPAgent
from src.llm.gemini import GeminiProvider

load_dotenv()


async def main():
    mcp_manager = MCPManager("mcp_servers.json")
    try:
        await mcp_manager.connect_all()
        print(f"Da ket noi {len(mcp_manager.sessions)} MCP server, tong {len(mcp_manager.tools_schema)} tools.")

        agent = MCPAgent(GeminiProvider(), mcp_manager)
        while True:
            user_input = input("\nBan: ").strip()
            if user_input.lower() in {"exit", "quit"}:
                break
            if not user_input:
                continue
            result = await agent.chat_with_trace(user_input)
            u = result["usage"]
            print(f"\nAI: {result['reply']}")
            print(
                f"  [STATS] Tools nap: {result['tools_sent']}/{result['total_tools']} | "
                f"Luot LLM: {u['llm_requests']} | Tool goi: {u['tool_calls']} | "
                f"In: {u['input_tokens']:,} | Out: {u['output_tokens']:,} | "
                f"Tong: {u['total_tokens']:,} tok | {u['duration_sec']}s"
            )
    finally:
        await mcp_manager.close()


if __name__ == "__main__":
    asyncio.run(main())