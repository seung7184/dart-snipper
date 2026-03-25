import { useState } from "react";
import Sidebar from "./components/Sidebar";
import TextSnip from "./components/TextSnip";
import TableSnip from "./components/TableSnip";
import FormExtraction from "./components/FormExtraction";
import MatchPanel from "./components/MatchPanel";
import DocuMine from "./components/DocuMine";

type Tab = "text" | "table" | "form" | "match" | "mine";

const TABS: { id: Tab; label: string }[] = [
  { id: "text", label: "Text Snip" },
  { id: "table", label: "Table Snip" },
  { id: "form", label: "Form Extraction" },
  { id: "match", label: "Document Match" },
  { id: "mine", label: "DocuMine" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>("text");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar selectedFiles={selectedFiles} onSelectionChange={setSelectedFiles} />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Tab bar */}
        <div className="border-b border-gray-200 px-4 flex gap-0 bg-white">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === t.id
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {/* Tab content */}
        <div className="flex-1 overflow-auto bg-white p-6">
          {activeTab === "text" && <TextSnip selectedFiles={selectedFiles} />}
          {activeTab === "table" && <TableSnip selectedFiles={selectedFiles} />}
          {activeTab === "form" && <FormExtraction selectedFiles={selectedFiles} />}
          {activeTab === "match" && <MatchPanel selectedFiles={selectedFiles} />}
          {activeTab === "mine" && <DocuMine selectedFiles={selectedFiles} />}
        </div>
      </div>
    </div>
  );
}
