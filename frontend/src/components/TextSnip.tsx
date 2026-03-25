import { useEffect, useRef, useState } from "react";
import { extractRegion } from "../api/client";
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
        const resp = await fetch(
          `http://localhost:8000/api/files/${encodeURIComponent(currentFile)}/raw`,
        );
        const buf = await resp.arrayBuffer();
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
    return <p className="text-gray-400 text-sm">Select a PDF file from the sidebar.</p>;
  }

  return (
    <div className="flex gap-6 h-full">
      {/* PDF Viewer */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="flex items-center gap-3 mb-3">
          <button
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            disabled={pageNum <= 1}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            ← Prev
          </button>
          <span className="text-sm text-gray-600">
            Page {pageNum} / {totalPages}
          </span>
          <button
            onClick={() => setPageNum((p) => Math.min(totalPages, p + 1))}
            disabled={pageNum >= totalPages}
            className="px-3 py-1 text-sm bg-gray-100 rounded disabled:opacity-40"
          >
            Next →
          </button>
        </div>
        <div
          ref={overlayRef}
          className="relative overflow-auto border border-gray-200 rounded select-none"
          style={{ cursor: "crosshair" }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={(e) => void onMouseUp(e)}
        >
          <canvas ref={canvasRef} className="block" />
          {rect && (
            <div
              className="absolute border-2 border-blue-500 border-dashed bg-blue-500/10 pointer-events-none"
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

      {/* Results panel */}
      <div className="w-80 flex flex-col gap-3 overflow-y-auto">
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
        {loading && (
          <div className="text-sm text-blue-600 animate-pulse">Extracting text...</div>
        )}
        {snips.length > 0 && (
          <button
            onClick={() => setSnips([])}
            className="text-xs text-gray-400 underline self-end"
          >
            Clear all
          </button>
        )}
        {snips.map((s) => (
          <div key={s.id} className="border border-gray-200 rounded p-3 text-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-gray-400">Page {s.page_number}</span>
              <span
                className={`text-xs px-2 py-0.5 rounded ${
                  s.method === "ocr"
                    ? "bg-orange-100 text-orange-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                {s.method === "ocr" ? "OCR" : "PDF Text"}
              </span>
            </div>
            <textarea
              className="w-full text-xs text-gray-700 border-none resize-none outline-none"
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
              className="text-xs text-blue-500 underline mt-1"
            >
              Copy
            </button>
          </div>
        ))}
        {snips.length === 0 && !loading && (
          <p className="text-gray-400 text-xs">
            Draw a rectangle on the PDF to extract text.
          </p>
        )}
      </div>
    </div>
  );
}
