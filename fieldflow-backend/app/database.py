from sqlalchemy import create_engine, make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings

url = make_url(settings.database_url)
if url.host == "localhost":
    url = url.set(host="127.0.0.1")  # Windows tries "localhost" as IPv6 first, which can cost two seconds per connection
# One page asks for several things at once, so keep enough connections open instead of opening new ones each time.
engine = create_engine(url, pool_pre_ping=True, **({"pool_size": 15} if url.get_backend_name() == "postgresql" else {}))
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
