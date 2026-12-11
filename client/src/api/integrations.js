import api from "./axios";

export const connectGmail = async () => {
    const { data } = await api.get("/integrations/gmail/connect");
    return data;
};

export const completeGmailCallback = async ({ code, state, error }) => {
    const params = { state };
    if (code) params.code = code;
    if (error) params.error = error;

    const { data } = await api.get("/integrations/gmail/callback", { params });
    return data;
};
