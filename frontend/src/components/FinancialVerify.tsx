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
      return "bg-[var(--success-subtle)] text-[var(--success)] border-[var(--success)]";
    case "FAIL":
      return "bg-[var(--danger-subtle)] text-[var(--danger)] border-[var(--danger)]";
    case "UNCERTAIN":
      return "bg-[var(--warning-subtle)] text-[var(--warning)] border-[var(--warning)]";
    case "CONSISTENT":
      return "bg-[var(--success-subtle)] text-[var(--success)] border-[var(--success)]";
    case "INCONSISTENT":
      return "bg-[var(--danger-subtle)] text-[var(--danger)] border-[var(--danger)]";
    default:
      return "bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border)]";
  }
}

function checkRowBg(status: FinancialCheck["status"]) {
  switch (status) {
    case "PASS":
    case "CONSISTENT":
      return "bg-[var(--success-subtle)] border-[var(--success)]";
    case "FAIL":
    case "INCONSISTENT":
      return "bg-[var(--danger-subtle)] border-[var(--danger)]";
    default:
      return "bg-[var(--warning-subtle)] border-[var(--warning)]";
  }
}

function overallStatusColor(s: string) {
  const u = s.toUpperCase();
  if (u === "PASS" || u === "CONSISTENT") return "text-[var(--success)]";
  if (u === "FAIL" || u === "INCONSISTENT") return "text-[var(--danger)]";
  return "text-[var(--warning)]";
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
      <h2 className="text-lg font-semibold text-[var(--text-primary)]">Financial Statement Verification</h2>

      {/* Top row: Sum Checks + Cross References */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Sum Checks */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Sum Checks</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">Verify column and row totals add up correctly</p>
          <div className="flex gap-2">
            <select
              className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
              className="bg-[var(--accent)] text-white text-xs px-3 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
            >
              {sumLoading ? "Running…" : "Run Sum Check"}
            </button>
          </div>
          {sumLoading && (
            <div className="flex items-center gap-1 mt-3">
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          )}
          {sumError && (
            <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-2 rounded border border-[var(--danger)]/30 flex justify-between mt-2">
              <span>{sumError}</span>
              <button className="underline text-xs ml-2" onClick={() => setSumError(null)}>dismiss</button>
            </div>
          )}
          {sumResult && !sumLoading && (
            <div className="space-y-2 mt-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Overall:{" "}
                <span className={`font-bold ${overallStatusColor(sumResult.overall_status)}`}>
                  {sumResult.overall_status}
                </span>
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {sumResult.checks.map((check, i) => (
                  <div key={i} className={`rounded-lg p-3 mb-2 border-l-2 ${checkRowBg(check.status)}`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">{check.description}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${statusBadge(check.status)}`}>
                        {check.status}
                      </span>
                    </div>
                    {check.items && check.items.length > 0 && (
                      <ul className="text-[10px] text-[var(--text-muted)] list-disc list-inside space-y-0.5 mt-1">
                        {check.items.map((it, j) => (
                          <li key={j}>{it}</li>
                        ))}
                      </ul>
                    )}
                    {(check.expected_total || check.calculated_total) && (
                      <p className="text-[10px] text-[var(--text-muted)] mt-1">
                        Expected: <span className="font-medium">{check.expected_total}</span>{" "}
                        | Calculated: <span className="font-medium">{check.calculated_total}</span>
                      </p>
                    )}
                    {check.page_hint && (
                      <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{check.page_hint}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cross References */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Cross References</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">Check consistency of values across statements</p>
          <div className="flex gap-2">
            <select
              className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
              className="bg-[var(--accent)] text-white text-xs px-3 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
            >
              {crossLoading ? "Running…" : "Run Cross-Reference"}
            </button>
          </div>
          {crossLoading && (
            <div className="flex items-center gap-1 mt-3">
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          )}
          {crossError && (
            <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-2 rounded border border-[var(--danger)]/30 flex justify-between mt-2">
              <span>{crossError}</span>
              <button className="underline text-xs ml-2" onClick={() => setCrossError(null)}>dismiss</button>
            </div>
          )}
          {crossResult && !crossLoading && (
            <div className="space-y-2 mt-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Overall:{" "}
                <span className={`font-bold ${overallStatusColor(crossResult.overall_status)}`}>
                  {crossResult.overall_status}
                </span>
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {crossResult.checks.map((check, i) => (
                  <div key={i} className={`rounded-lg p-3 mb-2 border-l-2 ${checkRowBg(check.status)}`}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">{check.description}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${statusBadge(check.status)}`}>
                        {check.status}
                      </span>
                    </div>
                    {check.value_a && (
                      <p className="text-[10px] text-[var(--text-muted)] mt-1">A: {check.value_a}</p>
                    )}
                    {check.value_b && (
                      <p className="text-[10px] text-[var(--text-muted)]">B: {check.value_b}</p>
                    )}
                    {check.note && (
                      <p className="text-[10px] text-[var(--text-muted)] italic mt-0.5">{check.note}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prior Year Compare */}
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-5">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">Prior Year Comparison</h3>
        <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">Compare current and prior year financial figures</p>
        <div className="flex flex-wrap gap-2 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[var(--text-muted)]">Current Year PDF</label>
            <select
              className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
            <label className="text-xs text-[var(--text-muted)]">Prior Year PDF</label>
            <select
              className="bg-[var(--bg-elevated)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)] transition-colors"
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
            className="bg-[var(--accent)] text-white text-xs px-4 py-1.5 rounded-md hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium self-end"
          >
            {priorLoading ? "Comparing…" : "Compare"}
          </button>
        </div>
        {priorLoading && (
          <div className="flex items-center gap-1 mt-3">
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        )}
        {priorError && (
          <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-2 rounded border border-[var(--danger)]/30 flex justify-between mt-2">
            <span>{priorError}</span>
            <button className="underline text-xs ml-2" onClick={() => setPriorError(null)}>dismiss</button>
          </div>
        )}
        {priorResult && !priorLoading && priorResult.comparisons.length > 0 && (
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)] text-left">Line Item</th>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)] text-right">Current</th>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)] text-right">Prior</th>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)] text-right">Change %</th>
                  <th className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase tracking-widest px-3 py-2 border-b border-[var(--border)] text-center">Flag</th>
                </tr>
              </thead>
              <tbody>
                {priorResult.comparisons.map((row, i) => (
                  <tr key={i}>
                    <td className="text-xs text-[var(--text-secondary)] px-3 py-2 border-b border-[var(--border-subtle)]">{row.line_item}</td>
                    <td className="text-xs text-[var(--text-secondary)] px-3 py-2 border-b border-[var(--border-subtle)] text-right">{row.current}</td>
                    <td className="text-xs text-[var(--text-secondary)] px-3 py-2 border-b border-[var(--border-subtle)] text-right">{row.prior}</td>
                    <td className={`text-xs px-3 py-2 border-b border-[var(--border-subtle)] text-right font-medium ${
                      row.change_pct === null
                        ? "text-[var(--text-muted)]"
                        : row.change_pct < 0
                        ? "text-[var(--danger)]"
                        : "text-[var(--success)]"
                    }`}>
                      {row.change_pct === null ? "—" : `${row.change_pct > 0 ? "+" : ""}${row.change_pct.toFixed(1)}%`}
                    </td>
                    <td className="text-xs px-3 py-2 border-b border-[var(--border-subtle)] text-center">
                      {row.flag ? (
                        <span className="text-[var(--danger)] font-bold">⚠</span>
                      ) : (
                        <span className="text-[var(--success)] font-bold">✓</span>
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
