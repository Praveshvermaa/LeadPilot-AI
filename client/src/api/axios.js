import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

/**
 * Extracts a human-readable error message from FastAPI/Axios error responses.
 */
export const getErrorMessage = (err, fallback = "Something went wrong.") => {
    const detail = err?.response?.data?.detail;

    if (typeof detail === "string") {
        return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
        return detail
            .map((item) => item?.msg || JSON.stringify(item))
            .join(", ");
    }

    return err?.response?.data?.message || fallback;
};

export default api;
