import logging
import mimetypes
import os
import pathlib
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from .config import get_settings
from .db import Base, SessionLocal, engine
from .outlets import ensure_schema
from .routes import admin, auth, public

try:  # one-time, safe upgrade: outlets tables + orders.outlet_id (never blocks the site if the database is asleep)
    ensure_schema(engine, SessionLocal, Base)
except Exception:  # noqa: BLE001
    logging.getLogger("latcha").exception("Outlet schema upgrade failed; will retry on next start")

_docs = get_settings().api_docs   # off on the live site: the full API map helps attackers more than anyone else
app = FastAPI(title="LATCHA", version="1.2.0", docs_url="/docs" if _docs else None, redoc_url="/redoc" if _docs else None,
              openapi_url="/openapi.json" if _docs else None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().origins,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def headers(request: Request, call_next):
    resp = await call_next(request)
    p = request.url.path
    if p.startswith("/api/admin") or p == "/api/me" or p.startswith("/api/customers"):
        resp.headers["Cache-Control"] = "no-store"          # never cache owner data
    elif p == "/api/outlets" and request.method == "GET":
        resp.headers["Cache-Control"] = "public, max-age=0, s-maxage=20"  # shared cache 20 s; browsers always re-check, so open/closed stays fresh
    elif p == "/api/menu" and request.method == "GET":
        # shared cache: fast menu even while Neon is waking up; edits show within ~1 minute
        resp.headers["Cache-Control"] = "public, s-maxage=60, stale-while-revalidate=300"
    elif request.method == "GET" and resp.status_code == 200 and resp.headers.get("content-type", "").startswith("text/html"):
        # the pages are the same for everyone until the next deploy (which starts a fresh cache): Vercel serves them
        # from the nearest edge, without waiting for this function; browsers still re-check every time
        resp.headers["Cache-Control"] = "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800"
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return resp


app.include_router(public)
app.include_router(auth)
app.include_router(admin)


@app.get("/api/health")
def health():
    with engine.connect() as c:  # also proves the database answers
        c.execute(text("select 1"))
    return {"ok": True}


# Missing from the server's own type list on Vercel: these went out as application/octet-stream.
for ext, kind in ((".webp", "image/webp"), (".woff2", "font/woff2"), (".webmanifest", "application/manifest+json")):
    mimetypes.add_type(kind, ext)

# The website. API routes above win; anything else is looked up in public/
# (on Vercel those files never reach this app: Vercel serves public/ itself, from its own network).
# Unknown paths reach the app and return a normal 404.
SITE = pathlib.Path(__file__).resolve().parents[1] / "public"
if SITE.is_dir():
    # relative "public" (from the project root) is the form Vercel's docs use; absolute is the fallback
    app.frontend("/", directory="public" if os.path.isdir("public") else SITE, fallback=None)
