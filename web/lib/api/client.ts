// Typed client for the FastAPI backend. Types come from FastAPI's own API description:
//   python scripts/export_openapi.py web/lib/api/openapi.json && npm run api:types   (CI fails if they drift)
import createClient from "openapi-fetch";
import type { paths } from "./schema";

export const api = createClient<paths>({ baseUrl: "" });   // same origin: /api/* goes to FastAPI
