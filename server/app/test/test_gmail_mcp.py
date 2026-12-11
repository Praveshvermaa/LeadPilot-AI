
import asyncio
import selectors

from app.database import AsyncSessionLocal
from app.services.google_tokens import get_google_access_token
from app.services.gmail_mcp import gmail_mcp_tools


async def main():
    user_id = 1  # Replace with your connected user's ID.

    async with AsyncSessionLocal() as db:
        access_token = await get_google_access_token(db, user_id)

    async with gmail_mcp_tools(access_token) as gmail_tools:
        for name in ["get_thread", "get_message"]:
            gmail_tool = next(
                (t for t in gmail_tools if t.name == name),
                None,
            )

            if not gmail_tool:
                print(f"{name}: NOT FOUND")
                continue

            print(f"\nTool: {name}")
            print("Description:", gmail_tool.description)
            print("Arguments:", gmail_tool.args)


if __name__ == "__main__":
    asyncio.run(
        main(),
        loop_factory=lambda: asyncio.SelectorEventLoop(
            selectors.SelectSelector()
        ),
    )
