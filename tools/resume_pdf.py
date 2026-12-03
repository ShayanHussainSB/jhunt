"""Markdown resume -> single-column, text-only PDF (ATS-safe).

Usage: python3 tools/resume_pdf.py resume.md resume.pdf [template]      (needs: pip install reportlab)

Templates live in tools/resume_templates.json, which the dashboard's live preview reads too, so both always match.
They differ in font, size, alignment, margins, colour and heading style. All are one column of real text with
embedded fonts, with no tables, images or text boxes, which is what ATS parsers read reliably.
Fonts other than Helvetica and Times are the common system fonts (Georgia, Arial, Verdana, Trebuchet MS, Tahoma);
where one is missing the PDF falls back to Helvetica, or Times for a serif, and says so.
Without a template argument it uses template.txt next to the resume, then the master resume's (data/master/template.txt), then classic.

Markdown it understands (anything else is a plain paragraph):
  # Name            lines before the first "##" are the header (title, then contact lines)
  ## SECTION        ### Role        #### Sub-heading
  *italic line*     - bullet        **bold** inline
"""
import html
import json
import os
import re
import sys

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "resume_templates.json"), encoding="utf-8") as f:
    TEMPLATES = json.load(f)
LEAD = 1.32  # line height as a multiple of font size

BUILTIN = {"Helvetica": ("Helvetica", "Helvetica-Bold", "Helvetica-Oblique"), "Times": ("Times-Roman", "Times-Bold", "Times-Italic")}
SYSTEM = {  # family -> regular, bold, italic file names
    "Georgia": ("Georgia.ttf", "Georgia Bold.ttf", "Georgia Italic.ttf"),
    "Arial": ("Arial.ttf", "Arial Bold.ttf", "Arial Italic.ttf"),
    "Verdana": ("Verdana.ttf", "Verdana Bold.ttf", "Verdana Italic.ttf"),
    "Trebuchet": ("Trebuchet MS.ttf", "Trebuchet MS Bold.ttf", "Trebuchet MS Italic.ttf"),
    "Tahoma": ("Tahoma.ttf", "Tahoma Bold.ttf", "Tahoma.ttf"),
}
SERIF = {"Georgia", "Times"}
FONT_DIRS = ["/System/Library/Fonts/Supplemental", "/Library/Fonts", os.path.expanduser("~/Library/Fonts"),
             "/usr/share/fonts/truetype/msttcorefonts", "/usr/share/fonts/TTF", "C:/Windows/Fonts"]


def fonts(family):
    """(regular, bold, italic) font names, registering a system TrueType family the first time it is used."""
    if family in BUILTIN:
        return BUILTIN[family]
    names = tuple(f"{family}-{k}" for k in ("R", "B", "I"))
    if names[0] in pdfmetrics.getRegisteredFontNames():
        return names
    paths = [next((os.path.join(d, f) for d in FONT_DIRS if os.path.exists(os.path.join(d, f))), None) for f in SYSTEM.get(family, ())]
    if len(paths) != 3 or not all(paths):
        fallback = "Times" if family in SERIF else "Helvetica"
        print(f"note: {family} is not installed here, so this PDF uses {fallback}", file=sys.stderr)
        return BUILTIN[fallback]
    for name, p in zip(names, paths):
        pdfmetrics.registerFont(TTFont(name, p))  # embedded as a subset with a Unicode map, so the text stays extractable
    pdfmetrics.registerFontFamily(family, normal=names[0], bold=names[1], italic=names[2], boldItalic=names[1])
    return names


def title_case(text):
    small = {"and", "or", "of", "the", "for", "to", "in", "a", "an", "on", "at", "by", "with"}
    words = text.lower().split(" ")
    return " ".join(w if i and w in small else w[:1].upper() + w[1:] for i, w in enumerate(words))


