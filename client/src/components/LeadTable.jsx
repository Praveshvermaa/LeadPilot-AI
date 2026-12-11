import { Eye, Pencil, Trash2 } from "lucide-react";
import { LEAD_STATUSES, statusStyles } from "../constants/leadConstants";

const LeadTable = ({
    leads,
    selectedLeadId,
    onSelect,
    onEdit,
    onStatusChange,
    onDelete,
}) => {
    if (leads.length === 0) {
        return (
            <div className="py-12 text-center">
                <p className="font-medium text-gray-700">No leads found</p>
                <p className="mt-1 text-sm text-gray-500">
                    Try changing your search or add a new lead.
                </p>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                        <th className="px-4 py-3.5 font-semibold">Name</th>
                        <th className="px-4 py-3.5 font-semibold">Email</th>
                        <th className="px-4 py-3.5 font-semibold">Company</th>
                        <th className="px-4 py-3.5 font-semibold">Phone</th>
                        <th className="px-4 py-3.5 font-semibold">Source</th>
                        <th className="px-4 py-3.5 font-semibold">Status</th>
                        <th className="px-4 py-3.5 text-right font-semibold">Actions</th>
                    </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                    {leads.map((lead) => {
                        const isSelected = selectedLeadId === lead.id;

                        return (
                            <tr
                                key={lead.id}
                                onClick={() => onSelect(lead)}
                                className={`cursor-pointer transition-colors ${
                                    isSelected
                                        ? "bg-blue-50/60"
                                        : "hover:bg-gray-50"
                                }`}
                            >
                                <td className="px-4 py-3.5 font-medium text-gray-900">
                                    {lead.name}
                                </td>

                                <td className="px-4 py-3.5 text-gray-600">
                                    {lead.email}
                                </td>

                                <td className="px-4 py-3.5 text-gray-600">
                                    {lead.company || (
                                        <span className="text-gray-400">—</span>
                                    )}
                                </td>

                                <td className="px-4 py-3.5 text-gray-600">
                                    {lead.phone || (
                                        <span className="text-gray-400">—</span>
                                    )}
                                </td>

                                <td className="px-4 py-3.5 text-gray-600">
                                    {lead.source || (
                                        <span className="text-gray-400">—</span>
                                    )}
                                </td>

                                <td
                                    className="px-4 py-3.5"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <select
                                        value={lead.status}
                                        onChange={(e) =>
                                            onStatusChange(lead.id, e.target.value)
                                        }
                                        className={`rounded-full border-0 px-3 py-1 text-xs font-semibold outline-none ${
                                            statusStyles[lead.status] ||
                                            "bg-gray-100 text-gray-700"
                                        }`}
                                        aria-label={`Change status for ${lead.name}`}
                                    >
                                        {LEAD_STATUSES.map((s) => (
                                            <option key={s.value} value={s.value}>
                                                {s.label}
                                            </option>
                                        ))}
                                    </select>
                                </td>

                                <td
                                    className="px-4 py-3.5 text-right"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div className="inline-flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => onSelect(lead)}
                                            title={`View ${lead.name}`}
                                            aria-label={`View ${lead.name}`}
                                            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                                        >
                                            <Eye size={16} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onEdit(lead)}
                                            title={`Edit ${lead.name}`}
                                            aria-label={`Edit ${lead.name}`}
                                            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-blue-50 hover:text-blue-600"
                                        >
                                            <Pencil size={16} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => onDelete(lead)}
                                            title={`Delete ${lead.name}`}
                                            aria-label={`Delete ${lead.name}`}
                                            className="rounded-lg p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-600"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

export default LeadTable;
