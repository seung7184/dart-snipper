import { useState } from "react";
import { extractFields, exportFields } from "../api/client";
import type { FormExtractionResult, FieldValue } from "../types";

const DOC_TYPES = [
  "auto",
  "invoice",
  "bank_statement",
  "contract",
  "receipt",
  "purchase_order",
  "payslip",
  "tax_form",
  "balance_sheet",
  "income_statement",
  "lease_agreement",
  "customs_declaration",
];

interface FormExtractionProps {
  selectedFiles: string[];
}

function confidenceBadge(c: number) {
  if (c >= 0.8) return "bg-[var(--success-subtle)] text-[var(--success)]";
  if (c >= 0.5) return "bg-[var(--warning-subtle)] text-[var(--warning)]";
  return "bg-[var(--danger-subtle)] text-[var(--danger)]";
}

export default function FormExtraction({ selectedFiles }: FormExtractionProps) {
  const [docType, setDocType] = useState("auto");
  const [result, setResult] = useState<FormExtractionResult | null>(null);
  const [editedFields, setEditedFields] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState("");

  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));

  async function handleExtract() {
    if (!activeFile) return;
    setLoading(true);
    setError(null);
    try {
      const data = await extractFields(activeFile, docType);
      setResult(data);
      const init: Record<string, string> = {};
      for (const [key, val] of Object.entries(data.fields)) {
        if (Array.isArray(val)) {
          init[key] = JSON.stringify(val);
        } else {
          init[key] = (val as FieldValue).value;
        }
      }
      setEditedFields(init);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function handleExport() {
    if (!result) return;
    try {
      const exportable: Record<string, FieldValue> = {};
      for (const [key, val] of Object.entries(result.fields)) {
        const edited = editedFields[key] ?? "";
        if (Array.isArray(val)) {
          exportable[key] = { value: edited, confidence: 1 };
        } else {
          exportable[key] = { value: edited, confidence: (val as FieldValue).confidence };
        }
      }
      const blob = await exportFields(exportable, `${activeFile}_fields.xlsx`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeFile}_fields.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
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
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 flex items-center gap-2 flex-wrap">
        <select
          className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
          value={activeFile}
          onChange={(e) => setActiveFile(e.target.value)}
        >
          <option value="">Select a PDF...</option>
          {pdfFiles.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
        <select
          className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
          value={docType}
          onChange={(e) => setDocType(e.target.value)}
        >
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === "auto" ? "Auto-detect" : t.replace(/_/g, " ")}
            </option>
          ))}
        </select>
        <button
          onClick={() => void handleExtract()}
          disabled={!activeFile || loading}
          className="bg-[var(--accent)] text-white text-xs px-4 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
        >
          {loading ? "Extracting..." : "Extract Fields"}
        </button>
        {result && (
          <>
            <button
              onClick={() => void handleExtract()}
              className="bg-[var(--bg-elevated)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-4 py-1.5 rounded-md hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all"
            >
              Run Again
            </button>
            <button
              onClick={() => void handleExport()}
              className="bg-[var(--success)] text-white text-xs px-4 py-1.5 rounded-md hover:opacity-90 transition-opacity font-medium"
            >
              Export to Excel
            </button>
          </>
        )}
      </div>

      {result && (
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden mt-4">
          {/* Doc type header */}
          <div className="flex items-center gap-3 p-4 border-b border-[var(--border)]">
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {result.document_type.replace(/_/g, " ")}
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${confidenceBadge(result.confidence)}`}>
              {(result.confidence * 100).toFixed(0)}% confidence
            </span>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead className="bg-[var(--bg-elevated)]">
              <tr>
                <th className="text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-4 py-2 text-left font-semibold border-b border-[var(--border)]">
                  Field
                </th>
                <th className="text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-4 py-2 text-left font-semibold border-b border-[var(--border)]">
                  Value
                </th>
                <th className="text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-4 py-2 text-left font-semibold border-b border-[var(--border)] w-24">
                  Confidence
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(result.fields).map(([key, val]) => {
                const isArray = Array.isArray(val);
                const conf = isArray ? 1 : (val as FieldValue).confidence;
                return (
                  <tr key={key} className="hover:bg-[var(--bg-elevated)] transition-colors">
                    <td className="font-mono text-[10px] text-[var(--text-muted)] px-4 py-2.5 align-top w-40">
                      {key}
                    </td>
                    <td className="px-4 py-2.5">
                      {isArray ? (
                        <details>
                          <summary className="cursor-pointer text-[var(--accent)] text-xs">
                            {(val as FieldValue[]).length} items
                          </summary>
                          <pre className="text-xs mt-1 bg-[var(--bg-elevated)] p-2 rounded overflow-x-auto text-[var(--text-secondary)]">
                            {JSON.stringify(val, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <input
                          className="bg-transparent text-xs text-[var(--text-primary)] w-full outline-none focus:text-[var(--accent)] transition-colors"
                          value={editedFields[key] ?? ""}
                          onChange={(e) =>
                            setEditedFields((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                        />
                      )}
                    </td>
                    <td className="px-4 py-2.5 w-24">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-medium ${confidenceBadge(conf)}`}>
                        {(conf * 100).toFixed(0)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
