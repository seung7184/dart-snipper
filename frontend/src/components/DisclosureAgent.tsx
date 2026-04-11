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
      return "bg-[var(--success-subtle)] text-[var(--success)]";
    case "NOT_MET":
      return "bg-[var(--danger-subtle)] text-[var(--danger)]";
    case "PARTIAL":
      return "bg-[var(--warning-subtle)] text-[var(--warning)]";
    case "UNCLEAR":
      return "bg-[var(--bg-elevated)] text-[var(--text-muted)]";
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
      <h2 className="text-lg font-semibold text-[var(--text-primary)]">Disclosure Agent</h2>

      {/* Controls */}
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 space-y-3">
        {/* File selector */}
        <div className="flex gap-2 items-center">
          <label className="text-xs text-[var(--text-secondary)] shrink-0">PDF File:</label>
          <select
            className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
        <div className="flex gap-1 bg-[var(--bg-elevated)] p-1 rounded-lg w-fit">
          <button
            onClick={() => setMode("builtin")}
            className={`text-xs px-4 py-1.5 rounded-md transition-colors ${
              mode === "builtin"
                ? "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)] font-medium"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            Built-in Checklist
          </button>
          <button
            onClick={() => setMode("custom")}
            className={`text-xs px-4 py-1.5 rounded-md transition-colors ${
              mode === "custom"
                ? "bg-[var(--accent-subtle)] text-[var(--accent)] border border-[var(--accent)] font-medium"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            Custom Checklist
          </button>
        </div>

        {/* Checklist input */}
        {mode === "builtin" ? (
          <select
            className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
            className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-2 text-xs text-[var(--text-primary)] resize-none outline-none focus:border-[var(--accent)] transition-colors placeholder:text-[var(--text-muted)]"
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
          className="bg-[var(--accent)] text-white text-xs px-4 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
        >
          {loading ? "Running…" : "Run Disclosure Check"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-3 rounded border border-[var(--danger)]/30 flex justify-between">
          <span>{error}</span>
          <button className="underline text-xs ml-2" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
          <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
          <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="space-y-3">
          {/* Summary bar */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 mb-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {metCount}/{total} requirements met
              </span>
              <button
                onClick={handleExportCsv}
                className="bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-3 py-1.5 rounded-md hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all"
              >
                Export CSV
              </button>
            </div>
            <div className="h-2 bg-[var(--bg-elevated)] rounded-full overflow-hidden flex">
              {total > 0 && (
                <>
                  <div
                    className="bg-[var(--success)] h-full"
                    style={{ width: `${(result.summary.met / total) * 100}%` }}
                  />
                  <div
                    className="bg-[var(--warning)] h-full"
                    style={{ width: `${(result.summary.partial / total) * 100}%` }}
                  />
                  <div
                    className="bg-[var(--danger)] h-full"
                    style={{ width: `${(result.summary.not_met / total) * 100}%` }}
                  />
                  <div
                    className="bg-[var(--text-muted)] h-full"
                    style={{ width: `${(result.summary.unclear / total) * 100}%` }}
                  />
                </>
              )}
            </div>
            <div className="flex gap-4 text-xs mt-2">
              <span className="text-[var(--success)]">Met: {result.summary.met}</span>
              <span className="text-[var(--warning)]">Partial: {result.summary.partial}</span>
              <span className="text-[var(--danger)]">Not Met: {result.summary.not_met}</span>
              <span className="text-[var(--text-muted)]">Unclear: {result.summary.unclear}</span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-[var(--border)] rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-[var(--bg-elevated)]">
                  <th className="border-b border-[var(--border)] px-2 py-2 text-left text-[var(--text-muted)] text-[10px] uppercase tracking-widest w-8">#</th>
                  <th className="border-b border-[var(--border)] px-3 py-2 text-left text-[var(--text-muted)] text-[10px] uppercase tracking-widest">Requirement</th>
                  <th className="border-b border-[var(--border)] px-3 py-2 text-center text-[var(--text-muted)] text-[10px] uppercase tracking-widest w-24">Status</th>
                  <th className="border-b border-[var(--border)] px-3 py-2 text-left text-[var(--text-muted)] text-[10px] uppercase tracking-widest">Evidence</th>
                  <th className="border-b border-[var(--border)] px-3 py-2 text-left text-[var(--text-muted)] text-[10px] uppercase tracking-widest w-28">Location</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((item, i) => {
                  const expanded = expandedRows.has(i);
                  const evidence = item.evidence || "";
                  const truncated = evidence.length > 80 ? evidence.slice(0, 80) + "…" : evidence;
                  return (
                    <tr key={i} className="align-top hover:bg-[var(--bg-elevated)] transition-colors">
                      <td className="border-b border-[var(--border-subtle)] px-2 py-2 text-[var(--text-muted)]">{i + 1}</td>
                      <td className="border-b border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)]">{item.item}</td>
                      <td className="border-b border-[var(--border-subtle)] px-3 py-2 text-center">
                        <span className={`text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap ${statusBadge(item.status)}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="border-b border-[var(--border-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                        {expanded ? evidence : truncated}
                        {evidence.length > 80 && (
                          <button
                            onClick={() => toggleExpand(i)}
                            className="ml-1 text-[var(--accent)] text-[10px] underline cursor-pointer hover:no-underline"
                          >
                            {expanded ? "Show less" : "Show more"}
                          </button>
                        )}
                      </td>
                      <td className="border-b border-[var(--border-subtle)] px-3 py-2 text-[var(--text-muted)]">{item.page_hint}</td>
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
