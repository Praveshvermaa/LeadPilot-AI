
import logging
import time

from langchain_core.messages import SystemMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition

from app.agent.llm import llm_with_tools, tools
from app.agent.prompt import CRM_SYSTEM_PROMPT


logger = logging.getLogger(__name__)


class CRMState(MessagesState):
    pass


def build_graph(checkpointer: AsyncPostgresSaver):

    builder = StateGraph(CRMState)

    async def call_llm(
        state: CRMState,
        config: RunnableConfig,
    ):
        messages = [
            SystemMessage(content=CRM_SYSTEM_PROMPT),
            *state["messages"],
        ]

        logger.info("LLM request started")

        response = await llm_with_tools.ainvoke(
            messages,
            config=config,
        )

        logger.info(
            "LLM response received | tool_calls=%d",
            len(response.tool_calls),
        )

        for index, tool_call in enumerate(
            response.tool_calls, start=1
        ):
            logger.info(
                "LLM tool call #%d | name=%s",
                index,
                tool_call["name"],
            )

        return {"messages": [response]}

    tool_node = ToolNode(tools)

    async def execute_tools(
        state: CRMState, 
        config: RunnableConfig,
    ):
        start_time = time.perf_counter()

        last_message = state["messages"][-1]
        tool_calls = getattr(last_message, "tool_calls", [])

        logger.info(
            "TOOLS NODE STARTED | tool_calls=%d",
            len(tool_calls),
        )

        try:
            result = await tool_node.ainvoke(
                state,
                config=config,
            )

            logger.info(
                "TOOLS NODE COMPLETED | duration=%.2fs",
                time.perf_counter() - start_time,
            )

            return result

        except Exception:
            logger.exception("TOOLS NODE FAILED")
            raise

    def route_after_llm(state: CRMState):
        next_node = tools_condition(state)
        logger.info("GRAPH TRANSITION | llm -> %s", next_node)
        return next_node

    builder.add_node("llm", call_llm)
    builder.add_node("tools", execute_tools)

    builder.add_edge(START, "llm")

    builder.add_conditional_edges(
        "llm",
        route_after_llm,
    )

    builder.add_edge("tools", "llm")

    return builder.compile(checkpointer=checkpointer)
