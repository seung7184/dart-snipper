from pathlib import Path
import pdfplumber


def extract_region(
    pdf_path: Path,
    page_number: int,
    x0: float,
    y0: float,
    x1: float,
    y1: float,
) -> dict:
    """Extract text from a bounding box (percentages 0.0–1.0) on a PDF page."""
    with pdfplumber.open(pdf_path) as pdf:
        page = pdf.pages[page_number - 1]
        w, h = page.width, page.height
        bbox = (x0 * w, y0 * h, x1 * w, y1 * h)
        cropped = page.within_bbox(bbox)
        text = cropped.extract_text() or ""

    if text.strip():
        return {"text": text.strip(), "method": "pdfplumber", "page_number": page_number}

    # OCR fallback
    try:
        from pdf2image import convert_from_path
        import pytesseract

        images = convert_from_path(pdf_path, dpi=200, first_page=page_number, last_page=page_number)
        img = images[0]
        iw, ih = img.size
        crop_box = (int(x0 * iw), int(y0 * ih), int(x1 * iw), int(y1 * ih))
        cropped_img = img.crop(crop_box)
        ocr_text = pytesseract.image_to_string(cropped_img).strip()
        return {"text": ocr_text, "method": "ocr", "page_number": page_number}
    except ImportError:
        return {"error": "OCR_UNAVAILABLE", "text": "", "method": "ocr", "page_number": page_number}


def extract_page_text(pdf_path: Path, page_number: int) -> str:
    """Extract full text from a single page."""
    with pdfplumber.open(pdf_path) as pdf:
        page = pdf.pages[page_number - 1]
        return page.extract_text() or ""


def extract_all_text(pdf_path: Path) -> str:
    """Extract text from all pages concatenated."""
    with pdfplumber.open(pdf_path) as pdf:
        return "\n\n".join(p.extract_text() or "" for p in pdf.pages)


def extract_all_tables(pdf_path: Path) -> list[dict]:
    """Extract all tables from all pages. Returns list of table dicts."""
    results = []
    with pdfplumber.open(pdf_path) as pdf:
        for page_idx, page in enumerate(pdf.pages):
            tables = page.extract_tables()
            for table_idx, raw_table in enumerate(tables):
                if not raw_table or len(raw_table) == 0:
                    continue
                first_row = raw_table[0]
                all_strings = all(isinstance(c, str) for c in first_row if c is not None)
                has_no_numbers = not any(
                    isinstance(c, str) and c.replace(".", "").replace("-", "").isdigit()
                    for c in first_row
                    if c is not None
                )
                if all_strings and has_no_numbers:
                    headers = [str(c) if c is not None else "" for c in first_row]
                    rows = [
                        [str(cell) if cell is not None else "" for cell in row]
                        for row in raw_table[1:]
                    ]
                else:
                    headers = [f"Column {i + 1}" for i in range(len(first_row))]
                    rows = [
                        [str(cell) if cell is not None else "" for cell in row]
                        for row in raw_table
                    ]
                results.append({
                    "page_number": page_idx + 1,
                    "table_index": table_idx,
                    "headers": headers,
                    "rows": rows,
                })
    return results
