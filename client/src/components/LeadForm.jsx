import { useState } from "react";
import { getErrorMessage } from "../api/axios";

const getInitialForm = (initialLead) =>
    initialLead
        ? {
              name: initialLead.name || "",
              email: initialLead.email || "",
              phone: initialLead.phone || "",
              company: initialLead.company || "",
              source: initialLead.source || "Website",
              status: initialLead.status || "new",
          }
        : {
              name: "",
              email: "",
              phone: "",
              company: "",
              source: "Website",
              status: "new",
          };

const LeadForm = ({ initialLead = null, onSubmit, onCancel, loading }) => {
    const isEditing = Boolean(initialLead);

    const [form, setForm] = useState(() => getInitialForm(initialLead));
    const [error, setError] = useState("");

    const handleChange = (e) => {
        setForm((prev) => ({
            ...prev,
            [e.target.name]: e.target.value,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!form.name.trim() || !form.email.trim()) {
            setError("Name and email are required.");
            return;
        }

        const payload = {
            name: form.name.trim(),
            email: form.email.trim(),
            phone: form.phone.trim() || null,
            company: form.company.trim() || null,
            source: form.source || null,
        };

        if (isEditing) {
            payload.status = form.status;
        }

        try {
            await onSubmit(payload);
            if (!isEditing) {
                setForm(getInitialForm(null));
            }
        } catch (err) {
            setError(
                getErrorMessage(
                    err,
                    isEditing ? "Unable to update lead." : "Unable to create lead."
                )
            );
        }
    };

    const inputClass =
        "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                    {error}
                </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Name <span className="text-red-500">*</span>
                    </label>
                    <input
                        name="name"
                        value={form.name}
                        onChange={handleChange}
                        placeholder="Lead name"
                        maxLength={100}
                        required
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Email <span className="text-red-500">*</span>
                    </label>
                    <input
                        type="email"
                        name="email"
                        value={form.email}
                        onChange={handleChange}
                        placeholder="name@example.com"
                        maxLength={255}
                        required
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Phone
                    </label>
                    <input
                        type="tel"
                        name="phone"
                        value={form.phone}
                        onChange={handleChange}
                        placeholder="+91 9876543210"
                        maxLength={20}
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Company
                    </label>
                    <input
                        name="company"
                        value={form.company}
                        onChange={handleChange}
                        placeholder="Company name"
                        maxLength={150}
                        className={inputClass}
                    />
                </div>

                <div className={isEditing ? "" : "sm:col-span-2"}>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        Lead Source
                    </label>
                    <select
                        name="source"
                        value={form.source}
                        onChange={handleChange}
                        className={inputClass}
                    >
                        <option value="Website">Website</option>
                        <option value="Referral">Referral</option>
                        <option value="LinkedIn">LinkedIn</option>
                        <option value="Cold Call">Cold Call</option>
                        <option value="Other">Other</option>
                    </select>
                </div>

                {isEditing && (
                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                            Status
                        </label>
                        <select
                            name="status"
                            value={form.status}
                            onChange={handleChange}
                            className={inputClass}
                        >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="lost">Lost</option>
                        </select>
                    </div>
                )}
            </div>

            <div className="flex justify-end gap-3 pt-1">
                <button
                    type="button"
                    onClick={onCancel}
                    disabled={loading}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                    Cancel
                </button>

                <button
                    type="submit"
                    disabled={loading}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                    {loading
                        ? isEditing
                            ? "Saving..."
                            : "Adding..."
                        : isEditing
                            ? "Save Changes"
                            : "Add Lead"}
                </button>
            </div>
        </form>
    );
};

export default LeadForm;
