import { useState } from "react";
import { extractTables, exportTables } from "../api/client";
import type { ExtractedTable } from "../types";

interface TableSnipProps {
  selectedFiles: string[];
}

export default function TableSnip({ selectedFiles }: TableSnipProps) {
  const [tables, setTables] = useState<ExtractedTable[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState("");

  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));

  async function handleExtract() {
    if (!activeFile) return;
    setLoading(true);
    setError(null);
    try {
      const result = await extractTables(activeFile);
      setTables(result.tables);
      setSelectedIndices(new Set(result.tables.map((_, i) => i)));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!activeFile || selectedIndices.size === 0) return;
    try {
      const blob = await exportTables(activeFile, Array.from(selectedIndices));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "tables.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  function toggleIndex(i: number) {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-3 rounded border border-[var(--danger)]/30">
          {error}
          <button
            className="ml-2 underline text-xs"
            onClick={() => setError(null)}
          >
            dismiss
          </button>
        </div>
      )}

      {/* Controls bar */}
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 mb-4 flex items-center gap-2 flex-wrap">
        <select
          className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
          value={activeFile}
          onChange={(e) => {
            setActiveFile(e.target.value);
            setTables([]);
          }}
        >
          <option value="">Select a PDF…</option>
          {pdfFiles.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <button
          onClick={() => void handleExtract()}
          disabled={!activeFile || loading}
          className="bg-[var(--accent)] text-white text-xs px-4 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
        >
          {loading ? "Extracting…" : "Extract All Tables"}
        </button>
        {tables.length > 0 && (
          <button
            onClick={() => void handleExport()}
            disabled={selectedIndices.size === 0}
            className="bg-[var(--success)] text-white text-xs px-4 py-1.5 rounded-md hover:opacity-90 disabled:opacity-40 transition-opacity font-medium"
          >
            Export Selected to Excel
          </button>
        )}
      </div>

      {tables.length === 0 && !loading && activeFile && (
        <p className="text-[var(--text-muted)] text-sm">
          Click &quot;Extract All Tables&quot; to begin.
        </p>
      )}
      {tables.length === 0 && !loading && !activeFile && (
        <p className="text-[var(--text-muted)] text-sm">Select a PDF file to extract tables.</p>
      )}

      <div className="space-y-3">
        {tables.map((table, i) => (
          <div key={i} className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4">
            {/* Label row */}
            <div className="flex items-center gap-2 mb-3">
              <input
                type="checkbox"
                checked={selectedIndices.has(i)}
                onChange={() => toggleIndex(i)}
                className="accent-[var(--accent)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Table {table.table_index + 1}
              </span>
              <span className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] px-2 py-0.5 rounded ml-auto">
                Page {table.page_number}, Table {table.table_index + 1}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    {table.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="bg-[var(--bg-elevated)] text-[var(--text-muted)] px-3 py-2 text-left font-medium border-b border-[var(--border)] text-[10px] uppercase tracking-wide"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 5).map((row, ri) => (
                    <tr key={ri} className="hover:bg-[var(--bg-elevated)] transition-colors">
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="text-[var(--text-secondary)] px-3 py-1.5 border-b border-[var(--border-subtle)]"
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {table.rows.length > 5 && (
                    <tr>
                      <td
                        colSpan={table.headers.length}
                        className="text-[var(--text-muted)] italic text-[10px] px-3 py-1.5"
                      >
                        …{table.rows.length - 5} more rows
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
