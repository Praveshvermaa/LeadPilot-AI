from langchain_openai import ChatOpenAI

from app.config.settings import settings
from app.tools.lead_tools import (
    search_leads,
    get_lead_details,
    get_lead_activities,
    search_followups,
    create_leads,
    log_lead_activities,
    update_leads,
    create_followups,
    update_followups,
)
from app.tools.gmail_tools import (
    search_gmail_threads,
    get_gmail_thread,
    create_gmail_draft,
    send_gmail_message,

    )


llm = ChatOpenAI(
    model=settings.LLM_MODEL,
    base_url=settings.LLM_BASE_URL,
    api_key=settings.POLLINATIONS_API_KEY,
)

tools = [
    search_leads,
    get_lead_details,
    get_lead_activities,
    search_followups,
    create_leads,
    log_lead_activities,
    update_leads,
    create_followups,
    update_followups,
    search_gmail_threads,
    get_gmail_thread,
    create_gmail_draft,
    send_gmail_message
]

llm_with_tools = llm.bind_tools(tools)