import { useEffect, useRef, useState } from "react";
import { listFiles, uploadFile, deleteFile } from "../api/client";
import type { UploadedFile } from "../types";

interface SidebarProps {
  selectedFiles: string[];
  onSelectionChange: (files: string[]) => void;
}

export default function Sidebar({ selectedFiles, onSelectionChange }: SidebarProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function reload() {
    try {
      const data = await listFiles();
      setFiles(data);
    } catch (e) {
      setError(String(e));
    }
  }

  useEffect(() => { void reload(); }, []);

  async function handleUpload(fileList: FileList | null) {
    if (!fileList) return;
    for (const f of Array.from(fileList)) {
      try {
        await uploadFile(f);
      } catch (e) {
        setError(String(e));
      }
    }
    void reload();
  }

  async function handleDelete(filename: string) {
    try {
      await deleteFile(filename);
      onSelectionChange(selectedFiles.filter((f) => f !== filename));
      void reload();
    } catch (e) {
      setError(String(e));
    }
  }

  function toggleSelect(filename: string) {
    if (selectedFiles.includes(filename)) {
      onSelectionChange(selectedFiles.filter((f) => f !== filename));
    } else {
      onSelectionChange([...selectedFiles, filename]);
    }
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  }

  return (
    <div className="w-64 min-h-screen bg-[#1e1e2e] text-white flex flex-col shrink-0">
      <div className="p-4 border-b border-white/10">
        <h1 className="text-lg font-semibold tracking-tight text-white flex items-center gap-1.5">
          <span className="text-[var(--accent)] text-sm">■</span>
          SnapAudit
        </h1>
      </div>

      {/* Drop zone */}
      <div
        className={`m-3 border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-all duration-200 ${
          dragging
            ? "border-[var(--accent)] bg-[var(--accent-subtle)]"
            : "border-white/20 hover:border-[var(--accent)]/50 hover:bg-[var(--accent-subtle)]"
        }`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); void handleUpload(e.dataTransfer.files); }}
      >
        <p className="text-white/60 text-xs">Drop PDF or Excel</p>
        <p className="text-white/30 text-[10px]">or click to browse</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.xlsx,.xls"
          className="hidden"
          onChange={(e) => void handleUpload(e.target.files)}
        />
      </div>

      {error && (
        <div className="mx-3 mb-2 bg-red-500/20 text-red-300 text-xs p-2 rounded">
          {error}
          <button className="ml-2 underline" onClick={() => setError(null)}>dismiss</button>
        </div>
      )}

      {/* File list */}
      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {files.length === 0 && (
          <p className="text-white/20 text-xs text-center mt-6">No files uploaded yet</p>
        )}
        {files.map((f) => {
          const selected = selectedFiles.includes(f.filename);
          return (
            <div
              key={f.filename}
              onClick={() => toggleSelect(f.filename)}
              className={`flex items-center gap-2 p-2 rounded-md cursor-pointer group transition-all duration-150 ${
                selected
                  ? "bg-[var(--accent-subtle)] border-l-2 border-[var(--accent)] pl-1.5"
                  : "hover:bg-white/5"
              }`}
            >
              <span className="text-lg shrink-0">{f.type === "pdf" ? "📄" : "📊"}</span>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-white truncate">{f.filename}</p>
                <p className="text-[10px] text-white/30">{formatSize(f.size_bytes)}</p>
              </div>
              <button
                onClick={(e) => { e.stopPropagation(); void handleDelete(f.filename); }}
                className="hidden group-hover:flex text-white/30 hover:text-red-400 transition-colors text-xs shrink-0"
              >
                🗑
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
