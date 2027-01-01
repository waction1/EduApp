import asyncio
import json
import logging

import redis.asyncio as aioredis
from fastapi import APIRouter, FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import DataError

from .config import settings
from .db import SessionLocal, engine
from .deps import UNSAFE, user_from_token
from .routers import admin, assignments, auth, bank, chat, courses, insights, items, jobs, quizzes, uploads

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)

app = FastAPI(title="Danesh API", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(CORSMiddleware, allow_origins=settings.origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
                   allow_headers=["Content-Type", "X-CSRF-Token", "Authorization", "X-Client"])


def origin_allowed(origin: str | None) -> bool:
    return origin is None or origin in settings.origins


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method in UNSAFE:
        if not origin_allowed(request.headers.get("origin")):
            return JSONResponse({"detail": "مبدأ درخواست مجاز نیست"}, 403)
        limit = 6_000_000 if request.url.path == "/api/uploads" else 200_000
        length = request.headers.get("content-length") or "0"
        if not length.isascii() or not length.isdigit():
            return JSONResponse({"detail": "درخواست نامعتبر است"}, 400)
        if int(length) > limit:
            return JSONResponse({"detail": "حجم درخواست بیش از حد است"}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, error: RequestValidationError):
    fields = ", ".join(str(e["loc"][-1]) for e in error.errors())
    return JSONResponse({"detail": f"ورودی نامعتبر است: {fields}"}, 422)


@app.exception_handler(DataError)
async def unstorable(_: Request, __: DataError):
    """NUL bytes, NaN and friends pass type checks but PostgreSQL refuses them: a client error, not a crash."""
    return JSONResponse({"detail": "ورودی نویسه یا مقدار غیرمجاز دارد"}, 422)


api = APIRouter(prefix="/api")
for module in (auth, admin, courses, items, insights, jobs, uploads, assignments, quizzes, chat, bank):
    api.include_router(module.router)


@api.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(text("select 1"))
    return {"ok": True}


def ws_user_id(token: str) -> str | None:
    with SessionLocal() as db:
        user = user_from_token(db, token)
        return user.id if user else None


@api.websocket("/ws/events")
async def events(socket: WebSocket):
    """Web authenticates with the cookie (origin checked); mobile sends {"token": ...} first."""
    origin = socket.headers.get("origin")
    cookie = socket.cookies.get("access")
    await socket.accept()
    token = ""
    if cookie and origin in settings.origins:
        token = cookie
    else:
        try:
            token = str((await asyncio.wait_for(socket.receive_json(), 5)).get("token", ""))
        except (asyncio.TimeoutError, ValueError, AttributeError, WebSocketDisconnect):
            pass
    user_id = await asyncio.to_thread(ws_user_id, token) if token else None
    if not user_id:
        await socket.close(code=4401)
        return
    client = aioredis.Redis.from_url(settings.redis_url, decode_responses=True)
    pubsub = client.pubsub()
    await pubsub.subscribe(f"user:{user_id}")
    await socket.send_json({"ready": True})

    async def forward() -> None:
        async for message in pubsub.listen():
            if message["type"] == "message":
                await socket.send_json(json.loads(message["data"]))

    async def watch() -> None:
        while True:
            await socket.receive_text()

    tasks = [asyncio.create_task(forward()), asyncio.create_task(watch())]
    try:
        # access tokens live 15 minutes, so the socket does too; clients reconnect.
        await asyncio.wait(tasks, timeout=settings.access_minutes * 60, return_when=asyncio.FIRST_COMPLETED)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await pubsub.aclose()
        await client.aclose()


app.include_router(api)
