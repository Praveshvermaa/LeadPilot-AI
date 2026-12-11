from typing import Any

from langchain_core.tools import tool
from langchain_core.runnables import RunnableConfig

from app.database import AsyncSessionLocal
from app.services.google_tokens import get_google_access_token
from app.services.gmail_mcp import gmail_mcp_tools


@tool
async def search_gmail_threads(
    query: str,
    page_size: int = 10,
    config: RunnableConfig = None,
) -> Any:
    """
    Search the authenticated user's Gmail threads.

    Convert natural-language search requests into Gmail search syntax.

    Examples:
    - from:john@example.com
    - is:unread
    - newer_than:7d
    - subject:meeting
    - from:john@example.com newer_than:30d

    Returns matching thread summaries. Use get_thread to retrieve
    complete conversations and message bodies.
    """

    if not query.strip():
        raise ValueError("Gmail search query cannot be empty.")

    if not 1 <= page_size <= 50:
        raise ValueError("page_size must be between 1 and 50.")

    if not config or "user_id" not in config.get("configurable", {}):
        raise ValueError("Authenticated user context is missing.")

    user_id = config["configurable"]["user_id"]

    # Resolve this user's Google access token.
    async with AsyncSessionLocal() as db:
        access_token = await get_google_access_token(db, user_id)

    # Create an authenticated MCP connection for this invocation.
    async with gmail_mcp_tools(access_token) as gmail_tools:

        search_tool = next(
            (
                gmail_tool
                for gmail_tool in gmail_tools
                if gmail_tool.name == "search_threads"
            ),
            None,
        )

        if search_tool is None:
            raise RuntimeError(
                "Google Gmail MCP does not expose search_threads."
            )

        result = await search_tool.ainvoke(
            {
                "query": query,
                "pageSize": page_size,
            },
            config=config,
        )

        return result
