import api from "./axios";

export const sendAgentMessage = async ({ message, threadId }) => {
    const { data } = await api.post("/agent/chat", {
        message,
        thread_id: threadId,
    });
    return data;
};

export const submitAgentApproval = async ({
    threadId,
    approved,
    elicitationResponse,
}) => {
    const payload = {
        thread_id: threadId,
    };

    if (elicitationResponse !== undefined) {
        payload.elicitation_response = elicitationResponse;
    } else {
        payload.approved = approved;
    }

    const { data } = await api.post("/agent/approval", payload);
    return data;
};
