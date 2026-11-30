"""Write FastAPI's API description (OpenAPI JSON) to a file, for the typed client in web/.
Uses a throw-away SQLite database, so it never touches Neon. Usage: python scripts/export_openapi.py <out.json>"""
import json, os, pathlib, sys, tempfile

os.environ["DATABASE_URL"] = f"sqlite:///{pathlib.Path(tempfile.mkdtemp()) / 'openapi.db'}"   # before the app is imported
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app.main import app  # noqa: E402

pathlib.Path(sys.argv[1]).write_text(json.dumps(app.openapi(), indent=1, sort_keys=True) + "\n", encoding="utf-8")
