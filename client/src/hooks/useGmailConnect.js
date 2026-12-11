import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../api/axios";
import { connectGmail } from "../api/integrations";

export const useGmailConnect = () => {
    const [connecting, setConnecting] = useState(false);
    const [connectedEmail, setConnectedEmail] = useState("");
    const [error, setError] = useState("");
    const [fallbackUrl, setFallbackUrl] = useState("");
    const pollTimerRef = useRef(null);

    const stopPolling = useCallback(() => {
        if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
        }
    }, []);

    useEffect(() => {
        const handleMessage = (event) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type !== "gmail-oauth-complete") return;

            stopPolling();
            setConnecting(false);
            setFallbackUrl("");

            if (event.data.success) {
                setConnectedEmail(event.data.email || "Connected");
                setError("");
            } else {
                setError(event.data.error || "Failed to connect Gmail.");
            }
        };

        window.addEventListener("message", handleMessage);
        return () => {
            window.removeEventListener("message", handleMessage);
            stopPolling();
        };
    }, [stopPolling]);

    const startConnect = useCallback(async () => {
        try {
            setConnecting(true);
            setError("");
            setFallbackUrl("");

            const data = await connectGmail();
            const authUrl = data.authorization_url;

            const width = 520;
            const height = 660;
            const left = window.screenX + (window.outerWidth - width) / 2;
            const top = window.screenY + (window.outerHeight - height) / 2;

            const popup = window.open(
                authUrl,
                "gmail-oauth",
                `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
            );

            if (!popup) {
                setFallbackUrl(authUrl);
                setConnecting(false);
                return;
            }

            stopPolling();
            pollTimerRef.current = setInterval(() => {
                if (popup.closed) {
                    stopPolling();
                    setConnecting(false);
                }
            }, 400);
        } catch (err) {
            setConnecting(false);
            setError(getErrorMessage(err, "Unable to start Gmail connection."));
        }
    }, [stopPolling]);

    return {
        connecting,
        connectedEmail,
        error,
        fallbackUrl,
        startConnect,
        clearError: () => setError(""),
    };
};
