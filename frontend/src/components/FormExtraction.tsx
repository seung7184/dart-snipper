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

function confidenceColor(c: number) {
  if (c >= 0.8) return "bg-green-100 text-green-700";
  if (c >= 0.5) return "bg-yellow-100 text-yellow-700";
  return "bg-red-100 text-red-700";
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
          className="border rounded px-3 py-2 text-sm"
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
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          {loading ? "Extracting..." : "Extract Fields"}
        </button>
        {result && (
          <>
            <button
              onClick={() => void handleExtract()}
              className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded"
            >
              Run Again
            </button>
            <button
              onClick={() => void handleExport()}
              className="px-4 py-2 bg-green-600 text-white text-sm rounded"
            >
              Export to Excel
            </button>
          </>
        )}
      </div>

      {result && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <span className="font-medium text-sm">
              {result.document_type.replace(/_/g, " ")}
            </span>
            <span className={`text-xs px-2 py-0.5 rounded ${confidenceColor(result.confidence)}`}>
              {(result.confidence * 100).toFixed(0)}% confidence
            </span>
          </div>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-gray-50">
                <th className="border border-gray-200 px-3 py-2 text-left font-medium">Field</th>
                <th className="border border-gray-200 px-3 py-2 text-left font-medium">Value</th>
                <th className="border border-gray-200 px-3 py-2 text-left font-medium w-28">
                  Confidence
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(result.fields).map(([key, val]) => {
                const isArray = Array.isArray(val);
                const conf = isArray ? 1 : (val as FieldValue).confidence;
                return (
                  <tr key={key}>
                    <td className="border border-gray-200 px-3 py-2 text-gray-500 font-mono text-xs align-top">
                      {key}
                    </td>
                    <td className="border border-gray-200 px-3 py-2">
                      {isArray ? (
                        <details>
                          <summary className="cursor-pointer text-blue-500 text-xs">
                            {(val as FieldValue[]).length} items
                          </summary>
                          <pre className="text-xs mt-1 bg-gray-50 p-2 rounded overflow-x-auto">
                            {JSON.stringify(val, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <input
                          className="w-full outline-none text-sm"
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
                    <td className="border border-gray-200 px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${confidenceColor(conf)}`}>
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
