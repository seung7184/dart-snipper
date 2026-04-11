import { useEffect, useState } from "react";
import { getExcelColumns, runMatch, exportMatch } from "../api/client";
import type { MatchResult, MatchResponse } from "../types";

interface MatchPanelProps {
  selectedFiles: string[];
}

type Filter = "all" | "matched" | "unmatched";

export default function MatchPanel({ selectedFiles }: MatchPanelProps) {
  const [excelFile, setExcelFile] = useState("");
  const [columns, setColumns] = useState<string[]>([]);
  const [matchColumn, setMatchColumn] = useState("");
  const [matchType, setMatchType] = useState<"exact" | "contains" | "numeric">("exact");
  const [tolerance, setTolerance] = useState(0.01);
  const [selectedPdfs, setSelectedPdfs] = useState<Set<string>>(new Set());
  const [response, setResponse] = useState<MatchResponse | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const excelFiles = selectedFiles.filter(
    (f) => f.endsWith(".xlsx") || f.endsWith(".xls"),
  );
  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));

  useEffect(() => {
    if (!excelFile) {
      setColumns([]);
      setMatchColumn("");
      return;
    }
    void (async () => {
      try {
        const data = await getExcelColumns(excelFile);
        setColumns(data.columns);
        setMatchColumn(data.columns[0] ?? "");
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [excelFile]);

  function togglePdf(f: string) {
    setSelectedPdfs((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });
  }

  async function handleRun() {
    if (!excelFile || selectedPdfs.size === 0 || !matchColumn) return;
    setLoading(true);
    setError(null);
    try {
      const data = await runMatch({
        excel_file: excelFile,
        pdf_files: Array.from(selectedPdfs),
        match_column: matchColumn,
        tolerance,
        match_type: matchType,
      });
      setResponse(data);
      setFilter("all");
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!response) return;
    try {
      const blob = await exportMatch(response.results, "match_results.xlsx");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "match_results.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  const displayResults = (response?.results ?? []).filter((r: MatchResult) => {
    if (filter === "matched") return r.status === "MATCHED";
    if (filter === "unmatched") return r.status === "UNMATCHED";
    return true;
  });

  const allColumns = response ? Object.keys(response.results[0]?.row_data ?? {}) : [];

  return (
    <div className="flex flex-col gap-5 max-w-4xl">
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

      <div className="grid grid-cols-3 gap-4">
        {/* Step 1: Excel */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4">
          <p className="text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold mb-2">
            Step 1: Reference Excel
          </p>
          <select
            className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-2 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
            value={excelFile}
            onChange={(e) => setExcelFile(e.target.value)}
          >
            <option value="">Select Excel…</option>
            {excelFiles.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        {/* Step 2: PDFs */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4">
          <p className="text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold mb-2">
            Step 2: PDFs to search
          </p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {pdfFiles.map((f) => (
              <label key={f} className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPdfs.has(f)}
                  onChange={() => togglePdf(f)}
                  className="accent-[var(--accent)]"
                />
                <span className="truncate">{f}</span>
              </label>
            ))}
            {pdfFiles.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]">No PDFs selected in sidebar</p>
            )}
          </div>
        </div>

        {/* Step 3: Config */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 space-y-3">
          <p className="text-[10px] uppercase tracking-widest text-[var(--accent)] font-semibold">Step 3: Configuration</p>
          <div>
            <label className="text-xs text-[var(--text-muted)]">Match Column</label>
            <select
              className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-2 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors mt-1"
              value={matchColumn}
              onChange={(e) => setMatchColumn(e.target.value)}
            >
              {columns.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-[var(--text-muted)]">Match Type</label>
            <select
              className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-2 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors mt-1"
              value={matchType}
              onChange={(e) =>
                setMatchType(e.target.value as "exact" | "contains" | "numeric")
              }
            >
              <option value="exact">Exact</option>
              <option value="contains">Contains</option>
              <option value="numeric">Numeric</option>
            </select>
          </div>
          {matchType === "numeric" && (
            <div>
              <label className="text-xs text-[var(--text-muted)]">Tolerance</label>
              <input
                type="number"
                step="0.01"
                className="w-full bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-2 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors mt-1"
                value={tolerance}
                onChange={(e) => setTolerance(parseFloat(e.target.value))}
              />
            </div>
          )}
        </div>
      </div>

      <button
        onClick={() => void handleRun()}
        disabled={!excelFile || selectedPdfs.size === 0 || !matchColumn || loading}
        className="bg-[var(--accent)] text-white text-sm rounded-lg px-6 py-2.5 font-medium hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors self-start"
      >
        {loading ? "Running…" : "Run Matching"}
      </button>

      {response && (
        <div>
          {/* Summary bar */}
          <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 mb-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {response.summary.matched} of {response.summary.total} rows matched (
                {(response.summary.match_rate * 100).toFixed(0)}%)
              </p>
              <button
                onClick={() => void handleExport()}
                className="bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-3 py-1.5 rounded-md hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all"
              >
                Export Results
              </button>
            </div>
            <div className="bg-[var(--bg-elevated)] h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full ${response.summary.match_rate >= 0.5 ? "bg-[var(--success)]" : "bg-[var(--danger)]"}`}
                style={{ width: `${response.summary.match_rate * 100}%` }}
              />
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex gap-2 mb-3">
            {(["all", "matched", "unmatched"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`text-xs px-3 py-1 rounded-full border transition-all ${
                  filter === f
                    ? "border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--text-muted)] bg-transparent"
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {/* Results table */}
          <div className="border border-[var(--border)] rounded-lg overflow-hidden">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr>
                  {allColumns.map((c) => (
                    <th
                      key={c}
                      className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest border-b border-[var(--border)] px-3 py-2 text-left font-semibold"
                    >
                      {c}
                    </th>
                  ))}
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest border-b border-[var(--border)] px-3 py-2 text-left font-semibold">
                    Status
                  </th>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest border-b border-[var(--border)] px-3 py-2 text-left font-semibold">
                    Matched Document
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayResults.map((r: MatchResult, i: number) => (
                  <tr key={i}>
                    {allColumns.map((c) => (
                      <td
                        key={c}
                        className={`border-b border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-secondary)] ${
                          r.status === "MATCHED"
                            ? "bg-[var(--success-subtle)]"
                            : "bg-[var(--danger-subtle)]"
                        }`}
                      >
                        {String(r.row_data[c] ?? "")}
                      </td>
                    ))}
                    <td
                      className={`border-b border-[var(--border-subtle)] px-3 py-1.5 font-semibold ${
                        r.status === "MATCHED"
                          ? "bg-[var(--success-subtle)] text-[var(--success)]"
                          : "bg-[var(--danger-subtle)] text-[var(--danger)]"
                      }`}
                    >
                      {r.status === "MATCHED" ? "MATCHED" : "UNMATCHED"}
                    </td>
                    <td
                      className={`border-b border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-secondary)] ${
                        r.status === "MATCHED"
                          ? "bg-[var(--success-subtle)]"
                          : "bg-[var(--danger-subtle)]"
                      }`}
                    >
                      {r.matched_file ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
