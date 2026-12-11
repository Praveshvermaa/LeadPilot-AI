import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search, Users } from "lucide-react";

import { getErrorMessage } from "../api/axios";
import {
    createLead,
    deleteLead,
    fetchLeads,
    updateLead,
} from "../api/leads";
import Navbar from "../components/Navbar";
import LeadForm from "../components/LeadForm";
import LeadTable from "../components/LeadTable";
import { LEAD_STATUSES } from "../constants/leadConstants";
import LeadDrawer from "../components/LeadDrawer";
import CopilotPanel from "../components/CopilotPanel";
import ConfirmDialog from "../components/ConfirmDialog";

const PAGE_LIMIT = 20;

const Dashboard = () => {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("");
    const [skip, setSkip] = useState(0);

    // Create / Edit form state
    const [showForm, setShowForm] = useState(false);
    const [editingLead, setEditingLead] = useState(null);
    const [savingForm, setSavingForm] = useState(false);

    // Lead details drawer
    const [activeLead, setActiveLead] = useState(null);

    // Delete confirmation dialog
    const [leadToDelete, setLeadToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    // Copilot side panel (open by default on desktop)
    const [showCopilot, setShowCopilot] = useState(true);

    const [refreshKey, setRefreshKey] = useState(0);

    // Fetch leads whenever filters, pagination, or refreshKey change
    useEffect(() => {
        let isActive = true;

        const loadLeads = async () => {
            try {
                setLoading(true);
                setError("");

                const data = await fetchLeads({
                    search,
                    status,
                    skip,
                    limit: PAGE_LIMIT,
                });

                if (isActive) {
                    setLeads(data);
                    setActiveLead((prev) =>
                        prev
                            ? data.find((item) => item.id === prev.id) || prev
                            : null
                    );
                }
            } catch (err) {
                if (isActive) {
                    setError(getErrorMessage(err, "Failed to fetch leads."));
                }
            } finally {
                if (isActive) setLoading(false);
            }
        };

        const delay = search.trim() ? 300 : 0;
        const timer = setTimeout(loadLeads, delay);

        return () => {
            isActive = false;
            clearTimeout(timer);
        };
    }, [search, status, skip, refreshKey]);

    const handleOpenCreate = () => {
        if (showForm && !editingLead) {
            setShowForm(false);
            return;
        }
        setEditingLead(null);
        setShowForm(true);
    };

    const handleOpenEdit = (lead) => {
        setEditingLead(lead);
        setShowForm(true);
    };

    const handleFormSubmit = async (formData) => {
        setSavingForm(true);

        try {
            if (editingLead) {
                const updated = await updateLead(editingLead.id, formData);
                setLeads((prev) =>
                    prev.map((item) =>
                        item.id === updated.id ? updated : item
                    )
                );
                if (activeLead?.id === updated.id) {
                    setActiveLead(updated);
                }
            } else {
                await createLead(formData);
                setSearch("");
                setStatus("");
                setSkip(0);
            }

            setShowForm(false);
            setEditingLead(null);
            setRefreshKey((prev) => prev + 1);
        } finally {
            setSavingForm(false);
        }
    };

    const handleStatusChange = async (leadId, newStatus) => {
        try {
            setError("");
            const updated = await updateLead(leadId, { status: newStatus });
            setLeads((prev) =>
                prev.map((item) => (item.id === updated.id ? updated : item))
            );
            if (activeLead?.id === updated.id) {
                setActiveLead(updated);
            }
        } catch (err) {
            setError(getErrorMessage(err, "Failed to update lead status."));
        }
    };

    const handleDeleteLead = async () => {
        if (!leadToDelete) return;

        setDeleting(true);
        try {
            await deleteLead(leadToDelete.id);
            if (activeLead?.id === leadToDelete.id) {
                setActiveLead(null);
            }
            setLeadToDelete(null);
            setRefreshKey((prev) => prev + 1);
        } catch (err) {
            setError(getErrorMessage(err, "Failed to delete lead."));
        } finally {
            setDeleting(false);
        }
    };

    const currentPage = Math.floor(skip / PAGE_LIMIT) + 1;
    const hasPrev = skip > 0;
    const hasNext = leads.length === PAGE_LIMIT;

    return (
        <div className="min-h-screen bg-gray-50">
            <Navbar
                showCopilot={showCopilot}
                onToggleCopilot={() => setShowCopilot((prev) => !prev)}
            />

            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
                    {/* Main leads column */}
                    <div className="min-w-0 flex-1">
                        {/* Header + stat row */}
                        <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                            <div className="flex items-center gap-3.5">
                                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
                                    <Users size={20} />
                                </div>
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
                                        Leads displayed
                                    </p>
                                    <p className="text-2xl font-bold leading-tight text-gray-900">
                                        {leads.length}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleOpenCreate}
                                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                            >
                                <Plus size={16} />
                                {showForm && !editingLead
                                    ? "Close Form"
                                    : "Add Lead"}
                            </button>
                        </div>

                        {/* Create / Edit lead form */}
                        {showForm && (
                            <div className="mb-5 rounded-xl border border-gray-200 bg-white p-5">
                                <h2 className="mb-4 text-base font-semibold text-gray-900">
                                    {editingLead
                                        ? `Edit ${editingLead.name}`
                                        : "Add a new lead"}
                                </h2>

                                <LeadForm
                                    key={editingLead?.id ?? "new"}
                                    initialLead={editingLead}
                                    onSubmit={handleFormSubmit}
                                    onCancel={() => {
                                        setShowForm(false);
                                        setEditingLead(null);
                                    }}
                                    loading={savingForm}
                                />
                            </div>
                        )}

                        {/* Search and filter */}
                        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
                            <div className="relative flex-1">
                                <Search
                                    size={17}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                                />

                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => {
                                        setSearch(e.target.value);
                                        setSkip(0);
                                    }}
                                    placeholder="Search by name, email, or company..."
                                    className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-4 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />
                            </div>

                            <select
                                value={status}
                                onChange={(e) => {
                                    setStatus(e.target.value);
                                    setSkip(0);
                                }}
                                className="rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-blue-500"
                            >
                                <option value="">All statuses</option>
                                {LEAD_STATUSES.map((s) => (
                                    <option key={s.value} value={s.value}>
                                        {s.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Error message */}
                        {error && (
                            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                {error}
                            </div>
                        )}

                        {/* Leads table */}
                        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                            {loading ? (
                                <div className="p-10 text-center text-sm text-gray-500">
                                    Loading leads...
                                </div>
                            ) : (
                                <LeadTable
                                    leads={leads}
                                    selectedLeadId={activeLead?.id}
                                    onSelect={setActiveLead}
                                    onEdit={handleOpenEdit}
                                    onStatusChange={handleStatusChange}
                                    onDelete={setLeadToDelete}
                                />
                            )}
                        </div>

                        {/* Pagination */}
                        {(hasPrev || hasNext) && (
                            <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
                                <span>Page {currentPage}</span>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={!hasPrev || loading}
                                        onClick={() =>
                                            setSkip((prev) =>
                                                Math.max(0, prev - PAGE_LIMIT)
                                            )
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                    >
                                        <ChevronLeft size={14} />
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!hasNext || loading}
                                        onClick={() =>
                                            setSkip((prev) => prev + PAGE_LIMIT)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                    >
                                        Next
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Copilot panel: drawer on <lg, sticky side panel on lg+ */}
                    {showCopilot && (
                        <div className="fixed inset-0 z-30 flex justify-end bg-black/30 p-3 lg:static lg:inset-auto lg:z-auto lg:sticky lg:top-6 lg:block lg:h-[calc(100vh-7.5rem)] lg:w-[380px] lg:shrink-0 lg:bg-transparent lg:p-0">
                            <div className="h-full w-full max-w-md lg:max-w-none">
                                <CopilotPanel
                                    isOpen={showCopilot}
                                    onClose={() => setShowCopilot(false)}
                                    onDataChanged={() =>
                                        setRefreshKey((prev) => prev + 1)
                                    }
                                />
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* Lead activities & follow-ups drawer */}
            <LeadDrawer
                lead={activeLead}
                refreshTrigger={refreshKey}
                onClose={() => setActiveLead(null)}
                onEdit={handleOpenEdit}
            />

            {/* Delete confirmation */}
            <ConfirmDialog
                isOpen={Boolean(leadToDelete)}
                leadName={leadToDelete?.name}
                onConfirm={handleDeleteLead}
                onCancel={() => setLeadToDelete(null)}
                loading={deleting}
            />
        </div>
    );
};

export default Dashboard;
