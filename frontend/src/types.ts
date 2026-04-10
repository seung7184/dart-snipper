export interface UploadedFile {
  filename: string;
  type: "pdf" | "excel";
  size_bytes: number;
}

export interface SnipResult {
  text: string;
  method: "pdfplumber" | "ocr";
  page_number: number;
}

export interface ExtractedTable {
  page_number: number;
  table_index: number;
  headers: string[];
  rows: string[][];
}

export interface TablesResponse {
  tables: ExtractedTable[];
  total_count: number;
}

export interface FieldValue {
  value: string;
  confidence: number;
}

export interface FormExtractionResult {
  document_type: string;
  confidence: number;
  fields: Record<string, FieldValue | FieldValue[]>;
}

export interface MatchResult {
  row_data: Record<string, string | number>;
  status: "MATCHED" | "UNMATCHED";
  matched_file: string | null;
}

export interface MatchResponse {
  results: MatchResult[];
  summary: {
    total: number;
    matched: number;
    unmatched: number;
    match_rate: number;
  };
}

export interface CitationBbox {
  found: boolean;
  page: number;
  bbox: { x0: number; y0: number; x1: number; y1: number } | null;
}

export interface QueryResponse {
  answer: string;
  source_quote: string;
  source_file: string;
  source_page: number;
  confidence: "high" | "medium" | "low";
  citation_bbox?: CitationBbox | null;
}

export interface ExcelColumnsResponse {
  columns: string[];
  preview_rows: (string | number)[][];
}
