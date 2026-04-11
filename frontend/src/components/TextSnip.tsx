import { useEffect, useRef, useState } from "react";
import { extractRegion, fetchRawFile } from "../api/client";
import type { SnipResult } from "../types";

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

interface TextSnipProps {
  selectedFiles: string[];
}

interface SnipEntry extends SnipResult {
  id: number;
}

let snipIdCounter = 0;

export default function TextSnip({ selectedFiles }: TextSnipProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [snips, setSnips] = useState<SnipEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);

  const currentFile = selectedFiles.find((f) => f.endsWith(".pdf")) ?? null;

  // Open PDF when file changes
  useEffect(() => {
    if (!currentFile) {
      setPdfDoc(null);
      return;
    }
    void (async () => {
      try {
        const buf = await fetchRawFile(currentFile);
        const lib = window.pdfjsLib;
        if (!lib) {
          setError("pdf.js not loaded — check internet connection");
          return;
        }
        const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setPageNum(1);
      } catch (e) {
        setError(String(e));
      }
    })();
  }, [currentFile]);

  // Render current page
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    void (async () => {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = canvasRef.current!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext("2d")!;
      await page.render({ canvasContext: ctx, viewport }).promise;
    })();
  }, [pdfDoc, pageNum]);

  function getRelativePos(e: React.MouseEvent<HTMLDivElement>) {
    const div = overlayRef.current!;
    const bounds = div.getBoundingClientRect();
    return {
      x: (e.clientX - bounds.left) / bounds.width,
      y: (e.clientY - bounds.top) / bounds.height,
    };
  }

  function onMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    const pos = getRelativePos(e);
    setStartPos(pos);
    setDrawing(true);
    setRect(null);
  }

  function onMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!drawing || !startPos) return;
    const pos = getRelativePos(e);
    setRect({
      x: Math.min(startPos.x, pos.x),
      y: Math.min(startPos.y, pos.y),
      w: Math.abs(pos.x - startPos.x),
      h: Math.abs(pos.y - startPos.y),
    });
  }

  async function onMouseUp(e: React.MouseEvent<HTMLDivElement>) {
    if (!drawing || !startPos || !currentFile) return;
    setDrawing(false);
    const pos = getRelativePos(e);
    const x0 = Math.min(startPos.x, pos.x);
    const y0 = Math.min(startPos.y, pos.y);
    const x1 = Math.max(startPos.x, pos.x);
    const y1 = Math.max(startPos.y, pos.y);
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return; // too small
    setLoading(true);
    try {
      const result = await extractRegion({
        filename: currentFile,
        page_number: pageNum,
        x0,
        y0,
        x1,
        y1,
      });
      snipIdCounter += 1;
      setSnips((prev) => [{ ...result, id: snipIdCounter }, ...prev]);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
      setRect(null);
    }
  }

  if (!currentFile) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-[var(--text-muted)]">
        <span className="text-4xl opacity-30">📄</span>
        <span className="text-sm">Select a PDF from the sidebar</span>
      </div>
    );
  }

  return (
    <div className="flex gap-4 h-full">
      {/* PDF Viewer */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg overflow-hidden flex flex-col flex-1">
          {/* Page nav bar */}
          <div className="bg-[var(--bg-elevated)] border-b border-[var(--border)] px-3 py-2 flex items-center gap-2">
            <button
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
              disabled={pageNum <= 1}
              className="text-xs px-3 py-1 border border-[var(--border)] rounded text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all"
            >
              ← Prev
            </button>
            <span className="text-xs text-[var(--text-muted)] mx-auto">
              Page {pageNum} / {totalPages}
            </span>
            <button
              onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
              disabled={pageNum >= totalPages}
              className="text-xs px-3 py-1 border border-[var(--border)] rounded text-[var(--text-secondary)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-30 transition-all"
            >
              Next →
            </button>
          </div>
          <div className="overflow-auto flex-1">
            <div
              ref={overlayRef}
              className="relative inline-block select-none cursor-crosshair"
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={(e) => void onMouseUp(e)}
            >
              <canvas ref={canvasRef} className="block" />
              {rect && (
                <div
                  className="absolute border-2 border-[var(--accent)] border-dashed bg-[var(--accent-subtle)] pointer-events-none"
                  style={{
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.w * 100}%`,
                    height: `${rect.h * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Results panel */}
      <div className="w-72 flex flex-col gap-2 overflow-y-auto">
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

        {/* Header row */}
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] uppercase tracking-widest text-[var(--text-muted)] font-semibold">Extracted Text</span>
          {snips.length > 0 && (
            <button
              onClick={() => setSnips([])}
              className="text-[10px] text-[var(--text-muted)] hover:text-[var(--danger)] underline cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        {loading && (
          <div className="flex items-center gap-1 px-1 py-2">
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
            <span className="w-1.5 h-1.5 bg-[var(--text-muted)] rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
          </div>
        )}

        {snips.map((s) => (
          <div key={s.id} className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] text-[var(--text-muted)]">Page {s.page_number}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-medium ${
                  s.method === "ocr"
                    ? "bg-[var(--warning-subtle)] text-[var(--warning)]"
                    : "bg-[var(--accent-subtle)] text-[var(--accent)]"
                }`}
              >
                {s.method === "ocr" ? "OCR" : "PDF Text"}
              </span>
            </div>
            <div className="border-t border-[var(--border-subtle)] my-2" />
            <textarea
              className="bg-transparent text-xs text-[var(--text-primary)] resize-none w-full outline-none leading-relaxed"
              rows={4}
              value={s.text}
              onChange={(e) =>
                setSnips((prev) =>
                  prev.map((x) =>
                    x.id === s.id ? { ...x, text: e.target.value } : x,
                  ),
                )
              }
            />
            <button
              onClick={() => void navigator.clipboard.writeText(s.text)}
              className="text-[10px] text-[var(--accent)] hover:underline cursor-pointer mt-1"
            >
              Copy
            </button>
          </div>
        ))}

        {snips.length === 0 && !loading && (
          <p className="text-[var(--text-muted)] text-xs text-center py-8">
            Draw a rectangle on the PDF↑
          </p>
        )}
      </div>
    </div>
  );
}
