import { useState } from "react";
import Sidebar from "./components/Sidebar";
import TextSnip from "./components/TextSnip";
import TableSnip from "./components/TableSnip";
import FormExtraction from "./components/FormExtraction";
import MatchPanel from "./components/MatchPanel";
import DocuMine from "./components/DocuMine";
import FinancialVerify from "./components/FinancialVerify";
import DisclosureAgent from "./components/DisclosureAgent";
import Dashboard from "./components/Dashboard";

type Tab = "dashboard" | "text" | "table" | "form" | "match" | "mine" | "fin" | "disclosure";

const TABS: { id: Tab; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "text", label: "Text Snip" },
  { id: "table", label: "Table Snip" },
  { id: "form", label: "Form Extraction" },
  { id: "match", label: "Document Match" },
  { id: "mine", label: "DocuMine" },
  { id: "fin", label: "Fin. Verify" },
  { id: "disclosure", label: "Disclosure" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar selectedFiles={selectedFiles} onSelectionChange={setSelectedFiles} />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Tab bar */}
        <div className="bg-[var(--bg-card)] border-b border-[var(--border)] px-4 flex gap-0 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 text-sm font-medium rounded-md mx-0.5 transition-all duration-150 whitespace-nowrap border-b-0 ${
                activeTab === t.id
                  ? "bg-[var(--accent-subtle)] text-[var(--accent)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Tab content */}
        <div className="flex-1 overflow-auto bg-[var(--bg-base)] p-6">
          {activeTab === "dashboard" && <Dashboard />}
          {activeTab === "text" && <TextSnip selectedFiles={selectedFiles} />}
          {activeTab === "table" && <TableSnip selectedFiles={selectedFiles} />}
          {activeTab === "form" && <FormExtraction selectedFiles={selectedFiles} />}
          {activeTab === "match" && <MatchPanel selectedFiles={selectedFiles} />}
          {activeTab === "mine" && <DocuMine selectedFiles={selectedFiles} />}
          {activeTab === "fin" && <FinancialVerify selectedFiles={selectedFiles} />}
          {activeTab === "disclosure" && <DisclosureAgent selectedFiles={selectedFiles} />}
        </div>
      </div>
    </div>
  );
}
