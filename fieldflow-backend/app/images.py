"""Checking uploaded photos and sending them back. Used for job photos and technician profiles."""
from fastapi import HTTPException, Response, UploadFile, status

MAX_BYTES = 5 * 1024 * 1024


def image_type(data: bytes) -> str | None:
    """Look at the file itself; the name and type sent by the browser can't be trusted."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def read_image(file: UploadFile) -> tuple[str, bytes]:
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Each photo must be under 5 MB")
    content_type = image_type(data)
    if not content_type:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Photos must be JPEG, PNG or WebP")
    return content_type, data


def image_response(content_type: str, data: bytes) -> Response:
    return Response(data, media_type=content_type,
                    headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"})
