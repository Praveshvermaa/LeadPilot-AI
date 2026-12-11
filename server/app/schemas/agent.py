
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


class AgentChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=5000)
    thread_id: str = Field(min_length=1, max_length=100)


class AgentChatResponse(BaseModel):
    thread_id: str
    status: Literal["completed", "approval_required"]
    response: str | None = None
    pending_approval: dict[str, Any] | None = None


class AgentApprovalRequest(BaseModel):
    thread_id: str = Field(min_length=1, max_length=100)

    approved: bool | None = None
    elicitation_response: dict[str, Any] | None = None

    @model_validator(mode="after")
    def validate_approval(self):
        if (self.approved is None) == (self.elicitation_response is None):
            raise ValueError(
                "Provide exactly one of approved or elicitation_response."
            )
        return self
