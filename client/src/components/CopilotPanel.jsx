
import { useEffect, useRef, useState } from "react";
import {
    Bot,
    Check,
    Mail,
    RotateCcw,
    Send,
    ShieldAlert,
    Sparkles,
    X,
} from "lucide-react";

import { getErrorMessage } from "../api/axios";
import { sendAgentMessage, submitAgentApproval } from "../api/agent";
import { useGmailConnect } from "../hooks/useGmailConnect";
import McpElicitationCard from "./McpElicitationCard";

const STARTER_PROMPTS = [
    "Show my qualified leads",
    "Any overdue follow-ups?",
    "Search my recent emails",
    "Add a new lead",
];

const ACTION_LABELS = {
    create_lead: "Create Lead",
    update_lead: "Update Lead",
    log_lead_activity: "Log Activity",
    create_followup: "Schedule Follow-up",
    update_followup: "Update Follow-up",
    send_email: "Send Email",
};

const createThreadId = () => {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return `thread_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
};

const ApprovalDetails = ({ approval }) => {
    if (!approval) return null;

    const entries = Object.entries(approval).filter(
        ([key]) => key !== "action" && key !== "message"
    );

    const formatValue = (value) => {
        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return "—";
        }

        if (Array.isArray(value)) {
            return value.length ? value.join(", ") : "—";
        }

        if (typeof value === "object") {
            return (
                <div className="mt-1 space-y-1 rounded-md bg-white/80 p-2 text-xs">
                    {Object.entries(value).map(([key, val]) => (
                        <div
                            key={key}
                            className="flex justify-between gap-2"
                        >
                            <span className="capitalize text-gray-500">
                                {key.replaceAll("_", " ")}:
                            </span>

                            <span className="text-right font-medium text-gray-800">
                                {val === null || val === undefined
                                    ? "—"
                                    : String(val)}
                            </span>
                        </div>
                    ))}
                </div>
            );
        }

        return String(value);
    };

    return (
        <div className="mt-2.5 space-y-2 text-xs">
            {entries.map(([key, value]) => (
                <div key={key}>
                    <span className="font-medium capitalize text-amber-900/80">
                        {key.replaceAll("_", " ")}:
                    </span>{" "}

                    {typeof value === "object" && value !== null ? (
                        formatValue(value)
                    ) : (
                        <span className="break-words whitespace-pre-wrap text-gray-800">
                            {formatValue(value)}
                        </span>
                    )}
                </div>
            ))}
        </div>
    );
};

const CopilotPanel = ({ isOpen, onClose, onDataChanged }) => {
    const [threadId, setThreadId] = useState(createThreadId);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [pendingApproval, setPendingApproval] = useState(null);
    const [error, setError] = useState("");

    const {
        connecting: connectingGmail,
        fallbackUrl: gmailFallbackUrl,
        error: gmailConnectError,
        startConnect: handleConnectGmail,
    } = useGmailConnect();

    const scrollRef = useRef(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop =
                scrollRef.current.scrollHeight;
        }
    }, [messages, pendingApproval, loading]);

    if (!isOpen) return null;

    const handleResetChat = () => {
        setThreadId(createThreadId());
        setMessages([]);
        setPendingApproval(null);
        setError("");
    };

    const handleSend = async (textOverride) => {
        const text = (textOverride ?? input).trim();

        if (!text || loading || pendingApproval) return;

        setError("");
        setInput("");

        setMessages((prev) => [
            ...prev,
            { role: "user", content: text },
        ]);

        try {
            setLoading(true);

            const data = await sendAgentMessage({
                message: text,
                threadId,
            });

            if (
                data.status === "approval_required" &&
                data.pending_approval
            ) {
                setPendingApproval(data.pending_approval);
            } else if (data.response) {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "assistant",
                        content: data.response,
                    },
                ]);
            }
        } catch (err) {
            setError(
                getErrorMessage(err, "Copilot request failed.")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleCrmApproval = async (approved) => {
        if (!pendingApproval || loading) return;

        setError("");

        const action = pendingApproval.action;
        const isEmailAction = action === "send_email";

        const actionName = ACTION_LABELS[action] || "Action";

        try {
            setLoading(true);

            const data = await submitAgentApproval({
                threadId,
                approved,
            });

            setPendingApproval(null);

            const statusLine = isEmailAction
                ? approved
                    ? "Email sending approved."
                    : "Email sending rejected."
                : `${actionName} ${
                      approved ? "approved" : "rejected"
                  }.`;

            if (
                data.status === "approval_required" &&
                data.pending_approval
            ) {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "system",
                        content: statusLine,
                    },
                ]);

                setPendingApproval(data.pending_approval);
            } else {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "system",
                        content: statusLine,
                    },
                    ...(data.response
                        ? [
                              {
                                  role: "assistant",
                                  content: data.response,
                              },
                          ]
                        : []),
                ]);

                if (approved && onDataChanged) {
                    onDataChanged();
                }
            }
        } catch (err) {
            setError(
                getErrorMessage(err, "Approval failed.")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleMcpResume = async (
        elicitationResponse,
        actionLabel
    ) => {
        if (!pendingApproval || loading) return;

        setError("");

        const toolName =
            pendingApproval.tool_name?.replaceAll("_", " ") ||
            "Gmail action";

        const verb =
            actionLabel === "accept"
                ? "submitted"
                : actionLabel === "decline"
                  ? "declined"
                  : "cancelled";

        try {
            setLoading(true);

            const data = await submitAgentApproval({
                threadId,
                elicitationResponse,
            });

            setPendingApproval(null);

            const statusLine = `Input for ${toolName} ${verb}.`;

            if (
                data.status === "approval_required" &&
                data.pending_approval
            ) {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "system",
                        content: statusLine,
                    },
                ]);

                setPendingApproval(data.pending_approval);
            } else {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: "system",
                        content: statusLine,
                    },
                    ...(data.response
                        ? [
                              {
                                  role: "assistant",
                                  content: data.response,
                              },
                          ]
                        : []),
                ]);

                if (
                    actionLabel === "accept" &&
                    onDataChanged
                ) {
                    onDataChanged();
                }
            }
        } catch (err) {
            setError(
                getErrorMessage(
                    err,
                    "Failed to resume Gmail request."
                )
            );
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const isMcpInterrupt =
        pendingApproval?.type === "mcp_elicitation";

    const isEmailApproval =
        pendingApproval?.action === "send_email";

    const needsGmailConnect =
        error.toLowerCase().includes("gmail") ||
        (messages[messages.length - 1]?.role === "assistant" &&
            messages[messages.length - 1].content
                .toLowerCase()
                .includes("gmail account is not connected"));

    return (
        <aside className="flex h-full flex-col rounded-xl border border-gray-200 bg-white">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
                <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <Sparkles size={15} />
                    </div>

                    <div>
                        <h2 className="text-sm font-semibold text-gray-900">
                            CRM Copilot
                        </h2>

                        <p className="text-[11px] text-gray-400">
                            AI assistant with approval guardrails
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={handleResetChat}
                        disabled={loading}
                        title="New conversation"
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
                    >
                        <RotateCcw size={15} />
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        title="Close Copilot"
                        className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    >
                        <X size={16} />
                    </button>
                </div>
            </div>

            {/* Message area */}
            <div
                ref={scrollRef}
                className="flex-1 space-y-3 overflow-y-auto p-4"
            >
                {messages.length === 0 && !pendingApproval && (
                    <div className="py-6 text-center">
                        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
                            <Bot size={20} />
                        </div>

                        <p className="text-sm font-medium text-gray-800">
                            Ask anything about your leads or Gmail
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                            Search leads, check overdue follow-ups,
                            search Gmail threads, or create and update
                            records.
                        </p>

                        <div className="mt-4 flex flex-wrap justify-center gap-2">
                            {STARTER_PROMPTS.map((prompt) => (
                                <button
                                    key={prompt}
                                    type="button"
                                    onClick={() => handleSend(prompt)}
                                    className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                                >
                                    {prompt}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Chat messages */}
                {messages.map((msg, idx) => {
                    if (msg.role === "system") {
                        return (
                            <div
                                key={idx}
                                className="text-center text-[11px] font-medium text-gray-400"
                            >
                                {msg.content}
                            </div>
                        );
                    }

                    const isUser = msg.role === "user";

                    return (
                        <div
                            key={idx}
                            className={`flex ${
                                isUser
                                    ? "justify-end"
                                    : "justify-start"
                            }`}
                        >
                            <div
                                className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                                    isUser
                                        ? "bg-blue-600 text-white"
                                        : "border border-gray-200 bg-gray-50 text-gray-800"
                                }`}
                            >
                                {msg.content}
                            </div>
                        </div>
                    );
                })}

                {/* Approval / MCP interrupt */}
                {pendingApproval &&
                    (isMcpInterrupt ? (
                        <McpElicitationCard
                            key={JSON.stringify(pendingApproval)}
                            interrupt={pendingApproval}
                            loading={loading}
                            onSubmit={handleMcpResume}
                        />
                    ) : (
                        <div
                            className={`rounded-xl border p-3.5 ${
                                isEmailApproval
                                    ? "border-blue-200 bg-blue-50"
                                    : "border-amber-200 bg-amber-50"
                            }`}
                        >
                            <div
                                className={`flex items-center gap-2 ${
                                    isEmailApproval
                                        ? "text-blue-800"
                                        : "text-amber-800"
                                }`}
                            >
                                {isEmailApproval ? (
                                    <Mail
                                        size={16}
                                        className="shrink-0"
                                    />
                                ) : (
                                    <ShieldAlert
                                        size={16}
                                        className="shrink-0"
                                    />
                                )}

                                <span className="text-xs font-semibold uppercase tracking-wide">
                                    {isEmailApproval
                                        ? "Confirm Email"
                                        : "Approval Required: " +
                                          (ACTION_LABELS[
                                              pendingApproval.action
                                          ] ||
                                              pendingApproval.action)}
                                </span>
                            </div>

                            {pendingApproval.message && (
                                <p
                                    className={`mt-1.5 text-xs ${
                                        isEmailApproval
                                            ? "text-blue-900"
                                            : "text-amber-900"
                                    }`}
                                >
                                    {pendingApproval.message}
                                </p>
                            )}

                            {isEmailApproval && (
                                <p className="mt-2 text-xs font-medium text-blue-900">
                                    Review the email before allowing it
                                    to be sent.
                                </p>
                            )}

                            <ApprovalDetails
                                approval={pendingApproval}
                            />

                            <div className="mt-3.5 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleCrmApproval(false)
                                    }
                                    disabled={loading}
                                    className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                                >
                                    <X size={13} />
                                    Reject
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        handleCrmApproval(true)
                                    }
                                    disabled={loading}
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                                >
                                    <Check size={13} />

                                    {loading
                                        ? isEmailApproval
                                            ? "Sending..."
                                            : "Applying..."
                                        : isEmailApproval
                                          ? "Allow once"
                                          : "Approve"}
                                </button>
                            </div>
                        </div>
                    ))}

                {/* Loading */}
                {loading && !pendingApproval && (
                    <div className="flex justify-start">
                        <div className="rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs text-gray-500">
                            Thinking...
                        </div>
                    </div>
                )}

                {/* Errors and Gmail connection */}
                {(error || gmailConnectError) && (
                    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        <p>{error || gmailConnectError}</p>

                        {needsGmailConnect && (
                            <button
                                type="button"
                                onClick={handleConnectGmail}
                                disabled={connectingGmail}
                                className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-xs font-medium text-gray-800 shadow-xs ring-1 ring-gray-200 hover:bg-gray-50"
                            >
                                <Mail size={12} />

                                {connectingGmail
                                    ? "Opening Google..."
                                    : "Connect Gmail"}
                            </button>
                        )}

                        {gmailFallbackUrl && (
                            <p>
                                Popup blocked.{" "}
                                <a
                                    href={gmailFallbackUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-semibold underline"
                                >
                                    Open Google Authorization
                                </a>
                            </p>
                        )}
                    </div>
                )}
            </div>

            {/* Input */}
            <div className="border-t border-gray-200 p-3">
                <div className="flex items-end gap-2">
                    <textarea
                        rows={1}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        disabled={
                            loading || Boolean(pendingApproval)
                        }
                        placeholder={
                            pendingApproval
                                ? "Respond to the prompt above to continue..."
                                : "Message CRM Copilot..."
                        }
                        className="max-h-28 flex-1 resize-none rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-50"
                    />

                    <button
                        type="button"
                        onClick={() => handleSend()}
                        disabled={
                            loading ||
                            Boolean(pendingApproval) ||
                            !input.trim()
                        }
                        aria-label="Send message"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Send size={15} />
                    </button>
                </div>
            </div>
        </aside>
    );
};

export default CopilotPanel;
