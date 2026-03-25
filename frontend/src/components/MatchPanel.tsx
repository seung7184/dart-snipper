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
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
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
        <div className="border rounded p-4">
          <p className="text-xs font-medium text-gray-500 mb-2">
            Step 1: Reference Excel
          </p>
          <select
            className="w-full border rounded px-2 py-1.5 text-sm"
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
        <div className="border rounded p-4">
          <p className="text-xs font-medium text-gray-500 mb-2">
            Step 2: PDFs to search
          </p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {pdfFiles.map((f) => (
              <label key={f} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPdfs.has(f)}
                  onChange={() => togglePdf(f)}
                />
                <span className="truncate">{f}</span>
              </label>
            ))}
            {pdfFiles.length === 0 && (
              <p className="text-xs text-gray-400">No PDFs selected in sidebar</p>
            )}
          </div>
        </div>

        {/* Step 3: Config */}
        <div className="border rounded p-4 space-y-3">
          <p className="text-xs font-medium text-gray-500">Step 3: Configuration</p>
          <div>
            <label className="text-xs text-gray-500">Match Column</label>
            <select
              className="w-full border rounded px-2 py-1.5 text-sm mt-1"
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
            <label className="text-xs text-gray-500">Match Type</label>
            <select
              className="w-full border rounded px-2 py-1.5 text-sm mt-1"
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
              <label className="text-xs text-gray-500">Tolerance</label>
              <input
                type="number"
                step="0.01"
                className="w-full border rounded px-2 py-1.5 text-sm mt-1"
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
        className="px-5 py-2.5 bg-blue-500 text-white text-sm rounded font-medium disabled:opacity-40 self-start"
      >
        {loading ? "Running…" : "Run Matching"}
      </button>

      {response && (
        <div>
          {/* Summary */}
          <div className="flex items-center gap-4 mb-3">
            <p className="text-sm font-medium">
              {response.summary.matched} of {response.summary.total} rows matched (
              {(response.summary.match_rate * 100).toFixed(0)}%)
            </p>
            <div className="flex-1 h-2 bg-gray-100 rounded overflow-hidden">
              <div
                className="h-full bg-green-500"
                style={{ width: `${response.summary.match_rate * 100}%` }}
              />
            </div>
            <button
              onClick={() => void handleExport()}
              className="px-3 py-1.5 bg-green-600 text-white text-xs rounded"
            >
              Export Results
            </button>
          </div>

          {/* Filter */}
          <div className="flex gap-2 mb-3">
            {(["all", "matched", "unmatched"] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 text-xs rounded ${
                  filter === f
                    ? "bg-blue-500 text-white"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="overflow-x-auto border rounded">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr className="bg-gray-50">
                  {allColumns.map((c) => (
                    <th
                      key={c}
                      className="border-b border-gray-200 px-3 py-2 text-left font-medium"
                    >
                      {c}
                    </th>
                  ))}
                  <th className="border-b border-gray-200 px-3 py-2 text-left font-medium">
                    Status
                  </th>
                  <th className="border-b border-gray-200 px-3 py-2 text-left font-medium">
                    Matched Document
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayResults.map((r: MatchResult, i: number) => (
                  <tr
                    key={i}
                    className={
                      r.status === "MATCHED" ? "bg-green-50" : "bg-red-50"
                    }
                  >
                    {allColumns.map((c) => (
                      <td
                        key={c}
                        className={`border-b border-gray-100 px-3 py-1.5 ${
                          r.status === "MATCHED"
                            ? "text-green-800"
                            : "text-red-800"
                        }`}
                      >
                        {String(r.row_data[c] ?? "")}
                      </td>
                    ))}
                    <td
                      className={`border-b border-gray-100 px-3 py-1.5 font-medium ${
                        r.status === "MATCHED"
                          ? "text-green-700"
                          : "text-red-700"
                      }`}
                    >
                      {r.status === "MATCHED" ? "MATCHED" : "UNMATCHED"}
                    </td>
                    <td
                      className={`border-b border-gray-100 px-3 py-1.5 ${
                        r.status === "MATCHED"
                          ? "text-green-800"
                          : "text-red-800"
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
