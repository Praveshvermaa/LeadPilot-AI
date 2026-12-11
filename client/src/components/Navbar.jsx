import { useState } from "react";
import { LogOut, Mail, Sparkles, User } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useGmailConnect } from "../hooks/useGmailConnect";

const Navbar = ({ showCopilot, onToggleCopilot }) => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const {
        connecting: connectingGmail,
        connectedEmail,
        error: gmailError,
        fallbackUrl,
        startConnect: handleConnectGmail,
    } = useGmailConnect();

    const handleLogout = async () => {
        try {
            setLoading(true);
            setError("");
            await logout();
            navigate("/login", { replace: true });
        } catch {
            setError("Unable to logout. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <header className="border-b border-gray-200 bg-white">
            <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
                <span className="text-base font-semibold tracking-tight text-gray-900">
                    Lead<span className="text-blue-600">Manager</span>
                </span>

                <div className="flex items-center gap-2 sm:gap-3">
                    <button
                        type="button"
                        onClick={handleConnectGmail}
                        disabled={connectingGmail}
                        title={
                            connectedEmail
                                ? `Connected: ${connectedEmail} (click to reconnect)`
                                : "Connect Gmail for Copilot email search"
                        }
                        className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:opacity-60 ${
                            connectedEmail
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-gray-200 text-gray-700 hover:bg-gray-50"
                        }`}
                    >
                        <Mail size={14} />
                        <span className="hidden sm:inline">
                            {connectingGmail
                                ? "Connecting..."
                                : connectedEmail
                                  ? "Gmail Connected"
                                  : "Connect Gmail"}
                        </span>
                    </button>

                    {onToggleCopilot && (
                        <button
                            type="button"
                            onClick={onToggleCopilot}
                            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                                showCopilot
                                    ? "border-blue-200 bg-blue-50 text-blue-700"
                                    : "border-gray-200 text-gray-700 hover:bg-gray-50"
                            }`}
                        >
                            <Sparkles size={14} />
                            <span>Copilot</span>
                        </button>
                    )}

                    <div className="hidden items-center gap-1.5 sm:flex">
                        <User size={15} className="text-gray-400" />
                        <span className="text-sm font-medium text-gray-600">
                            {user?.name}
                        </span>
                    </div>

                    <div className="hidden h-4 w-px bg-gray-200 sm:block" />

                    <button
                        onClick={handleLogout}
                        disabled={loading}
                        className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-600 transition hover:bg-gray-50 disabled:opacity-60"
                    >
                        <LogOut size={14} />
                        <span className="hidden sm:inline">
                            {loading ? "Logging out..." : "Logout"}
                        </span>
                    </button>
                </div>
            </div>

            {(error || gmailError || fallbackUrl) && (
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-3 px-4 pb-2.5 text-xs sm:px-6 lg:px-8">
                    {(error || gmailError) && (
                        <span className="text-red-600">
                            {error || gmailError}
                        </span>
                    )}
                    {fallbackUrl && (
                        <span className="text-gray-600">
                            Popup blocked.{" "}
                            <a
                                href={fallbackUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-blue-600 hover:underline"
                            >
                                Open Google Authorization
                            </a>
                        </span>
                    )}
                </div>
            )}
        </header>
    );
};

export default Navbar;
