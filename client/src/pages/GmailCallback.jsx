import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

import { getErrorMessage } from "../api/axios";
import { completeGmailCallback } from "../api/integrations";

const GmailCallback = () => {
    const [searchParams] = useSearchParams();
    const state = searchParams.get("state");
    const code = searchParams.get("code");
    const oauthError = searchParams.get("error");

    const [status, setStatus] = useState(state ? "loading" : "error");
    const [message, setMessage] = useState(
        state
            ? "Connecting your Gmail account..."
            : "Missing OAuth state. Please try connecting Gmail again."
    );
    const [email, setEmail] = useState("");
    const ranRef = useRef(false);

    useEffect(() => {
        if (!state || ranRef.current) return;
        ranRef.current = true;

        const finalize = async () => {
            try {
                const data = await completeGmailCallback({
                    code,
                    state,
                    error: oauthError,
                });
                setStatus("success");
                setEmail(data.email || "");
                setMessage(data.message || "Gmail connected successfully.");

                if (window.opener && !window.opener.closed) {
                    window.opener.postMessage(
                        {
                            type: "gmail-oauth-complete",
                            success: true,
                            email: data.email || "",
                        },
                        window.location.origin
                    );
                }
            } catch (err) {
                const errMsg = getErrorMessage(
                    err,
                    "Failed to connect Gmail."
                );
                setStatus("error");
                setMessage(errMsg);

                if (window.opener && !window.opener.closed) {
                    window.opener.postMessage(
                        {
                            type: "gmail-oauth-complete",
                            success: false,
                            error: errMsg,
                        },
                        window.location.origin
                    );
                }
            }
        };

        finalize();
    }, [code, oauthError, state]);

    const hasOpener = Boolean(window.opener && !window.opener.closed);

    return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
            <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gray-50">
                    {status === "loading" && (
                        <Loader2
                            size={24}
                            className="animate-spin text-blue-600"
                        />
                    )}
                    {status === "success" && (
                        <CheckCircle2 size={26} className="text-emerald-600" />
                    )}
                    {status === "error" && (
                        <XCircle size={26} className="text-red-600" />
                    )}
                </div>

                <h1 className="text-lg font-semibold text-gray-900">
                    {status === "loading"
                        ? "Connecting Gmail"
                        : status === "success"
                          ? "Gmail Connected"
                          : "Connection Failed"}
                </h1>

                <p className="mt-2 text-sm text-gray-600">{message}</p>

                {email && (
                    <p className="mt-1 text-sm font-medium text-blue-600">
                        {email}
                    </p>
                )}

                <div className="mt-6 flex justify-center gap-3">
                    {hasOpener ? (
                        <button
                            type="button"
                            onClick={() => window.close()}
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                            Close Window
                        </button>
                    ) : (
                        <Link
                            to="/"
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                            Back to Dashboard
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
};

export default GmailCallback;
