
from typing import Any, Literal

from langchain_core.tools import tool
from langchain_core.runnables import RunnableConfig
from langgraph.types import interrupt

from app.tools.gmail_helpers import invoke_gmail_tool


@tool
async def search_gmail_threads(
    query: str,
    page_size: int = 10,
    config: RunnableConfig = None,
) -> Any:
    """Search the authenticated user's Gmail threads."""

    if not query.strip():
        raise ValueError("Gmail search query cannot be empty.")

    if not 1 <= page_size <= 50:
        raise ValueError("page_size must be between 1 and 50.")

    return await invoke_gmail_tool(
        tool_name="search_threads",
        arguments={
            "query": query,
            "pageSize": page_size,
        },
        config=config,
    )


@tool
async def get_gmail_thread(
    thread_id: str,
    message_format: Literal[
        "MINIMAL",
        "FULL_CONTENT",
        "METADATA_ONLY",
        "PLAIN_TEXT",
    ] = "PLAIN_TEXT",
    config: RunnableConfig = None,
) -> Any:
    """Retrieve a complete Gmail conversation."""

    if not thread_id.strip():
        raise ValueError("Thread ID cannot be empty.")

    return await invoke_gmail_tool(
        tool_name="get_thread",
        arguments={
            "threadId": thread_id,
            "messageFormat": message_format,
        },
        config=config,
    )


@tool
async def create_gmail_draft(
    to: list[str],
    subject: str,
    body: str,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    include_signature: bool = False,
    config: RunnableConfig = None,
) -> Any:
    """
    Create and save a Gmail draft.
    Does not send the email.
    """

    if not to or not any(address.strip() for address in to):
        raise ValueError("At least one recipient is required.")

    if not subject.strip():
        raise ValueError("Email subject cannot be empty.")

    if not body.strip():
        raise ValueError("Email body cannot be empty.")

    arguments = {
        "to": to,
        "subject": subject,
        "body": body,
        "includeSignature": include_signature,
    }

    if cc:
        arguments["cc"] = cc

    if bcc:
        arguments["bcc"] = bcc

    return await invoke_gmail_tool(
        tool_name="create_draft",
        arguments=arguments,
        config=config,
    )


@tool
async def send_gmail_message(
    to: list[str],
    subject: str,
    body: str,
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    config: RunnableConfig = None,
) -> Any:
    """
    Send an email only after explicit human approval.
    The email details are presented for approval before sending.
    """

    if not to or not any(address.strip() for address in to):
        raise ValueError("At least one recipient is required.")

    if not subject.strip():
        raise ValueError("Email subject cannot be empty.")

    if not body.strip():
        raise ValueError("Email body cannot be empty.")

    approval = interrupt({
    "type": "gmail_send_approval",
    "action": "send_email",
    "to": to,
    "cc": cc or [],
    "bcc": bcc or [],
    "subject": subject,
    "body": body,
    "message": "Review this email before sending.",
    })

    if approval is not True:
       return {
        "status": "cancelled",
        "message": "Email was not sent.",
         }

    arguments = {
        "to": to,
        "subject": subject,
        "body": body,
    }

    if cc:
        arguments["cc"] = cc

    if bcc:
        arguments["bcc"] = bcc

    return await invoke_gmail_tool(
        tool_name="send_message",
        arguments=arguments,
        config=config,
    )
