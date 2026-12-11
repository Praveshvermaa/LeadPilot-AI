
from fastapi import APIRouter, Depends, Request, HTTPException
import logging
import time

logger = logging.getLogger(__name__)

from app.api.dependencies import get_current_user
from app.models.user import User
from app.schemas.agent import (
    AgentChatRequest,
    AgentChatResponse,
    AgentApprovalRequest,
)

from langchain_core.messages import HumanMessage, AIMessage
from langgraph.types import Command


agent_router = APIRouter(
    prefix="/agent",
    tags=["CRM Agent"],
)


@agent_router.post("/chat", response_model=AgentChatResponse)
async def chat_with_agent(
    chat_request: AgentChatRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    graph = request.app.state.graph

    config = {
        "configurable": {
           "thread_id": f"user_{current_user.id}_{chat_request.thread_id}",
            "user_id": current_user.id,
        }
    }

    try:
        logger.info(
          "Agent request | user_id=%s | thread_id=%s | message=%s",
           current_user.id,
           chat_request.thread_id,
           chat_request.message,
        )
        result = await graph.ainvoke(
            {
                "messages": [
                    HumanMessage(content=chat_request.message)
                ]
            },
            config=config,
        )
        logger.info(
          "Agent execution completed | user_id=%s | thread_id=%s",      
    current_user.id,      
    chat_request.thread_id        ,
)

        logger.info(      
    "Agent returned %d messages"      ,
    len(result.get("messages",         [])),
)
        # Check whether the graph paused for approval
        interrupts = result.get("__interrupt__", [])


        if interrupts:
         logger.info(
        "HITL APPROVAL REQUESTED | user_id=%s | thread_id=%s | "
        "interrupt_count=%d | actions=%s",
        current_user.id,
        chat_request.thread_id,
        len(interrupts),
        [
            item.value.get("action")
            for item in interrupts
            if isinstance(item.value, dict)
        ],
    )

        if interrupts:
            return AgentChatResponse(
                thread_id=chat_request.thread_id,
                status="approval_required",
                pending_approval=interrupts[0].value,
            )

        # Get the latest AI response
        last_message = result["messages"][-1]

        if not isinstance(last_message, AIMessage):
            raise HTTPException(
                status_code=500,
                detail="Agent did not return a final response",
            )

        return AgentChatResponse(
            thread_id=chat_request.thread_id,
            status="completed",
            response=last_message.content,
        )

    except HTTPException:
        raise

    except Exception as e:
        logger.exception("Agent execution failed")

        raise HTTPException(
        status_code=500,
        detail=f"Agent execution failed: {str(e)}",
        )


def validate_mcp_elicitation_response(
    interrupt_value: dict,
    response: dict,
) -> None:
    """Validate a submitted response against the pending MCP form."""

    if not isinstance(response, dict):
        raise HTTPException(
            status_code=422,
            detail="Invalid Gmail elicitation response.",
        )

    answers = response.get("responses")

    if not isinstance(answers, dict):
        raise HTTPException(
            status_code=422,
            detail="MCP response must contain a responses object.",
        )

    requests = interrupt_value.get("requests", [])
    expected_keys = {item["key"] for item in requests}

    if set(answers.keys()) != expected_keys:
        raise HTTPException(
            status_code=422,
            detail="Response keys do not match the pending Gmail request.",
        )

    for request_item in requests:
        key = request_item["key"]
        answer = answers[key]

        if not isinstance(answer, dict):
            raise HTTPException(
                status_code=422,
                detail="Invalid response format.",
            )

        action = answer.get("action")

        if action not in {"accept", "decline", "cancel"}:
            raise HTTPException(
                status_code=422,
                detail="Invalid elicitation action.",
            )

        # Decline and cancel do not require form content.
        if action != "accept":
            continue

        # URL elicitation does not require form content.
        if request_item.get("mode") == "url":
            continue

        content = answer.get("content")

        if not isinstance(content, dict):
            raise HTTPException(
                status_code=422,
                detail="Accepted form response requires content.",
            )

        schema = request_item.get("requested_schema", {})
        properties = schema.get("properties", {})
        required = schema.get("required", [])

        if not set(required).issubset(content.keys()):
            raise HTTPException(
                status_code=422,
                detail="Required form fields are missing.",
            )

        if not set(content.keys()).issubset(properties.keys()):
            raise HTTPException(
                status_code=422,
                detail="Unexpected form fields were submitted.",
            )

        # Validate enum choices supplied by the MCP server.
        for field, value in content.items():
            allowed_values = properties[field].get("enum")

            if allowed_values is not None and value not in allowed_values:
                raise HTTPException(
                    status_code=422,
                    detail=f"Invalid value for form field: {field}",
                )




@agent_router.post("/approval", response_model=AgentChatResponse)
async def handle_approval(
    approval_request: AgentApprovalRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    graph = request.app.state.graph

    config = {
        "configurable": {
            "thread_id": f"user_{current_user.id}_{approval_request.thread_id}",
            "user_id": current_user.id,
        }
    }

    try:
        # Retrieve the current checkpoint.
        snapshot = await graph.aget_state(config)
        pending_interrupts = snapshot.interrupts

        if not pending_interrupts:
            raise HTTPException(
                status_code=409,
                detail="No pending approval exists for this conversation.",
            )

        if len(pending_interrupts) != 1:
            raise HTTPException(
                status_code=409,
                detail="Multiple pending approvals are not supported yet.",
            )

        pending = pending_interrupts[0]
        interrupt_value = pending.value

        is_mcp = (
            isinstance(interrupt_value, dict)
            and interrupt_value.get("type") == "mcp_elicitation"
        )

        # Select the correct resume payload.
        if is_mcp:
            if approval_request.elicitation_response is None:
                raise HTTPException(
                    status_code=422,
                    detail="Gmail requires a structured elicitation response.",
                )

            validate_mcp_elicitation_response(
                interrupt_value,
                approval_request.elicitation_response,
            )

            resume_value = approval_request.elicitation_response
            decision = "GMAIL ELICITATION RESPONSE"

        else:
            if approval_request.approved is None:
                raise HTTPException(
                    status_code=422,
                    detail="CRM approval requires a boolean decision.",
                )

            resume_value = approval_request.approved
            decision = (
                "APPROVED"
                if approval_request.approved
                else "REJECTED"
            )

        logger.info(
            "HITL DECISION | user_id=%s | thread_id=%s | type=%s",
            current_user.id,
            approval_request.thread_id,
            decision,
        )

        start_time = time.perf_counter()

        result = await graph.ainvoke(
            Command(resume=resume_value),
            config=config,
        )

        logger.info(
            "HITL RESUMED | user_id=%s | thread_id=%s | duration=%.2fs",
            current_user.id,
            approval_request.thread_id,
            time.perf_counter() - start_time,
        )

        # Check whether another interruption occurred.
        interrupts = result.get("__interrupt__", [])

        if interrupts:
            return AgentChatResponse(
                thread_id=approval_request.thread_id,
                status="approval_required",
                pending_approval=interrupts[0].value,
            )

        last_message = result["messages"][-1]

        if not isinstance(last_message, AIMessage):
            raise HTTPException(
                status_code=500,
                detail="Agent did not return a final response.",
            )

        return AgentChatResponse(
            thread_id=approval_request.thread_id,
            status="completed",
            response=last_message.content,
        )

    except HTTPException:
        raise

    except Exception:
        logger.exception("Approval execution failed")

        raise HTTPException(
            status_code=500,
            detail="Approval execution failed.",
        )
