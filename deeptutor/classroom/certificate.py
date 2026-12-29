"""Draw one certificate on the blank NHG template."""

from __future__ import annotations

from datetime import date
from pathlib import Path
from typing import Any

from deeptutor.core.errors import AccessError

ASSETS = Path(__file__).parent / "assets"
TEXT_WIDTH_PT = 640
DATE_WIDTH_PT = 180
NAME_COLOR = "1f2a24"
PROGRAM_COLOR = "037236"
DETAIL_COLOR = "3a453f"


def render_certificate(record: dict[str, Any]) -> bytes:
    try:
        import pymupdf
    except ImportError as exc:
        raise AccessError(503, "Certificate PDFs need the document parsing module") from exc

    bold = pymupdf.Font(fontfile=str(ASSETS / "BeVietnamPro-Bold.ttf"))
    regular = pymupdf.Font(fontfile=str(ASSETS / "BeVietnamPro-Regular.ttf"))
    with pymupdf.open(ASSETS / "certificate-template.pdf") as doc:
        page = doc[0]

        def write(text, font, size, color, x, y, max_width=TEXT_WIDTH_PT, anchor=0.5):
            """``anchor`` is where ``x`` sits in the text: 0.5 centre, 1 right end."""
            size = min(size, size * max_width / font.text_length(text, size))
            writer = pymupdf.TextWriter(page.rect)
            left = x - font.text_length(text, size) * anchor
            writer.append((left, y), text, font=font, fontsize=size)
            writer.write_text(page, color=pymupdf.sRGB_to_pdf(int(color, 16)))

        center = page.rect.width / 2
        level = f"Cấp độ: {record['level']} · " if record["level"] else ""
        issued = date.fromisoformat(record["issued_on"]).strftime("%d/%m/%Y")
        write(record["full_name"], bold, 46, NAME_COLOR, center, 287.6)
        write(record["program"], bold, 31, PROGRAM_COLOR, center, 390.8)
        issuer_line = f"{level}Đơn vị cấp: Nguyen Hoang Group"
        write(issuer_line, regular, 14.5, DETAIL_COLOR, center, 421.5)
        date_line = f"Ngày cấp / Issued {issued}"
        write(date_line, regular, 10.5, DETAIL_COLOR, 225, 504, DATE_WIDTH_PT)
        code_line = f"Mã tra cứu: {record['code']}"
        write(code_line, regular, 7.5, DETAIL_COLOR, 789, 558.4, anchor=1)
        doc.subset_fonts()
        return doc.tobytes(garbage=3, deflate=True)
