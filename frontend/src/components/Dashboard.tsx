import { useEffect, useState } from "react";
import { getDashboardStats } from "../api/client";
import type { DashboardStats } from "../types";

const FEATURES = [
  {
    icon: "📄",
    name: "Text Snip",
    desc: "Drag-select any region on a PDF page to extract text, with OCR fallback for scanned docs.",
    tab: "Text Snip",
  },
  {
    icon: "📊",
    name: "Table Snip",
    desc: "Detect and extract tables from PDFs, then export to Excel with one click.",
    tab: "Table Snip",
  },
  {
    icon: "🧾",
    name: "Form Extraction",
    desc: "Use Claude AI to identify document type and extract structured fields automatically.",
    tab: "Form Extraction",
  },
  {
    icon: "🔗",
    name: "Document Match",
    desc: "Cross-reference Excel rows against PDF content using exact, contains, or numeric matching.",
    tab: "Document Match",
  },
  {
    icon: "🤖",
    name: "DocuMine",
    desc: "Ask natural language questions across multiple PDFs and get AI-powered answers with source citations.",
    tab: "DocuMine",
  },
  {
    icon: "📈",
    name: "Fin. Verify",
    desc: "Run sum checks, cross-reference checks, and prior-year comparisons on financial statements.",
    tab: "Fin. Verify",
  },
  {
    icon: "✅",
    name: "Disclosure",
    desc: "Check documents against IFRS or custom compliance checklists and export results as CSV.",
    tab: "Disclosure",
  },
];

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const data = await getDashboardStats();
        setStats(data);
      } catch (e) {
        setError(String(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="w-6 h-6 border-2 border-[var(--border)] border-t-[var(--accent)] rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[var(--danger-subtle)] text-[var(--danger)] text-sm p-3 rounded border border-[var(--danger)]/30">
        {error}
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl space-y-6">
      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* PDFs */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--accent)]" />
          <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-1">PDFs Uploaded</p>
          <p className="text-2xl font-bold text-[var(--text-primary)]">{stats?.pdf_count ?? 0}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">PDF documents</p>
        </div>
        {/* Excel */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--success)]" />
          <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-1">Excel Files</p>
          <p className="text-2xl font-bold text-[var(--text-primary)]">{stats?.excel_count ?? 0}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">Spreadsheets</p>
        </div>
        {/* Exports */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--warning)]" />
          <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-1">Exports</p>
          <p className="text-2xl font-bold text-[var(--text-primary)]">{stats?.output_count ?? 0}</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">Generated outputs</p>
        </div>
        {/* Storage */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-4 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--text-muted)]" />
          <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-1">Storage</p>
          <p className="text-2xl font-bold text-[var(--text-primary)]">{stats?.total_size_mb ?? 0} MB</p>
          <p className="text-[10px] text-[var(--text-muted)] mt-1">Total used</p>
        </div>
      </div>

      {/* Feature guide */}
      <div>
        <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-3">Features</p>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {FEATURES.map((f) => (
            <div
              key={f.name}
              className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 hover:border-[var(--accent)] transition-all duration-200 cursor-default"
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="text-base">{f.icon}</span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">{f.name}</span>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{f.desc}</p>
              <span className="inline-block mt-2 bg-[var(--accent-subtle)] text-[var(--accent)] text-[10px] px-2 py-0.5 rounded font-medium">
                {f.tab}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Uploaded Documents */}
      <div>
        <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-3">Uploaded Documents</p>
        {stats && stats.pdf_files.length > 0 ? (
          <div className="space-y-1">
            {stats.pdf_files.map((f) => (
              <div key={f.name} className="flex items-center justify-between bg-[var(--bg-elevated)] rounded-md px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[var(--accent)] shrink-0">📄</span>
                  <span className="text-xs text-[var(--text-primary)] truncate">{f.name}</span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0 ml-2">{f.size_mb} MB</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[var(--text-muted)] text-xs text-center py-8">No files uploaded yet</p>
        )}
      </div>
    </div>
  );
}
