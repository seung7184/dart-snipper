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
  if (c === "high") return "bg-[var(--success-subtle)] text-[var(--success)]";
  if (c === "medium") return "bg-[var(--warning-subtle)] text-[var(--warning)]";
  return "bg-[var(--danger-subtle)] text-[var(--danger)]";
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
    <div className="fixed inset-0 bg-black/75 z-50 flex items-start justify-center pt-12 backdrop-blur-sm">
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-xl w-full max-w-4xl overflow-hidden shadow-2xl mx-4">
        {/* Modal header */}
        <div className="bg-[var(--bg-elevated)] border-b border-[var(--border)] px-4 py-3 flex items-center justify-between">
          <div className="flex items-center">
            <span className="text-sm font-medium text-[var(--text-primary)]">{file}</span>
            <span className="bg-[var(--bg-card)] border border-[var(--border)] text-[10px] text-[var(--text-muted)] px-2 py-0.5 rounded ml-2">
              Page {page}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="text-xs px-3 py-1 border border-[var(--border)] rounded text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all"
            >
              ← Prev
            </button>
            <span className="text-xs text-[var(--text-muted)]">
              {currentPage} / {totalPages || "?"}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="text-xs px-3 py-1 border border-[var(--border)] rounded text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all"
            >
              Next →
            </button>
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all text-lg"
            >
              ×
            </button>
          </div>
        </div>

        {/* Canvas area */}
        <div className="bg-[var(--bg-base)] p-4 overflow-auto max-h-[70vh]">
          {loadingPdf && (
            <div className="flex items-center gap-1 justify-center py-8">
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
          )}
          {loadErr && (
            <div className="text-sm text-[var(--danger)]">{loadErr}</div>
          )}
          {!loadingPdf && !loadErr && (
            <div className="relative inline-block">
              <canvas ref={canvasRef} className="block" />
              {bbox?.found && bbox.bbox && currentPage === page && (
                <div
                  className="absolute border-2 border-yellow-400 bg-yellow-400/20 pointer-events-none"
                  style={{
                    left: `${bbox.bbox.x0 * 100}%`,
                    top: `${bbox.bbox.y0 * 100}%`,
                    width: `${(bbox.bbox.x1 - bbox.bbox.x0) * 100}%`,
                    height: `${(bbox.bbox.y1 - bbox.bbox.y0) * 100}%`,
                  }}
                />
              )}
            </div>
          )}
          {bbox && !bbox.found && currentPage === page && (
            <p className="text-[var(--text-muted)] text-xs text-center mt-2">
              Source location could not be pinpointed on this page.
            </p>
          )}
        </div>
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
  const [inputFocused, setInputFocused] = useState(false);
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

      {/* File selector */}
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 shrink-0">
        <p className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold mb-2">Documents to query</p>
        <div className="flex flex-wrap gap-3">
          {pdfFiles.map((f) => (
            <label key={f} className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedPdfs.has(f)}
                onChange={() => togglePdf(f)}
                className="accent-[var(--accent)]"
              />
              <span className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">{f}</span>
            </label>
          ))}
          {pdfFiles.length === 0 && (
            <p className="text-xs text-[var(--text-muted)]">No PDFs selected in sidebar</p>
          )}
        </div>
      </div>

      {/* Chat history */}
      <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
        {history.length === 0 && !loading && (
          <div>
            <p className="text-sm text-[var(--text-muted)] mb-3">Suggested questions:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button
                  key={s}
                  onClick={() => void handleAsk(s)}
                  disabled={selectedPdfs.size === 0}
                  className="bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-secondary)] text-xs px-3 py-1.5 rounded-lg hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all"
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
              <div className="bg-[var(--accent)] text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-sm max-w-sm ml-auto shadow-lg">
                {entry.question}
              </div>
            </div>
            {/* Answer bubble */}
            <div className="flex justify-start">
              <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl rounded-tl-sm p-4 max-w-2xl space-y-3">
                <p className="font-medium text-[var(--text-primary)] text-sm leading-relaxed">{entry.response.answer}</p>
                {entry.response.source_quote &&
                  entry.response.source_quote !== "N/A" && (
                    <blockquote className="bg-[var(--bg-elevated)] border-l-2 border-[var(--warning)] pl-3 py-2 rounded-r-md text-xs text-[var(--text-secondary)] italic mt-2">
                      {entry.response.source_quote}
                      {entry.response.source_file && (
                        <span className="block mt-1 not-italic text-[var(--text-muted)] text-[10px]">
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
                    className={`text-[10px] px-2 py-0.5 rounded font-medium ${confidenceBadge(entry.response.confidence)}`}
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
                      className="text-xs px-2 py-0.5 rounded border border-[var(--border)] text-[var(--accent)] hover:bg-[var(--accent-subtle)] transition-all"
                    >
                      View in PDF
                    </button>
                  )}
                  <button
                    onClick={() => setApproval(entry.id, "approved")}
                    className={`text-xs px-2 py-0.5 rounded border transition-all ${
                      entry.approval === "approved"
                        ? "bg-[var(--success)] text-white border-[var(--success)]"
                        : "border-[var(--border)] text-[var(--text-muted)] hover:border-current"
                    }`}
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => setApproval(entry.id, "rejected")}
                    className={`text-xs px-2 py-0.5 rounded border transition-all ${
                      entry.approval === "rejected"
                        ? "bg-[var(--danger)] text-white border-[var(--danger)]"
                        : "border-[var(--border)] text-[var(--text-muted)] hover:border-current"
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
            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-2xl rounded-tl-sm">
              <div className="flex items-center gap-1 px-4 py-3">
                <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Input bar */}
      <div className="flex gap-2 border-t border-[var(--border)] pt-3 shrink-0">
        <input
          className={`bg-[var(--bg-elevated)] border rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] w-full outline-none transition-colors placeholder:text-[var(--text-muted)] ${
            inputFocused ? "border-[var(--accent)]" : "border-[var(--border)]"
          }`}
          placeholder={
            selectedPdfs.size === 0
              ? "Select documents above first\u2026"
              : "Ask a question\u2026"
          }
          value={question}
          disabled={selectedPdfs.size === 0 || loading}
          onChange={(e) => setQuestion(e.target.value)}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void handleAsk(question);
          }}
        />
        <button
          onClick={() => void handleAsk(question)}
          disabled={!question.trim() || selectedPdfs.size === 0 || loading}
          className="bg-[var(--accent)] text-white text-sm px-4 py-2 rounded-lg hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors font-medium"
        >
          Ask
        </button>
        {history.length > 0 && (
          <button
            onClick={() => setHistory([])}
            className="border border-[var(--border)] text-[var(--text-muted)] text-xs px-3 py-2 rounded-lg hover:border-[var(--danger)] hover:text-[var(--danger)] transition-all"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
