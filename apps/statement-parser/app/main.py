"""PaisaRoll statement parser: internal FastAPI service.

The uploaded PDF is held in memory only. Nothing about a statement is logged or kept.
"""

from typing import Annotated

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import JSONResponse

app = FastAPI(
    title="PaisaRoll statement parser",
    version="0.1.0",
    description="Internal only. Reads a bank-statement PDF in memory; stores nothing.",
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/v1/parse")
async def parse(
    file: Annotated[UploadFile, File(description="The statement PDF.")],
    password: Annotated[str | None, Form(description="PDF password, if any.")] = None,
    today: Annotated[str | None, Form(description="YYYY-MM-DD, Asia/Kolkata.")] = None,
) -> JSONResponse:
    return JSONResponse(
        status_code=501,
        content={"code": "not_implemented", "message": "Parsing is not built yet."},
    )
