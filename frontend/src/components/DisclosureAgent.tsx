import { useEffect, useState } from "react";
import { getDisclosureChecklists, runDisclosureCheck } from "../api/client";
import type { DisclosureItem, DisclosureResult } from "../types";

interface DisclosureAgentProps {
  selectedFiles: string[];
}

type ChecklistMode = "builtin" | "custom";

function statusBadge(status: DisclosureItem["status"]) {
  switch (status) {
    case "MET":
      return "bg-green-100 text-green-700";
    case "NOT_MET":
      return "bg-red-100 text-red-700";
    case "PARTIAL":
      return "bg-yellow-100 text-yellow-700";
    case "UNCLEAR":
      return "bg-gray-100 text-gray-600";
  }
}

export default function DisclosureAgent({ selectedFiles }: DisclosureAgentProps) {
  const pdfFiles = selectedFiles.filter((f) => f.toLowerCase().endsWith(".pdf"));

  const [filename, setFilename] = useState("");
  const [mode, setMode] = useState<ChecklistMode>("builtin");
  const [checklists, setChecklists] = useState<string[]>([]);
  const [selectedChecklist, setSelectedChecklist] = useState("");
  const [customText, setCustomText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DisclosureResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  useEffect(() => {
    void (async () => {
      try {
        const data = await getDisclosureChecklists();
        setChecklists(data.checklists);
        if (data.checklists.length > 0) setSelectedChecklist(data.checklists[0]);
      } catch {
        // silently ignore
      }
    })();
  }, []);

  function toggleExpand(i: number) {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  async function handleRun() {
    if (!filename) return;
    if (mode === "builtin" && !selectedChecklist) return;
    if (mode === "custom" && !customText.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setExpandedRows(new Set());

    try {
      const customItems =
        mode === "custom"
          ? customText
              .split("\n")
              .map((l) => l.trim())
              .filter((l) => l.length > 0)
          : null;
      const r = await runDisclosureCheck(
        filename,
        mode === "builtin" ? selectedChecklist : null,
        customItems,
      );
      setResult(r);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  function handleExportCsv() {
    if (!result) return;
    const header = ["Item", "Status", "Evidence", "Page Hint"];
    const rows = result.results.map((r) => [
      `"${r.item.replace(/"/g, '""')}"`,
      r.status,
      `"${r.evidence.replace(/"/g, '""')}"`,
      `"${r.page_hint.replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `disclosure_${filename.replace(".pdf", "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const total = result ? result.results.length : 0;
  const metCount = result?.summary.met ?? 0;

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-800">Disclosure Agent</h2>

      {/* Controls */}
      <div className="border rounded p-4 space-y-3">
        {/* File selector */}
        <div className="flex gap-2 items-center">
          <label className="text-sm text-gray-600 shrink-0">PDF File:</label>
          <select
            className="flex-1 border rounded px-3 py-1.5 text-sm"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
          >
            <option value="">Select PDF…</option>
            {pdfFiles.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        {/* Mode toggle */}
        <div className="flex gap-2">
          <button
            onClick={() => setMode("builtin")}
            className={`px-3 py-1.5 text-sm rounded border ${
              mode === "builtin"
                ? "bg-blue-500 text-white border-blue-500"
                : "text-gray-600 border-gray-300 hover:bg-gray-50"
            }`}
          >
            Built-in Checklist
          </button>
          <button
            onClick={() => setMode("custom")}
            className={`px-3 py-1.5 text-sm rounded border ${
              mode === "custom"
                ? "bg-blue-500 text-white border-blue-500"
                : "text-gray-600 border-gray-300 hover:bg-gray-50"
            }`}
          >
            Custom Checklist
          </button>
        </div>

        {/* Checklist input */}
        {mode === "builtin" ? (
          <select
            className="w-full border rounded px-3 py-1.5 text-sm"
            value={selectedChecklist}
            onChange={(e) => setSelectedChecklist(e.target.value)}
          >
            {checklists.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        ) : (
          <textarea
            className="w-full border rounded px-3 py-2 text-sm resize-none"
            rows={6}
            placeholder="Enter one requirement per line…"
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
          />
        )}

        <button
          onClick={() => void handleRun()}
          disabled={
            !filename ||
            loading ||
            (mode === "builtin" ? !selectedChecklist : !customText.trim())
          }
          className="px-4 py-2 text-sm bg-blue-500 text-white rounded disabled:opacity-40"
        >
          {loading ? "Running…" : "Run Disclosure Check"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200 flex justify-between">
          <span>{error}</span>
          <button className="underline text-xs ml-2" onClick={() => setError(null)}>
            dismiss
          </button>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <p className="text-sm text-gray-400 animate-pulse">Checking disclosure requirements…</p>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="space-y-3">
          {/* Summary bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-sm text-gray-700">
              <span className="font-medium">
                {metCount}/{total} requirements met
              </span>
              <button
                onClick={handleExportCsv}
                className="text-xs px-3 py-1 border rounded text-blue-600 border-blue-300 hover:bg-blue-50"
              >
                Export CSV
              </button>
            </div>
            <div className="h-3 rounded bg-gray-200 overflow-hidden flex">
              {total > 0 && (
                <>
                  <div
                    className="bg-green-500 h-full"
                    style={{ width: `${(result.summary.met / total) * 100}%` }}
                  />
                  <div
                    className="bg-yellow-400 h-full"
                    style={{ width: `${(result.summary.partial / total) * 100}%` }}
                  />
                  <div
                    className="bg-red-500 h-full"
                    style={{ width: `${(result.summary.not_met / total) * 100}%` }}
                  />
                  <div
                    className="bg-gray-300 h-full"
                    style={{ width: `${(result.summary.unclear / total) * 100}%` }}
                  />
                </>
              )}
            </div>
            <div className="flex gap-4 text-xs text-gray-500">
              <span className="text-green-600">Met: {result.summary.met}</span>
              <span className="text-yellow-600">Partial: {result.summary.partial}</span>
              <span className="text-red-600">Not Met: {result.summary.not_met}</span>
              <span className="text-gray-500">Unclear: {result.summary.unclear}</span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-600">
                  <th className="border px-2 py-2 text-left w-8">#</th>
                  <th className="border px-3 py-2 text-left">Requirement</th>
                  <th className="border px-3 py-2 text-center w-24">Status</th>
                  <th className="border px-3 py-2 text-left">Evidence</th>
                  <th className="border px-3 py-2 text-left w-28">Location</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((item, i) => {
                  const expanded = expandedRows.has(i);
                  const evidence = item.evidence || "";
                  const truncated = evidence.length > 80 ? evidence.slice(0, 80) + "…" : evidence;
                  return (
                    <tr key={i} className="hover:bg-gray-50 align-top">
                      <td className="border px-2 py-2 text-gray-400">{i + 1}</td>
                      <td className="border px-3 py-2 text-gray-800">{item.item}</td>
                      <td className="border px-3 py-2 text-center">
                        <span className={`px-1.5 py-0.5 rounded font-medium ${statusBadge(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="border px-3 py-2 text-gray-600">
                        {expanded ? evidence : truncated}
                        {evidence.length > 80 && (
                          <button
                            onClick={() => toggleExpand(i)}
                            className="ml-1 text-blue-500 hover:underline"
                          >
                            {expanded ? "Show less" : "Show more"}
                          </button>
                        )}
                      </td>
                      <td className="border px-3 py-2 text-gray-400">{item.page_hint}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
