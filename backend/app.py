from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request

from .dashboard import Dashboard, Sort, build_dashboard
from .usage_data import load_usage

DATA_PATH = Path(__file__).with_name("service-usage.json")


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.dataset = load_usage(DATA_PATH)
    yield


app = FastAPI(title="Service Usage API", lifespan=lifespan)


@app.get("/api/dashboard")
def dashboard(
    request: Request,
    service: str | None = None,
    start: date | None = None,
    end: date | None = None,
    sort: Sort = "error_rate",
) -> Dashboard:
    if start is not None and end is not None and start > end:
        raise HTTPException(status_code=422, detail="start must be on or before end")

    dataset = request.app.state.dataset
    if service is not None and not any(row.service == service for row in dataset.rows):
        raise HTTPException(status_code=404, detail=f"Unknown service: {service}")

    return build_dashboard(dataset, service, start, end, sort)
