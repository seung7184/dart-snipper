import { useEffect, useRef, useState } from "react";
import { queryDocuments, findQuoteBbox, fetchRawFile } from "../api/client";
import type { QueryResponse, CitationBbox } from "../types";

// pdf.js loaded via CDN in index.html
declare global {
  interface Window {
    pdfjsLib: {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument: (src: { data: Uint8Array }) => { promise: Promise<PDFDocumentProxy> };
    };
  }
}

interface PDFDocumentProxy {
  numPages: number;
  getPage: (n: number) => Promise<PDFPageProxy>;
}

interface PDFPageProxy {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (ctx: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
  }) => { promise: Promise<void> };
}

interface DocuMineProps {
  selectedFiles: string[];
}

interface ChatEntry {
  id: number;
  question: string;
  response: QueryResponse;
  approval: "none" | "approved" | "rejected";
}

const SUGGESTED = [
  "What is the total amount?",
  "Who are the parties involved?",
  "What is the payment due date?",
  "Summarize this document.",
];

function confidenceBadge(c: string) {
  if (c === "high") return "bg-green-100 text-green-700";
  if (c === "medium") return "bg-yellow-100 text-yellow-700";
  return "bg-red-100 text-red-700";
}

interface CitationViewerProps {
  file: string;
  page: number;
  quote: string;
  onClose: () => void;
}

