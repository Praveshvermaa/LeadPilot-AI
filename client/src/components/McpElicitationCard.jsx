import { useState } from "react";
import { Check, ExternalLink, MailCheck, X } from "lucide-react";

const buildInitialValues = (requests = []) => {
    const values = {};

    for (const req of requests) {
        const reqValues = {};
        const properties = req.requested_schema?.properties || {};

        for (const [field, schema] of Object.entries(properties)) {
            if (schema.default !== undefined) {
                reqValues[field] = schema.default;
            } else if (schema.type === "boolean") {
                reqValues[field] = false;
            } else if (schema.type === "array") {
                reqValues[field] = [];
            } else {
                reqValues[field] = "";
            }
        }

        values[req.key] = reqValues;
    }

    return values;
};

const formatFieldLabel = (key, schema) =>
    schema?.title || key.replaceAll("_", " ");

const McpElicitationCard = ({ interrupt, loading, onSubmit }) => {
    const requests = interrupt?.requests || [];
    const [formValues, setFormValues] = useState(() =>
        buildInitialValues(requests)
    );
    const [validationError, setValidationError] = useState("");

    const updateField = (reqKey, field, value) => {
        setValidationError("");
        setFormValues((prev) => ({
            ...prev,
            [reqKey]: {
                ...(prev[reqKey] || {}),
                [field]: value,
            },
        }));
    };

    const toggleArrayOption = (reqKey, field, option) => {
        setValidationError("");
        const current = formValues[reqKey]?.[field];
        const list = Array.isArray(current) ? current : [];
        const next = list.includes(option)
            ? list.filter((item) => item !== option)
            : [...list, option];
        updateField(reqKey, field, next);
    };

    const handleAction = (action) => {
        setValidationError("");
        const responses = {};

        if (action !== "accept") {
            for (const req of requests) {
                responses[req.key] = { action };
            }
            onSubmit({ responses }, action);
            return;
        }

        for (const req of requests) {
            if (req.mode === "url") {
                responses[req.key] = { action: "accept" };
                continue;
            }

            const schema = req.requested_schema || {};
            const properties = schema.properties || {};
            const required = schema.required || [];
            const raw = formValues[req.key] || {};
            const content = {};

            for (const [field, propSchema] of Object.entries(properties)) {
                const value = raw[field];
                const isRequired = required.includes(field);

                if (propSchema.type === "boolean") {
                    content[field] = Boolean(value);
                    continue;
                }

                if (propSchema.type === "array") {
                    const arr = Array.isArray(value)
                        ? value
                        : typeof value === "string" && value.trim()
                          ? value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean)
                          : [];

                    if (isRequired && arr.length === 0) {
                        setValidationError(
                            `Please provide ${formatFieldLabel(field, propSchema)}.`
                        );
                        return;
                    }

                    if (arr.length > 0 || isRequired) {
                        content[field] = arr;
                    }
                    continue;
                }

                if (
                    propSchema.type === "integer" ||
                    propSchema.type === "number"
                ) {
                    if (value === "" || value === null || value === undefined) {
                        if (isRequired) {
                            setValidationError(
                                `Please enter ${formatFieldLabel(field, propSchema)}.`
                            );
                            return;
                        }
                        continue;
                    }

                    const parsed =
                        propSchema.type === "integer"
                            ? parseInt(value, 10)
                            : Number(value);

                    if (Number.isNaN(parsed)) {
                        setValidationError(
                            `${formatFieldLabel(field, propSchema)} must be a valid number.`
                        );
                        return;
                    }

                    content[field] = parsed;
                    continue;
                }

                const text =
                    value === null || value === undefined ? "" : String(value);

                if (isRequired && !text.trim()) {
                    setValidationError(
                        `Please enter ${formatFieldLabel(field, propSchema)}.`
                    );
                    return;
                }

                if (text !== "" || isRequired) {
                    content[field] = text;
                }
            }

            responses[req.key] = {
                action: "accept",
                content,
            };
        }

        onSubmit({ responses }, "accept");
    };

    const toolLabel = interrupt?.tool_name
        ? interrupt.tool_name.replaceAll("_", " ")
        : "Gmail action";

    return (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5">
            <div className="flex items-center gap-2 text-blue-800">
                <MailCheck size={16} className="shrink-0" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                    Input Required · {toolLabel}
                </span>
            </div>

            <div className="mt-3 space-y-3">
                {requests.map((req) => {
                    const properties = req.requested_schema?.properties || {};
                    const required = req.requested_schema?.required || [];
                    const reqValues = formValues[req.key] || {};

                    return (
                        <div
                            key={req.key}
                            className="space-y-2.5 rounded-lg border border-blue-100 bg-white p-3"
                        >
                            {req.message && (
                                <p className="text-xs leading-relaxed text-gray-700">
                                    {req.message}
                                </p>
                            )}

                            {req.mode === "url" ? (
                                <a
                                    href={req.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                                >
                                    <ExternalLink size={13} />
                                    Open Authorization Link
                                </a>
                            ) : (
                                <div className="space-y-2.5">
                                    {Object.entries(properties).map(
                                        ([field, prop]) => {
                                            const isReq =
                                                required.includes(field);
                                            const label = formatFieldLabel(
                                                field,
                                                prop
                                            );
                                            const value = reqValues[field];

                                            if (prop.type === "boolean") {
                                                return (
                                                    <label
                                                        key={field}
                                                        className="flex cursor-pointer items-start gap-2 text-xs text-gray-700"
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={Boolean(
                                                                value
                                                            )}
                                                            onChange={(e) =>
                                                                updateField(
                                                                    req.key,
                                                                    field,
                                                                    e.target
                                                                        .checked
                                                                )
                                                            }
                                                            className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                                        />
                                                        <span>
                                                            <span className="font-medium capitalize">
                                                                {label}
                                                            </span>
                                                            {prop.description && (
                                                                <span className="block text-[11px] text-gray-500">
                                                                    {
                                                                        prop.description
                                                                    }
                                                                </span>
                                                            )}
                                                        </span>
                                                    </label>
                                                );
                                            }

                                            if (Array.isArray(prop.enum)) {
                                                return (
                                                    <div key={field}>
                                                        <label className="mb-1 block text-xs font-medium capitalize text-gray-700">
                                                            {label}
                                                            {isReq && (
                                                                <span className="text-red-500">
                                                                    {" "}
                                                                    *
                                                                </span>
                                                            )}
                                                        </label>
                                                        <select
                                                            value={value ?? ""}
                                                            onChange={(e) =>
                                                                updateField(
                                                                    req.key,
                                                                    field,
                                                                    e.target
                                                                        .value
                                                                )
                                                            }
                                                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                                                        >
                                                            <option value="">
                                                                Select...
                                                            </option>
                                                            {prop.enum.map(
                                                                (opt) => (
                                                                    <option
                                                                        key={String(
                                                                            opt
                                                                        )}
                                                                        value={
                                                                            opt
                                                                        }
                                                                    >
                                                                        {String(
                                                                            opt
                                                                        )}
                                                                    </option>
                                                                )
                                                            )}
                                                        </select>
                                                        {prop.description && (
                                                            <p className="mt-0.5 text-[11px] text-gray-400">
                                                                {
                                                                    prop.description
                                                                }
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            }

                                            if (
                                                prop.type === "array" &&
                                                Array.isArray(prop.items?.enum)
                                            ) {
                                                const selected = Array.isArray(
                                                    value
                                                )
                                                    ? value
                                                    : [];
                                                return (
                                                    <div key={field}>
                                                        <span className="mb-1 block text-xs font-medium capitalize text-gray-700">
                                                            {label}
                                                            {isReq && (
                                                                <span className="text-red-500">
                                                                    {" "}
                                                                    *
                                                                </span>
                                                            )}
                                                        </span>
                                                        <div className="flex flex-wrap gap-2">
                                                            {prop.items.enum.map(
                                                                (opt) => (
                                                                    <label
                                                                        key={
                                                                            opt
                                                                        }
                                                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-700"
                                                                    >
                                                                        <input
                                                                            type="checkbox"
                                                                            checked={selected.includes(
                                                                                opt
                                                                            )}
                                                                            onChange={() =>
                                                                                toggleArrayOption(
                                                                                    req.key,
                                                                                    field,
                                                                                    opt
                                                                                )
                                                                            }
                                                                            className="rounded border-gray-300 text-blue-600"
                                                                        />
                                                                        <span>
                                                                            {
                                                                                opt
                                                                            }
                                                                        </span>
                                                                    </label>
                                                                )
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            }

                                            const isMultiline =
                                                field === "body" ||
                                                field === "content" ||
                                                field === "message" ||
                                                field === "description";

                                            return (
                                                <div key={field}>
                                                    <label className="mb-1 block text-xs font-medium capitalize text-gray-700">
                                                        {label}
                                                        {isReq && (
                                                            <span className="text-red-500">
                                                                {" "}
                                                                *
                                                            </span>
                                                        )}
                                                    </label>
                                                    {isMultiline ? (
                                                        <textarea
                                                            rows={3}
                                                            value={value ?? ""}
                                                            onChange={(e) =>
                                                                updateField(
                                                                    req.key,
                                                                    field,
                                                                    e.target
                                                                        .value
                                                                )
                                                            }
                                                            placeholder={
                                                                prop.description ||
                                                                ""
                                                            }
                                                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                                                        />
                                                    ) : (
                                                        <input
                                                            type={
                                                                prop.type ===
                                                                    "integer" ||
                                                                prop.type ===
                                                                    "number"
                                                                    ? "number"
                                                                    : prop.format ===
                                                                        "email"
                                                                      ? "email"
                                                                      : "text"
                                                            }
                                                            step={
                                                                prop.type ===
                                                                "integer"
                                                                    ? "1"
                                                                    : prop.type ===
                                                                        "number"
                                                                      ? "any"
                                                                      : undefined
                                                            }
                                                            value={value ?? ""}
                                                            onChange={(e) =>
                                                                updateField(
                                                                    req.key,
                                                                    field,
                                                                    e.target
                                                                        .value
                                                                )
                                                            }
                                                            placeholder={
                                                                prop.description ||
                                                                ""
                                                            }
                                                            className="w-full rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                                                        />
                                                    )}
                                                </div>
                                            );
                                        }
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {validationError && (
                <p className="mt-2.5 text-xs font-medium text-red-600">
                    {validationError}
                </p>
            )}

            <div className="mt-3.5 flex flex-wrap justify-end gap-2">
                <button
                    type="button"
                    onClick={() => handleAction("cancel")}
                    disabled={loading}
                    className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-60"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={() => handleAction("decline")}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                >
                    <X size={13} />
                    Decline
                </button>
                <button
                    type="button"
                    onClick={() => handleAction("accept")}
                    disabled={loading}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                    <Check size={13} />
                    {loading ? "Resuming..." : "Continue"}
                </button>
            </div>
        </div>
    );
};

export default McpElicitationCard;
