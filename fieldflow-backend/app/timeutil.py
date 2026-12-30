from datetime import datetime, timezone


def utcnow() -> datetime:
    """Timezone-aware 'now' (replaces the deprecated datetime.utcnow)."""
    return datetime.now(timezone.utc)


def as_utc(dt: datetime) -> datetime:
    """SQLite returns naive datetimes; Postgres returns aware ones. Normalise to aware UTC."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
