"""Turn an uploaded PDF or EPUB into a library book directory. Runs in a worker process."""

from __future__ import annotations

import io
import logging
from pathlib import Path
from typing import TYPE_CHECKING

from .service import COVER_NAME

if TYPE_CHECKING:
    from PIL.Image import Image

    from deeptutor.reading.models import MaterialManifest

logger = logging.getLogger(__name__)

COVER_MAX_SIZE_PX = (480, 720)
COVER_JPEG_QUALITY = 85
COVER_RENDER_DPI = 110


def _save_cover(image: Image, root: Path) -> None:
    cover = image.convert("RGB")
    cover.thumbnail(COVER_MAX_SIZE_PX)
    cover.save(root / COVER_NAME, "JPEG", quality=COVER_JPEG_QUALITY)


def _first_page(book: Path) -> Image:
    from PIL import Image
    import pymupdf

    with pymupdf.open(book) as document:
        pixmap = document[0].get_pixmap(dpi=COVER_RENDER_DPI, alpha=False)
    return Image.open(io.BytesIO(pixmap.tobytes("png")))


def _save_uploaded_cover(path: Path, root: Path) -> None:
    from PIL import Image

    from deeptutor.reading.models import ReadingError

    try:
        with Image.open(path) as image:
            _save_cover(image, root)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ReadingError("The cover must be a PNG, JPEG or WebP image") from exc


def _save_first_page_cover(book: Path, root: Path) -> None:
    """A book without a drawable first page still belongs in the library."""
    try:
        _save_cover(_first_page(book), root)
    except Exception:  # noqa: BLE001 - PyMuPDF raises many types for odd files
        logger.warning("Could not draw a cover from %s", book.name, exc_info=True)


def ingest_book(
    source: Path, *, root: Path, filename: str, cover: Path | None = None
) -> MaterialManifest:
    from deeptutor.reading.store import ReadingStore

    root.mkdir(parents=True, exist_ok=True)
    if cover is not None:
        _save_uploaded_cover(cover, root)
    manifest = ReadingStore(root).ingest(source, filename=filename)
    if cover is None:
        _save_first_page_cover(source, root)
    return manifest
