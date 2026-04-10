import { useState } from "react";
import { runSumCheck, runCrossReference, runPriorYearCompare } from "../api/client";
import type {
  FinancialCheck,
  FinancialCheckResult,
  PriorYearResult,
} from "../types";

interface FinancialVerifyProps {
  selectedFiles: string[];
}

function statusBadge(status: FinancialCheck["status"]) {
  switch (status) {
    case "PASS":
      return "bg-green-100 text-green-700";
    case "FAIL":
      return "bg-red-100 text-red-700";
    case "UNCERTAIN":
      return "bg-yellow-100 text-yellow-700";
    case "CONSISTENT":
      return "bg-green-100 text-green-700";
    case "INCONSISTENT":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-600";
  }
}

function overallStatusColor(s: string) {
  const u = s.toUpperCase();
  if (u === "PASS" || u === "CONSISTENT") return "text-green-600";
  if (u === "FAIL" || u === "INCONSISTENT") return "text-red-600";
  return "text-yellow-600";
}

export default function FinancialVerify({ selectedFiles }: FinancialVerifyProps) {
  const pdfFiles = selectedFiles.filter((f) => f.toLowerCase().endsWith(".pdf"));

  // Sum check state
  const [sumFile, setSumFile] = useState("");
  const [sumLoading, setSumLoading] = useState(false);
  const [sumResult, setSumResult] = useState<FinancialCheckResult | null>(null);
  const [sumError, setSumError] = useState<string | null>(null);

  // Cross-reference state
  const [crossResult, setCrossResult] = useState<FinancialCheckResult | null>(null);
  const [crossLoading, setCrossLoading] = useState(false);
  const [crossError, setCrossError] = useState<string | null>(null);

  // Prior year state
  const [currentFile, setCurrentFile] = useState("");
  const [priorFile, setPriorFile] = useState("");
  const [priorLoading, setPriorLoading] = useState(false);
  const [priorResult, setPriorResult] = useState<PriorYearResult | null>(null);
  const [priorError, setPriorError] = useState<string | null>(null);

  async function handleSumCheck() {
    if (!sumFile) return;
    setSumLoading(true);
    setSumError(null);
    setSumResult(null);
    try {
      const r = await runSumCheck(sumFile);
      setSumResult(r);
    } catch (e) {
      setSumError(String(e));
    } finally {
      setSumLoading(false);
    }
  }

  async function handleCrossRef() {
    if (!sumFile) return;
    setCrossLoading(true);
    setCrossError(null);
    setCrossResult(null);
    try {
      const r = await runCrossReference(sumFile);
      setCrossResult(r);
    } catch (e) {
      setCrossError(String(e));
    } finally {
      setCrossLoading(false);
    }
  }

  async function handlePriorYear() {
    if (!currentFile || !priorFile) return;
    setPriorLoading(true);
    setPriorError(null);
    setPriorResult(null);
    try {
      const r = await runPriorYearCompare(currentFile, priorFile);
      setPriorResult(r);
    } catch (e) {
      setPriorError(String(e));
    } finally {
      setPriorLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-gray-800">Financial Statement Verification</h2>

      {/* Top row: Sum Checks + Cross References (shared file selector) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Sum Checks */}
        <div className="border rounded p-4 space-y-3">
          <h3 className="font-medium text-gray-700">Sum Checks</h3>
          <div className="flex gap-2">
            <select
              className="flex-1 border rounded px-3 py-1.5 text-sm"
              value={sumFile}
              onChange={(e) => setSumFile(e.target.value)}
            >
              <option value="">Select PDF…</option>
              {pdfFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <button
              onClick={() => void handleSumCheck()}
              disabled={!sumFile || sumLoading}
              className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded disabled:opacity-40"
            >
              {sumLoading ? "Running…" : "Run Sum Check"}
            </button>
          </div>
          {sumLoading && (
            <p className="text-sm text-gray-400 animate-pulse">Analyzing sums…</p>
          )}
          {sumError && (
            <div className="bg-red-50 text-red-700 text-sm p-2 rounded border border-red-200 flex justify-between">
              <span>{sumError}</span>
              <button className="underline text-xs ml-2" onClick={() => setSumError(null)}>
                dismiss
              </button>
            </div>
          )}
          {sumResult && !sumLoading && (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Overall:{" "}
                <span className={`font-bold ${overallStatusColor(sumResult.overall_status)}`}>
                  {sumResult.overall_status}
                </span>
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {sumResult.checks.map((check, i) => (
                  <div key={i} className="border rounded p-2 text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-gray-700">{check.description}</span>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium shrink-0 ${statusBadge(check.status)}`}>
                        {check.status}
                      </span>
                    </div>
                    {check.items && check.items.length > 0 && (
                      <ul className="text-gray-500 list-disc list-inside space-y-0.5">
                        {check.items.map((it, j) => (
                          <li key={j}>{it}</li>
                        ))}
                      </ul>
                    )}
                    {(check.expected_total || check.calculated_total) && (
                      <p className="text-gray-500">
                        Expected: <span className="font-medium">{check.expected_total}</span>{" "}
                        | Calculated: <span className="font-medium">{check.calculated_total}</span>
                      </p>
                    )}
                    {check.page_hint && (
                      <p className="text-gray-400">{check.page_hint}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cross References */}
        <div className="border rounded p-4 space-y-3">
          <h3 className="font-medium text-gray-700">Cross References</h3>
          <div className="flex gap-2">
            <select
              className="flex-1 border rounded px-3 py-1.5 text-sm"
              value={sumFile}
              onChange={(e) => setSumFile(e.target.value)}
            >
              <option value="">Select PDF…</option>
              {pdfFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <button
              onClick={() => void handleCrossRef()}
              disabled={!sumFile || crossLoading}
              className="px-3 py-1.5 text-sm bg-blue-500 text-white rounded disabled:opacity-40"
            >
              {crossLoading ? "Running…" : "Run Cross-Reference"}
            </button>
          </div>
          {crossLoading && (
            <p className="text-sm text-gray-400 animate-pulse">Checking cross-references…</p>
          )}
          {crossError && (
            <div className="bg-red-50 text-red-700 text-sm p-2 rounded border border-red-200 flex justify-between">
              <span>{crossError}</span>
              <button className="underline text-xs ml-2" onClick={() => setCrossError(null)}>
                dismiss
              </button>
            </div>
          )}
          {crossResult && !crossLoading && (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Overall:{" "}
                <span className={`font-bold ${overallStatusColor(crossResult.overall_status)}`}>
                  {crossResult.overall_status}
                </span>
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {crossResult.checks.map((check, i) => (
                  <div key={i} className="border rounded p-2 text-xs space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium text-gray-700">{check.description}</span>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium shrink-0 ${statusBadge(check.status)}`}>
                        {check.status}
                      </span>
                    </div>
                    {check.value_a && (
                      <p className="text-gray-500">A: {check.value_a}</p>
                    )}
                    {check.value_b && (
                      <p className="text-gray-500">B: {check.value_b}</p>
                    )}
                    {check.note && (
                      <p className="text-gray-400 italic">{check.note}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prior Year Compare */}
      <div className="border rounded p-4 space-y-3">
        <h3 className="font-medium text-gray-700">Prior Year Comparison</h3>
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">Current Year PDF</label>
            <select
              className="border rounded px-3 py-1.5 text-sm"
              value={currentFile}
              onChange={(e) => setCurrentFile(e.target.value)}
            >
              <option value="">Select PDF…</option>
              {pdfFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">Prior Year PDF</label>
            <select
              className="border rounded px-3 py-1.5 text-sm"
              value={priorFile}
              onChange={(e) => setPriorFile(e.target.value)}
            >
              <option value="">Select PDF…</option>
              {pdfFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => void handlePriorYear()}
            disabled={!currentFile || !priorFile || priorLoading}
            className="px-4 py-1.5 text-sm bg-blue-500 text-white rounded disabled:opacity-40 self-end"
          >
            {priorLoading ? "Comparing…" : "Compare"}
          </button>
        </div>
        {priorLoading && (
          <p className="text-sm text-gray-400 animate-pulse">Comparing documents…</p>
        )}
        {priorError && (
          <div className="bg-red-50 text-red-700 text-sm p-2 rounded border border-red-200 flex justify-between">
            <span>{priorError}</span>
            <button className="underline text-xs ml-2" onClick={() => setPriorError(null)}>
              dismiss
            </button>
          </div>
        )}
        {priorResult && !priorLoading && priorResult.comparisons.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50 text-gray-600">
                  <th className="border px-3 py-2 text-left">Line Item</th>
                  <th className="border px-3 py-2 text-right">Current</th>
                  <th className="border px-3 py-2 text-right">Prior</th>
                  <th className="border px-3 py-2 text-right">Change %</th>
                  <th className="border px-3 py-2 text-center">Flag</th>
                </tr>
              </thead>
              <tbody>
                {priorResult.comparisons.map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="border px-3 py-1.5 text-gray-800">{row.line_item}</td>
                    <td className="border px-3 py-1.5 text-right text-gray-700">{row.current}</td>
                    <td className="border px-3 py-1.5 text-right text-gray-700">{row.prior}</td>
                    <td className={`border px-3 py-1.5 text-right font-medium ${
                      row.change_pct === null
                        ? "text-gray-400"
                        : row.change_pct < 0
                        ? "text-red-600"
                        : "text-green-600"
                    }`}>
                      {row.change_pct === null ? "—" : `${row.change_pct > 0 ? "+" : ""}${row.change_pct.toFixed(1)}%`}
                    </td>
                    <td className="border px-3 py-1.5 text-center">
                      {row.flag ? (
                        <span className="text-red-600 font-bold text-sm">⚠</span>
                      ) : (
                        <span className="text-green-600 font-bold text-sm">✓</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
