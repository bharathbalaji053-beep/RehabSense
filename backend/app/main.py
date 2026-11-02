from contextlib import asynccontextmanager
from pathlib import Path
import csv
import io
import sqlite3
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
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
          mode TEXT NOT NULL,
          exercise_name TEXT NOT NULL DEFAULT 'Unspecified exercise'
        )
        """)
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(sessions)").fetchall()}
        if "exercise_name" not in columns:
            conn.execute("ALTER TABLE sessions ADD COLUMN exercise_name TEXT NOT NULL DEFAULT 'Unspecified exercise'")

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
    exercise_name: str = Field(default="Unspecified exercise", min_length=1, max_length=100)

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
          average_flexion, average_wrist_angle, mode, exercise_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (payload.started_at, payload.ended_at, payload.duration_seconds,
              payload.repetitions, payload.average_flexion, payload.average_wrist_angle,
              payload.mode, payload.exercise_name))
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
               "average_flexion", "average_wrist_angle", "mode", "exercise_name"]
    writer = csv.DictWriter(output, fieldnames=columns)
    writer.writeheader()
    writer.writerows(dict(row) for row in rows)
    output.seek(0)
    return StreamingResponse(iter([output.getvalue()]), media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=rehabsense_sessions.csv"})


@app.get("/api/sessions/export.pdf")
def export_sessions_pdf():
    """Download the saved session history as a printable PDF table."""
    with connect_db() as conn:
        rows = conn.execute("SELECT * FROM sessions ORDER BY id DESC").fetchall()

    output = io.BytesIO()
    doc = SimpleDocTemplate(
        output,
        pagesize=landscape(A4),
        rightMargin=12 * mm,
        leftMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title="RehabSense Session History",
        author="RehabSense",
    )
    styles = getSampleStyleSheet()
    story = [
        Paragraph("RehabSense — Session History", styles["Title"]),
        Paragraph("Finger and wrist rehabilitation session records", styles["Normal"]),
        Spacer(1, 6 * mm),
    ]

    table_data = [[
        "Session ID", "Exercise", "Started at", "Duration", "Reps",
        "Avg. finger flexion", "Avg. wrist angle", "Mode"
    ]]
    for row in rows:
        duration = int(row["duration_seconds"] or 0)
        started = str(row["started_at"] or "")
        # Keep the table readable even if a timestamp is long.
        if "T" in started:
            started = started.replace("T", " ").split(".")[0]
        table_data.append([
            f"RS-{int(row['id']):04d}",
            str(row["exercise_name"] or "Unspecified exercise"),
            started,
            f"{duration // 60:02d}:{duration % 60:02d}",
            str(row["repetitions"]),
            f"{float(row['average_flexion']):.1f} deg",
            f"{float(row['average_wrist_angle']):.1f} deg",
            str(row["mode"] or "demo").upper(),
        ])

    if len(table_data) == 1:
        story.append(Paragraph("No sessions have been saved yet.", styles["Normal"]))
    else:
        table = Table(
            table_data,
            colWidths=[20*mm, 39*mm, 39*mm, 19*mm, 13*mm, 29*mm, 28*mm, 16*mm],
            repeatRows=1,
            hAlign="LEFT",
        )
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#173447")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("LEADING", (0, 0), (-1, -1), 9),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#cbd5dc")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#eef4f6")]),
        ]))
        story.append(table)

    story.append(Spacer(1, 5 * mm))
    story.append(Paragraph(f"Total saved sessions: {len(rows)}", styles["Normal"]))
    doc.build(story)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=rehabsense_session_history.pdf"},
    )
