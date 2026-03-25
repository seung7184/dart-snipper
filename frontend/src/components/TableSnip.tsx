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

      <div className="flex items-center gap-3 flex-wrap">
        <select
          className="border rounded px-3 py-2 text-sm"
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
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          {loading ? "Extracting…" : "Extract All Tables"}
        </button>
        {tables.length > 0 && (
          <button
            onClick={() => void handleExport()}
            disabled={selectedIndices.size === 0}
            className="px-4 py-2 bg-green-600 text-white text-sm rounded disabled:opacity-40"
          >
            Export Selected to Excel
          </button>
        )}
      </div>

      {tables.length === 0 && !loading && activeFile && (
        <p className="text-gray-400 text-sm">
          Click &quot;Extract All Tables&quot; to begin.
        </p>
      )}
      {tables.length === 0 && !loading && !activeFile && (
        <p className="text-gray-400 text-sm">Select a PDF file to extract tables.</p>
      )}

      <div className="space-y-4">
        {tables.map((table, i) => (
          <div key={i} className="border border-gray-200 rounded p-4">
            <label className="flex items-center gap-2 mb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedIndices.has(i)}
                onChange={() => toggleIndex(i)}
              />
              <span className="font-medium text-sm">
                Page {table.page_number}, Table {table.table_index + 1}
              </span>
            </label>
            <div className="overflow-x-auto">
              <table className="text-xs border-collapse w-full">
                <thead>
                  <tr>
                    {table.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="border border-gray-200 px-2 py-1 bg-gray-50 text-left font-medium"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.slice(0, 5).map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="border border-gray-200 px-2 py-1"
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
                        className="text-xs text-gray-400 px-2 py-1 italic"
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
