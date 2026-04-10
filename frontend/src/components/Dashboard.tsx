import { useEffect, useState } from "react";
import { getDashboardStats } from "../api/client";
import type { DashboardStats } from "../types";

const FEATURES = [
  {
    name: "Text Snip",
    desc: "Drag-select any region on a PDF page to extract text, with OCR fallback for scanned docs.",
  },
  {
    name: "Table Snip",
    desc: "Detect and extract tables from PDFs, then export to Excel with one click.",
  },
  {
    name: "Form Extraction",
    desc: "Use Claude AI to identify document type and extract structured fields automatically.",
  },
  {
    name: "Document Match",
    desc: "Cross-reference Excel rows against PDF content using exact, contains, or numeric matching.",
  },
  {
    name: "DocuMine",
    desc: "Ask natural language questions across multiple PDFs and get AI-powered answers with source citations.",
  },
  {
    name: "Fin. Verify",
    desc: "Run sum checks, cross-reference checks, and prior-year comparisons on financial statements.",
  },
  {
    name: "Disclosure",
    desc: "Check documents against IFRS or custom compliance checklists and export results as CSV.",
  },
];

interface StatCardProps {
  label: string;
  value: string | number;
  color: string;
}

function StatCard({ label, value, color }: StatCardProps) {
  return (
    <div className={`border rounded p-4 ${color}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-sm mt-1 opacity-80">{label}</p>
    </div>
  );
}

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
      <div className="flex items-center justify-center h-40">
        <div className="animate-spin border-4 border-blue-500 border-t-transparent rounded w-8 h-8" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 text-red-700 text-sm p-3 rounded border border-red-200">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <h2 className="text-lg font-semibold text-gray-800">Dashboard</h2>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="PDFs uploaded"
          value={stats?.pdf_count ?? 0}
          color="bg-blue-50 text-blue-700 border-blue-200"
        />
        <StatCard
          label="Excel files"
          value={stats?.excel_count ?? 0}
          color="bg-green-50 text-green-700 border-green-200"
        />
        <StatCard
          label="Exports generated"
          value={stats?.output_count ?? 0}
          color="bg-purple-50 text-purple-700 border-purple-200"
        />
        <StatCard
          label="Total storage"
          value={`${stats?.total_size_mb ?? 0} MB`}
          color="bg-gray-50 text-gray-700 border-gray-200"
        />
      </div>

      {/* Feature guide */}
      <div>
        <h3 className="text-sm font-medium text-gray-600 mb-3">Features</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.name} className="border rounded p-3 space-y-1">
              <p className="font-medium text-gray-800 text-sm">{f.name}</p>
              <p className="text-xs text-gray-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Uploaded PDFs */}
      {stats && stats.pdf_files.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-gray-600 mb-2">Uploaded PDFs</h3>
          <div className="border rounded overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs">
                <tr>
                  <th className="px-4 py-2 text-left">Filename</th>
                  <th className="px-4 py-2 text-right">Size</th>
                </tr>
              </thead>
              <tbody>
                {stats.pdf_files.map((f) => (
                  <tr key={f.name} className="border-t hover:bg-gray-50">
                    <td className="px-4 py-2 text-gray-800">{f.name}</td>
                    <td className="px-4 py-2 text-right text-gray-500">{f.size_mb} MB</td>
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
