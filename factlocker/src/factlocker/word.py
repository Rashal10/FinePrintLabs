"""Plain text from a Word file (.docx), using only the standard library."""

import base64
import io
import re
import zipfile
from xml.etree import ElementTree

_W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
_LIMIT = 30_000_000  # unpacked size; a normal contract is far below this


def docx_text(data: bytes) -> str:
    """Paragraphs in order, one per line. Deleted tracked changes are left out. Raises ValueError if it can't be read."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            if z.getinfo("word/document.xml").file_size > _LIMIT:
                raise ValueError("This Word file is too big.")
            raw = z.read("word/document.xml")
        if b"<!DOCTYPE" in raw[:2000]:
            raise ValueError("This Word file could not be opened.")
        root = ElementTree.fromstring(raw)
    except (KeyError, zipfile.BadZipFile, ElementTree.ParseError, RuntimeError, NotImplementedError):
        raise ValueError("This Word file could not be opened. Try saving it as a PDF.") from None
    lines = []
    for paragraph in root.iter(_W + "p"):
        parts = []
        for node in paragraph.iter():
            if node.tag == _W + "t":
                parts.append(node.text or "")
            elif node.tag == _W + "tab":
                parts.append(" ")
            elif node.tag in (_W + "br", _W + "cr"):
                parts.append("\n")
        lines.append("".join(parts).strip())
    return re.sub(r"\n{3,}", "\n\n", "\n\n".join(lines)).strip()


def docx_from_base64(data: str) -> str:
    return docx_text(base64.b64decode(data))
