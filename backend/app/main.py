from contextlib import asynccontextmanager
from pathlib import Path
import csv
import io
import sqlite3
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

DB_PATH = Path(__file__).resolve().parent / "rehabsense.db"

def connect_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with connect_db() as conn:
        conn.execute("""
        CREATE TABLE IF NOT EXISTS sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL,
          repetitions INTEGER NOT NULL,
          average_flexion REAL NOT NULL,
          average_wrist_angle REAL NOT NULL,
          mode TEXT NOT NULL
        )
        """)

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(title="RehabSense API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)

class SessionCreate(BaseModel):
    started_at: str
    ended_at: str
    duration_seconds: int = Field(ge=0, le=86400)
    repetitions: int = Field(ge=0, le=100000)
    average_flexion: float = Field(ge=0, le=180)
    average_wrist_angle: float = Field(ge=-180, le=180)
    mode: str = Field(default="demo", pattern="^(demo|hardware)$")

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "RehabSense API", "database": "sqlite"}

@app.get("/api/sessions")
def list_sessions():
    with connect_db() as conn:
        rows = conn.execute("SELECT * FROM sessions ORDER BY id DESC LIMIT 100").fetchall()
    return [dict(row) for row in rows]

@app.post("/api/sessions", status_code=201)
def create_session(payload: SessionCreate):
    with connect_db() as conn:
        cur = conn.execute("""
          INSERT INTO sessions (started_at, ended_at, duration_seconds, repetitions,
          average_flexion, average_wrist_angle, mode) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (payload.started_at, payload.ended_at, payload.duration_seconds,
              payload.repetitions, payload.average_flexion, payload.average_wrist_angle,
              payload.mode))
        row = conn.execute("SELECT * FROM sessions WHERE id=?", (cur.lastrowid,)).fetchone()
    return dict(row)

@app.delete("/api/sessions/{session_id}", status_code=204)
def delete_session(session_id: int):
    with connect_db() as conn:
        cur = conn.execute("DELETE FROM sessions WHERE id=?", (session_id,))
    if cur.rowcount == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    return None

@app.get("/api/sessions/export.csv")
def export_csv():
    with connect_db() as conn:
        rows = conn.execute("SELECT * FROM sessions ORDER BY id DESC").fetchall()
    output = io.StringIO()
    columns = ["id", "started_at", "ended_at", "duration_seconds", "repetitions",
               "average_flexion", "average_wrist_angle", "mode"]
    writer = csv.DictWriter(output, fieldnames=columns)
    writer.writeheader()
    writer.writerows(dict(row) for row in rows)
    output.seek(0)
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=rehabsense_sessions.csv"})