function CitationViewer({ file, page, quote, onClose }: CitationViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(page);
  const [bbox, setBbox] = useState<CitationBbox | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    setLoadingPdf(true);
    setLoadErr(null);
    setPdfDoc(null);
    void (async () => {
      try {
        const buf = await fetchRawFile(file);
        const lib = window.pdfjsLib;
        if (!lib) throw new Error("pdf.js not loaded — check internet connection");
        const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setCurrentPage(page);
      } catch (e) {
        setLoadErr(String(e));
      } finally {
        setLoadingPdf(false);
      }
    })();
  }, [file, page]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    setBbox(null);
    void (async () => {
      const pg = await pdfDoc.getPage(currentPage);
      const viewport = pg.getViewport({ scale: 1.5 });
      const canvas = canvasRef.current!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d")!;
      await pg.render({ canvasContext: ctx, viewport }).promise;
      if (currentPage === page) {
        try {
          const result = await findQuoteBbox(file, page, quote);
          setBbox(result);
        } catch {
          // ignore bbox errors
        }
      }
    })();
  }, [pdfDoc, currentPage, file, page, quote]);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center overflow-y-auto">
      <div className="bg-white rounded p-4 max-w-3xl w-full mx-4 mt-16 relative">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-sm text-gray-500 hover:text-gray-800 border rounded px-2 py-0.5"
        >
          Close
        </button>
        <h3 className="text-sm font-medium text-gray-700 mb-3">
          {file} — Source: Page {page}
        </h3>
        <div className="flex items-center gap-3 mb-3">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-600">
            Page {currentPage} / {totalPages || "?"}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            Next →
          </button>
        </div>
        {loadingPdf && (
          <div className="text-sm text-gray-500 animate-pulse">Loading PDF...</div>
        )}
        {loadErr && (
          <div className="text-sm text-red-600">{loadErr}</div>
        )}
        {!loadingPdf && !loadErr && (
          <div className="overflow-auto border border-gray-200 rounded">
            <div className="relative inline-block">
              <canvas ref={canvasRef} className="block" />
              {bbox?.found && bbox.bbox && currentPage === page && (
                <div
                  className="absolute bg-yellow-400/40 border-2 border-yellow-500 pointer-events-none"
                  style={{
                    left: `${bbox.bbox.x0 * 100}%`,
                    top: `${bbox.bbox.y0 * 100}%`,
                    width: `${(bbox.bbox.x1 - bbox.bbox.x0) * 100}%`,
                    height: `${(bbox.bbox.y1 - bbox.bbox.y0) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        )}
        {bbox && !bbox.found && currentPage === page && (
          <p className="text-xs text-gray-400 mt-2">
            Source location could not be pinpointed on this page.
          </p>
        )}
      </div>
    </div>
  );
}

let idCounter = 0;

export default function DocuMine({ selectedFiles }: DocuMineProps) {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPdfs, setSelectedPdfs] = useState<Set<string>>(new Set());
  const [activeCitation, setActiveCitation] = useState<{
    file: string;
    page: number;
    quote: string;
  } | null>(null);

  const pdfFiles = selectedFiles.filter((f) => f.endsWith(".pdf"));

  function togglePdf(f: string) {
    setSelectedPdfs((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });
  }

  async function handleAsk(q: string) {
    const text = q.trim();
    if (!text || selectedPdfs.size === 0) return;
    setLoading(true);
    setError(null);
    setQuestion("");
    try {
      const resp = await queryDocuments(Array.from(selectedPdfs), text);
      idCounter += 1;
      setHistory((prev) => [
        ...prev,
        { id: idCounter, question: text, response: resp, approval: "none" },
      ]);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  function setApproval(id: number, val: "approved" | "rejected") {
    setHistory((prev) =>
      prev.map((e) => (e.id === id ? { ...e, approval: val } : e)),
    );
  }

  return (
    <div className="flex flex-col h-full gap-4">
      {activeCitation && (
        <CitationViewer
          file={activeCitation.file}
          page={activeCitation.page}
          quote={activeCitation.quote}
          onClose={() => setActiveCitation(null)}
        />
      )}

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

      {/* File selector */}
      <div className="border rounded p-3 shrink-0">
        <p className="text-xs font-medium text-gray-500 mb-2">Documents to query</p>
        <div className="flex flex-wrap gap-3">
          {pdfFiles.map((f) => (
            <label key={f} className="flex items-center gap-1.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedPdfs.has(f)}
                onChange={() => togglePdf(f)}
              />
              {f}
            </label>
          ))}
          {pdfFiles.length === 0 && (
            <p className="text-xs text-gray-400">No PDFs selected in sidebar</p>
          )}
        </div>
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
        {history.length === 0 && !loading && (
          <div>
            <p className="text-sm text-gray-400 mb-3">Suggested questions:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => void handleAsk(s)}
                  disabled={selectedPdfs.size === 0}
                  className="text-sm px-3 py-1.5 bg-gray-100 text-gray-700 rounded hover:bg-blue-50 hover:text-blue-600 disabled:opacity-40"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((entry) => (
          <div key={entry.id} className="space-y-2">
            {/* Question bubble */}
            <div className="flex justify-end">
              <div className="bg-blue-500 text-white text-sm px-4 py-2 rounded max-w-md">
                {entry.question}
              </div>
            </div>
            {/* Answer bubble */}
            <div className="flex justify-start">
              <div className="border border-gray-200 rounded p-4 max-w-2xl text-sm space-y-3">
                <p className="font-semibold text-gray-800">{entry.response.answer}</p>
                {entry.response.source_quote &&
                  entry.response.source_quote !== "N/A" && (
                    <blockquote className="bg-yellow-50 border-l-4 border-yellow-400 pl-3 py-1 text-xs text-gray-600 italic">
                      {entry.response.source_quote}
                      {entry.response.source_file && (
                        <span className="block mt-1 not-italic text-gray-500">
                          {entry.response.source_file}
                          {entry.response.source_page
                            ? `, Page ${entry.response.source_page}`
                            : ""}
                        </span>
                      )}
                    </blockquote>
                  )}
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${confidenceBadge(entry.response.confidence)}`}
                  >
                    {entry.response.confidence}
                  </span>
                  {entry.response.source_file && entry.response.source_page > 0 && (
                    <button
                      onClick={() =>
                        setActiveCitation({
                          file: entry.response.source_file,
                          page: entry.response.source_page,
                          quote: entry.response.source_quote,
                        })
                      }
                      className="text-xs px-2 py-0.5 rounded border border-blue-300 text-blue-600 hover:bg-blue-50"
                    >
                      View in PDF
                    </button>
                  )}
                  <button
                    onClick={() => setApproval(entry.id, "approved")}
                    className={`text-xs px-2 py-0.5 rounded border ${
                      entry.approval === "approved"
                        ? "bg-green-500 text-white border-green-500"
                        : "border-gray-300 text-gray-500 hover:border-green-400"
                    }`}
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => setApproval(entry.id, "rejected")}
                    className={`text-xs px-2 py-0.5 rounded border ${
                      entry.approval === "rejected"
                        ? "bg-red-500 text-white border-red-500"
                        : "border-gray-300 text-gray-500 hover:border-red-400"
                    }`}
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="border border-gray-200 rounded px-4 py-3 text-sm text-gray-500 animate-pulse">
              Analyzing documents...
            </div>
          </div>
        )}
      </div>

      {/* Input row */}
      <div className="flex gap-2 border-t pt-3 shrink-0">
        <input
          className="flex-1 border rounded px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-blue-500"
          placeholder={
            selectedPdfs.size === 0
              ? "Select documents above first\u2026"
              : "Ask a question\u2026"
          }
          value={question}
          disabled={selectedPdfs.size === 0 || loading}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleAsk(question);
          }}
        />
        <button
          onClick={() => void handleAsk(question)}
          disabled={!question.trim() || selectedPdfs.size === 0 || loading}
          className="px-4 py-2 bg-blue-500 text-white text-sm rounded disabled:opacity-40"
        >
          Ask
        </button>
        {history.length > 0 && (
          <button
            onClick={() => setHistory([])}
            className="px-3 py-2 text-xs text-gray-400 border rounded hover:bg-gray-50"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
