
from typing import Any

from langchain_core.runnables import RunnableConfig

from app.database import AsyncSessionLocal
from app.services.google_tokens import get_google_access_token
from app.services.gmail_mcp import gmail_mcp_tools


def get_user_id(config: RunnableConfig) -> int:
    if not config or config.get("configurable", {}).get("user_id") is None:
        raise ValueError("Authenticated user context is missing.")

    try:
        return int(config["configurable"]["user_id"])
    except (TypeError, ValueError):
        raise ValueError("Invalid authenticated user ID.")

async def invoke_gmail_tool(
    tool_name: str,
    arguments: dict[str, Any],
    config: RunnableConfig,
) -> Any:
    user_id = get_user_id(config)

    async with AsyncSessionLocal() as db:
        access_token = await get_google_access_token(db, user_id)

    async with gmail_mcp_tools(access_token) as gmail_tools:
        
        gmail_tool = next(
            (tool for tool in gmail_tools if tool.name == tool_name),
            None,
        )

        if gmail_tool is None:
            raise RuntimeError(
                f"Gmail MCP tool '{tool_name}' is unavailable."
            )

        return await gmail_tool.ainvoke(
            arguments,
            config=config,
        )
