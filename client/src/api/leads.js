import api from "./axios";

// Leads CRUD
export const fetchLeads = async ({ search, status, skip = 0, limit = 20 } = {}) => {
    const params = { skip, limit };
    if (search?.trim()) params.search = search.trim();
    if (status) params.status_filter = status;

    const { data } = await api.get("/leads/", { params });
    return data;
};

export const fetchLeadById = async (leadId) => {
    const { data } = await api.get(`/leads/${leadId}`);
    return data;
};

export const createLead = async (payload) => {
    const { data } = await api.post("/leads/", payload);
    return data;
};

export const updateLead = async (leadId, payload) => {
    const { data } = await api.patch(`/leads/${leadId}`, payload);
    return data;
};

export const deleteLead = async (leadId) => {
    await api.delete(`/leads/${leadId}`);
};

// Activities
export const fetchLeadActivities = async (leadId) => {
    const { data } = await api.get(`/leads/${leadId}/activities`);
    return data;
};

export const createLeadActivity = async (leadId, payload) => {
    const { data } = await api.post(`/leads/${leadId}/activities`, payload);
    return data;
};

// Follow-ups
export const fetchLeadFollowups = async (leadId, statusFilter) => {
    const params = {};
    if (statusFilter) params.status_filter = statusFilter;
    const { data } = await api.get(`/leads/${leadId}/followups`, { params });
    return data;
};

export const createLeadFollowup = async (leadId, payload) => {
    const { data } = await api.post(`/leads/${leadId}/followups`, payload);
    return data;
};

export const updateLeadFollowup = async (leadId, followupId, payload) => {
    const { data } = await api.patch(`/leads/${leadId}/followups/${followupId}`, payload);
    return data;
};

export const deleteLeadFollowup = async (leadId, followupId) => {
    await api.delete(`/leads/${leadId}/followups/${followupId}`);
};
