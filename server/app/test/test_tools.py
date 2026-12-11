
import asyncio

from app.database import AsyncSessionLocal
from app.services.google_tokens import get_google_access_token
from app.services.gmail_mcp import gmail_mcp_tools


async def main():
    # Use your existing authenticated user's ID.
    user_id = 2

    async with AsyncSessionLocal() as db:
        access_token = await get_google_access_token(db, user_id)

    async with gmail_mcp_tools(access_token) as gmail_tools:

        for name in ["get_thread", "get_message"]:
            gmail_tool = next(
                (t for t in gmail_tools if t.name == name),
                None,
            )

            if gmail_tool is None:
                print(f"{name} not found")
                continue

            print(f"\nTool: {gmail_tool.name}")
            print("Description:", gmail_tool.description)
            print("Arguments:", gmail_tool.args)

            if gmail_tool.args_schema:
                print(
                    "Schema:",
                    gmail_tool.args_schema.model_json_schema(),
                )


if __name__ == "__main__":
    asyncio.run(main())
