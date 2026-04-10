const BASE = import.meta.env.VITE_API_BASE ?? "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${BASE}${path}`, init);
  if (!resp.ok) {
    const body = await resp.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail ?? `HTTP ${resp.status}`);
  }
  return resp.json() as Promise<T>;
}

export async function listFiles() {
  return request<import("../types").UploadedFile[]>("/files");
}

export async function uploadFile(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return request<import("../types").UploadedFile>("/upload", { method: "POST", body: fd });
}

export async function deleteFile(filename: string) {
  return request<{ deleted: string }>(`/files/${encodeURIComponent(filename)}`, { method: "DELETE" });
}

export async function extractRegion(payload: {
  filename: string;
  page_number: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}) {
  return request<import("../types").SnipResult>("/extract/region", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function extractPageText(filename: string, page_number: number) {
  return request<{ text: string; page_number: number }>("/extract/page-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, page_number }),
  });
}

export async function extractTables(filename: string) {
  return request<import("../types").TablesResponse>("/extract/tables", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function exportTables(filename: string, selected_table_indices: number[]) {
  const resp = await fetch(`${BASE}/export/tables`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, selected_table_indices }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function extractFields(filename: string, document_type: string) {
  return request<import("../types").FormExtractionResult>("/extract/fields", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, document_type }),
  });
}

export async function exportFields(
  fields: Record<string, import("../types").FieldValue | import("../types").FieldValue[]>,
  output_filename: string,
) {
  const resp = await fetch(`${BASE}/export/fields`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields, output_filename }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function getExcelColumns(filename: string) {
  return request<import("../types").ExcelColumnsResponse>(
    `/files/excel-columns?filename=${encodeURIComponent(filename)}`,
  );
}

export async function runMatch(payload: {
  excel_file: string;
  pdf_files: string[];
  match_column: string;
  tolerance: number;
  match_type: "exact" | "contains" | "numeric";
}) {
  return request<import("../types").MatchResponse>("/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function exportMatch(results: import("../types").MatchResult[], output_filename: string) {
  const resp = await fetch(`${BASE}/export/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ results, output_filename }),
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.blob();
}

export async function queryDocuments(pdf_files: string[], question: string) {
  return request<import("../types").QueryResponse>("/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pdf_files, question }),
  });
}

export async function fetchRawFile(filename: string): Promise<ArrayBuffer> {
  const resp = await fetch(`${BASE}/files/${encodeURIComponent(filename)}/raw`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.arrayBuffer();
}

export async function runSumCheck(filename: string) {
  return request<import("../types").FinancialCheckResult>("/financial/sum-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function runCrossReference(filename: string) {
  return request<import("../types").FinancialCheckResult>("/financial/cross-reference", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename }),
  });
}

export async function runPriorYearCompare(current_file: string, prior_file: string) {
  return request<import("../types").PriorYearResult>("/financial/prior-year-compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ current_file, prior_file }),
  });
}

export async function findQuoteBbox(filename: string, page: number, quote: string) {
  return request<import("../types").CitationBbox>("/find-quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, page, quote }),
  });
}

export async function getDisclosureChecklists() {
  return request<{ checklists: string[] }>("/disclosure/checklists");
}

export async function runDisclosureCheck(
  filename: string,
  checklist_name: string | null,
  custom_items: string[] | null,
) {
  return request<import("../types").DisclosureResult>("/disclosure/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, checklist_name, custom_items }),
  });
}

export async function getDashboardStats() {
  return request<import("../types").DashboardStats>("/dashboard/stats");
}