def styles(t):
    regular, bold, italic = fonts(t["font"])
    s, al = t["size"], 1 if t["align"] == "center" else 0

    def S(name, font=regular, size=s, **kw):
        return ParagraphStyle(name, fontName=font, fontSize=size, leading=round(size * LEAD, 2), **kw)

    return dict(
        name=S("name", bold, t["name"], alignment=al, textColor=HexColor(t.get("namecolor", "#000000"))),
        title=S("title", size=s + 1, alignment=al),
        contact=S("contact", size=s - 0.5, alignment=al),
        h=S("h", bold, s + 1 + t.get("hsize", 0), spaceBefore=0 if t["heading"] == "above" else t.get("gap", 7),
            textColor=HexColor(t["color"]), alignment=1 if t["heading"] == "center" else 0),
        role=S("role", bold, s + 0.5, spaceBefore=4),
        sub=S("sub", bold, spaceBefore=3),
        body=S("body"),
        meta=S("meta", italic),
        bul=S("bul", leftIndent=11, bulletIndent=2),
    )


def heading(t, st, text):
    """The section heading and its line, in the template's style."""
    text = title_case(text) if t.get("case") == "title" else text
    rule, color = HexColor(t.get("rulecolor", t["color"])), HexColor(t["color"])
    p = Paragraph(inline(text), st["h"])
    style = t["heading"]
    if style == "above":
        return [HRFlowable(width="100%", thickness=0.6, color=rule, spaceBefore=t.get("gap", 7), spaceAfter=4), p, Spacer(1, 2)]
    if style == "thick":
        return [p, HRFlowable(width="100%", thickness=1.6, color=color, spaceBefore=1, spaceAfter=4)]
    if style == "center":
        return [p, HRFlowable(width="14%", thickness=0.8, color=rule, hAlign="CENTER", spaceBefore=2, spaceAfter=4)]
    if style == "plain":
        return [p, Spacer(1, 3)]
    return [p, HRFlowable(width="100%", thickness=0.6, color=rule, spaceBefore=1, spaceAfter=3)]  # "rule"


def inline(text):
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", html.escape(text, quote=False))


def pick_template(md_path, arg=None):
    data = os.environ.get("JOBHUNT_DATA") or os.path.join(os.path.dirname(HERE), "data")
    for name in [arg, *(open(f).read().strip() for f in (os.path.join(os.path.dirname(os.path.abspath(md_path)), "template.txt"),
                                                          os.path.join(data, "master", "template.txt")) if os.path.exists(f))]:
        if name in TEMPLATES:
            return name
    return "classic"


def build(md_path, pdf_path, template="classic"):
    t = TEMPLATES[template]
    st = styles(t)
    story, name, in_header, header_lines = [], "Resume", True, 0
    for raw in open(md_path, encoding="utf-8"):
        line = raw.strip()
        if not line:
            continue
        if line.startswith("# "):
            name = line[2:]
            story.append(Paragraph(inline(name), st["name"]))
        elif line.startswith("## "):
            if in_header and t.get("headrule"):
                story.append(HRFlowable(width="100%", thickness=0.8, color=HexColor(t.get("rulecolor", t["color"])), spaceBefore=5, spaceAfter=1))
            in_header = False
            story.extend(heading(t, st, line[3:]))
        elif line.startswith("#### "):
            story.append(Paragraph(inline(line[5:]), st["sub"]))
        elif line.startswith("### "):
            story.append(Paragraph(inline(line[4:]), st["role"]))
        elif line.startswith("- "):
            story.append(Paragraph(inline(line[2:]), st["bul"], bulletText=t.get("bullet", "•")))
        elif in_header:
            story.append(Paragraph(inline(line), st["title"] if header_lines == 0 else st["contact"]))
            header_lines += 1
        elif re.fullmatch(r"\*[^*].*\*", line):
            story.append(Paragraph(inline(line[1:-1]), st["meta"]))
        else:
            story.append(Paragraph(inline(line), st["body"]))

    doc = SimpleDocTemplate(pdf_path, pagesize=A4, leftMargin=t["side"] * mm, rightMargin=t["side"] * mm,
                            topMargin=t["top"] * mm, bottomMargin=t["top"] * mm, title=f"{name} - Resume", author=name)
    doc.build(story)
    return doc.page


if __name__ == "__main__":
    template = pick_template(sys.argv[1], sys.argv[3] if len(sys.argv) > 3 else None)
    pages = build(sys.argv[1], sys.argv[2], template)
    print(f"{sys.argv[2]}: {pages} page(s), {template} template")
    if pages > 2:
        sys.exit("FAIL: resume is longer than 2 pages - cut content and rebuild")
