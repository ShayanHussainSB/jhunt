"""Print the text of a PDF (a resume, or a LinkedIn profile saved as PDF), page by page.

    python3 tools/pdf_text.py <file.pdf>

A scanned PDF holds pictures of pages, not text, so it prints nothing. Needs pypdf (pip install -r requirements.txt).
"""
import sys

try:
    from pypdf import PdfReader
except ImportError:
    sys.exit("Reading a PDF needs pypdf. Install it with: pip install -r requirements.txt")

if len(sys.argv) != 2:
    sys.exit("Give one PDF file: python3 tools/pdf_text.py <file.pdf>")
try:
    pages = [page.extract_text() or "" for page in PdfReader(sys.argv[1]).pages]
except Exception as e:  # not a PDF, damaged, or password-protected
    sys.exit(f"Could not open that PDF: {e}")
print("\n\n".join(p.strip() for p in pages if p.strip()))
