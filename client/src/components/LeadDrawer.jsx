import { useEffect, useState } from "react";
import {
    CalendarClock,
    CheckCircle2,
    Mail,
    MessageSquare,
    Pencil,
    Phone,
    Plus,
    Trash2,
    Users,
    X,
} from "lucide-react";

import { getErrorMessage } from "../api/axios";
import {
    createLeadActivity,
    createLeadFollowup,
    deleteLeadFollowup,
    fetchLeadActivities,
    fetchLeadFollowups,
    updateLeadFollowup,
} from "../api/leads";
import { statusStyles } from "../constants/leadConstants";

const activityIcons = {
    call: Phone,
    email: Mail,
    meeting: Users,
    note: MessageSquare,
};

const followupStatusStyles = {
    pending: "bg-amber-50 text-amber-700",
    completed: "bg-emerald-50 text-emerald-700",
    cancelled: "bg-gray-100 text-gray-600",
};

const formatDateTime = (iso) => {
    if (!iso) return "";
    return new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const LeadDrawer = ({ lead, refreshTrigger, onClose, onEdit }) => {
    const [tab, setTab] = useState("activities");

    const [activities, setActivities] = useState([]);
    const [followups, setFollowups] = useState([]);
    const [followupFilter, setFollowupFilter] = useState("");
    const [loadingData, setLoadingData] = useState(false);
    const [error, setError] = useState("");

    // Activity form
    const [activityType, setActivityType] = useState("call");
    const [activityDesc, setActivityDesc] = useState("");
    const [submittingActivity, setSubmittingActivity] = useState(false);

    // Followup form
    const [followupTitle, setFollowupTitle] = useState("");
    const [followupDesc, setFollowupDesc] = useState("");
    const [followupAt, setFollowupAt] = useState("");
    const [submittingFollowup, setSubmittingFollowup] = useState(false);

    useEffect(() => {
        if (!lead) return;
        let active = true;

        const loadDetails = async () => {
            try {
                setLoadingData(true);
                setError("");
                const [acts, fups] = await Promise.all([
                    fetchLeadActivities(lead.id),
                    fetchLeadFollowups(lead.id, followupFilter || undefined),
                ]);

                if (active) {
                    setActivities(acts);
                    setFollowups(fups);
                }
            } catch (err) {
                if (active) {
                    setError(getErrorMessage(err, "Failed to load lead details."));
                }
            } finally {
                if (active) setLoadingData(false);
            }
        };

        loadDetails();
        return () => {
            active = false;
        };
    }, [lead, followupFilter, refreshTrigger]);

    if (!lead) return null;

    const handleAddActivity = async (e) => {
        e.preventDefault();
        if (!activityDesc.trim()) return;

        try {
            setSubmittingActivity(true);
            setError("");
            const created = await createLeadActivity(lead.id, {
                type: activityType,
                description: activityDesc.trim(),
            });
            setActivities((prev) => [created, ...prev]);
            setActivityDesc("");
        } catch (err) {
            setError(getErrorMessage(err, "Failed to log activity."));
        } finally {
            setSubmittingActivity(false);
        }
    };

    const handleAddFollowup = async (e) => {
        e.preventDefault();
        if (!followupTitle.trim() || !followupAt) return;

        try {
            setSubmittingFollowup(true);
            setError("");
            const created = await createLeadFollowup(lead.id, {
                title: followupTitle.trim(),
                description: followupDesc.trim() || null,
                scheduled_at: new Date(followupAt).toISOString(),
            });
            setFollowups((prev) =>
                [...prev, created].sort(
                    (a, b) =>
                        new Date(a.scheduled_at) - new Date(b.scheduled_at)
                )
            );
            setFollowupTitle("");
            setFollowupDesc("");
            setFollowupAt("");
        } catch (err) {
            setError(getErrorMessage(err, "Failed to schedule follow-up."));
        } finally {
            setSubmittingFollowup(false);
        }
    };

    const handleFollowupStatus = async (followupId, nextStatus) => {
        try {
            setError("");
            const updated = await updateLeadFollowup(lead.id, followupId, {
                status: nextStatus,
            });
            setFollowups((prev) =>
                prev.map((item) => (item.id === followupId ? updated : item))
            );
        } catch (err) {
            setError(getErrorMessage(err, "Failed to update follow-up."));
        }
    };

    const handleDeleteFollowup = async (followupId) => {
        try {
            setError("");
            await deleteLeadFollowup(lead.id, followupId);
            setFollowups((prev) =>
                prev.filter((item) => item.id !== followupId)
            );
        } catch (err) {
            setError(getErrorMessage(err, "Failed to delete follow-up."));
        }
    };

    return (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30">
            <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-xl">
                {/* Header */}
                <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4">
                    <div className="min-w-0 pr-4">
                        <div className="flex items-center gap-2.5">
                            <h2 className="truncate text-lg font-semibold text-gray-900">
                                {lead.name}
                            </h2>
                            <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                    statusStyles[lead.status] ||
                                    "bg-gray-100 text-gray-700"
                                }`}
                            >
                                {lead.status}
                            </span>
                        </div>
                        <p className="mt-0.5 truncate text-sm text-gray-500">
                            {lead.email}
                            {lead.company ? ` · ${lead.company}` : ""}
                        </p>
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            onClick={() => onEdit(lead)}
                            title="Edit lead"
                            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                        >
                            <Pencil size={17} />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            title="Close"
                            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Metadata summary */}
                <div className="grid grid-cols-2 gap-3 border-b border-gray-100 bg-gray-50/70 px-6 py-3 text-xs text-gray-600">
                    <div>
                        <span className="text-gray-400">Phone:</span>{" "}
                        <span className="font-medium text-gray-800">
                            {lead.phone || "—"}
                        </span>
                    </div>
                    <div>
                        <span className="text-gray-400">Source:</span>{" "}
                        <span className="font-medium text-gray-800">
                            {lead.source || "—"}
                        </span>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-gray-200 px-6">
                    <button
                        type="button"
                        onClick={() => setTab("activities")}
                        className={`border-b-2 py-3 pr-4 text-sm font-medium transition ${
                            tab === "activities"
                                ? "border-blue-600 text-blue-600"
                                : "border-transparent text-gray-500 hover:text-gray-800"
                        }`}
                    >
                        Activities ({activities.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab("followups")}
                        className={`border-b-2 px-4 py-3 text-sm font-medium transition ${
                            tab === "followups"
                                ? "border-blue-600 text-blue-600"
                                : "border-transparent text-gray-500 hover:text-gray-800"
                        }`}
                    >
                        Follow-ups ({followups.length})
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-6 py-5">
                    {error && (
                        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                            {error}
                        </div>
                    )}

                    {tab === "activities" ? (
                        <div className="space-y-5">
                            {/* Log activity form */}
                            <form
                                onSubmit={handleAddActivity}
                                className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5"
                            >
                                <div className="flex items-center gap-2">
                                    <select
                                        value={activityType}
                                        onChange={(e) =>
                                            setActivityType(e.target.value)
                                        }
                                        className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 outline-none focus:border-blue-500"
                                    >
                                        <option value="call">Call</option>
                                        <option value="email">Email</option>
                                        <option value="meeting">Meeting</option>
                                        <option value="note">Note</option>
                                    </select>
                                    <span className="text-xs text-gray-500">
                                        Log new activity
                                    </span>
                                </div>

                                <textarea
                                    rows={2}
                                    value={activityDesc}
                                    onChange={(e) =>
                                        setActivityDesc(e.target.value)
                                    }
                                    placeholder="Summary of call, email, meeting, or note..."
                                    required
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                                />

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={submittingActivity}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                                    >
                                        <Plus size={14} />
                                        {submittingActivity
                                            ? "Saving..."
                                            : "Log Activity"}
                                    </button>
                                </div>
                            </form>

                            {/* Activity list */}
                            {loadingData ? (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    Loading activities...
                                </p>
                            ) : activities.length === 0 ? (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    No activities recorded yet.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {activities.map((act) => {
                                        const Icon =
                                            activityIcons[act.type] ||
                                            MessageSquare;
                                        return (
                                            <div
                                                key={act.id}
                                                className="flex gap-3 rounded-xl border border-gray-200 bg-white p-3.5"
                                            >
                                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-semibold uppercase tracking-wide text-gray-700">
                                                            {act.type}
                                                        </span>
                                                        <span className="text-xs text-gray-400">
                                                            {formatDateTime(
                                                                act.created_at
                                                            )}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                                                        {act.description}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {/* Schedule follow-up form */}
                            <form
                                onSubmit={handleAddFollowup}
                                className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5"
                            >
                                <p className="text-xs font-medium text-gray-600">
                                    Schedule follow-up
                                </p>
                                <input
                                    type="text"
                                    value={followupTitle}
                                    onChange={(e) =>
                                        setFollowupTitle(e.target.value)
                                    }
                                    placeholder="Follow-up title (e.g., Send pricing deck)"
                                    maxLength={150}
                                    required
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                                />
                                <input
                                    type="datetime-local"
                                    value={followupAt}
                                    onChange={(e) =>
                                        setFollowupAt(e.target.value)
                                    }
                                    required
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                                />
                                <input
                                    type="text"
                                    value={followupDesc}
                                    onChange={(e) =>
                                        setFollowupDesc(e.target.value)
                                    }
                                    placeholder="Optional notes"
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                                />

                                <div className="flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={submittingFollowup}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                                    >
                                        <CalendarClock size={14} />
                                        {submittingFollowup
                                            ? "Scheduling..."
                                            : "Schedule"}
                                    </button>
                                </div>
                            </form>

                            {/* Filter */}
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-gray-500">
                                    Scheduled items
                                </span>
                                <select
                                    value={followupFilter}
                                    onChange={(e) =>
                                        setFollowupFilter(e.target.value)
                                    }
                                    className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 outline-none focus:border-blue-500"
                                >
                                    <option value="">All statuses</option>
                                    <option value="pending">Pending</option>
                                    <option value="completed">Completed</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </div>

                            {/* Followups list */}
                            {loadingData ? (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    Loading follow-ups...
                                </p>
                            ) : followups.length === 0 ? (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    No follow-ups scheduled.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {followups.map((item) => (
                                        <div
                                            key={item.id}
                                            className="rounded-xl border border-gray-200 bg-white p-3.5"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium text-gray-900">
                                                        {item.title}
                                                    </p>
                                                    <p className="mt-0.5 text-xs text-gray-500">
                                                        Due{" "}
                                                        {formatDateTime(
                                                            item.scheduled_at
                                                        )}
                                                    </p>
                                                </div>

                                                <span
                                                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                                        followupStatusStyles[
                                                            item.status
                                                        ] ||
                                                        "bg-gray-100 text-gray-700"
                                                    }`}
                                                >
                                                    {item.status}
                                                </span>
                                            </div>

                                            {item.description && (
                                                <p className="mt-2 text-sm text-gray-600">
                                                    {item.description}
                                                </p>
                                            )}

                                            <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2.5">
                                                <div className="flex items-center gap-2">
                                                    {item.status !==
                                                        "completed" && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleFollowupStatus(
                                                                    item.id,
                                                                    "completed"
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                                                        >
                                                            <CheckCircle2
                                                                size={13}
                                                            />
                                                            Mark done
                                                        </button>
                                                    )}
                                                    {item.status ===
                                                        "pending" && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleFollowupStatus(
                                                                    item.id,
                                                                    "cancelled"
                                                                )
                                                            }
                                                            className="rounded-md px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100"
                                                        >
                                                            Cancel
                                                        </button>
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDeleteFollowup(
                                                            item.id
                                                        )
                                                    }
                                                    title="Delete follow-up"
                                                    className="rounded-md p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LeadDrawer;
