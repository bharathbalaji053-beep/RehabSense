import os, io, math
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import declarative_base, sessionmaker, Session, relationship
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from dotenv import load_dotenv

load_dotenv()
SECRET_KEY=os.getenv("SECRET_KEY","development-only-change-me")
ALGORITHM="HS256"
TOKEN_MINUTES=int(os.getenv("ACCESS_TOKEN_MINUTES","720"))
DATABASE_URL=os.getenv("DATABASE_URL","sqlite:///./rehabsense.db")
engine=create_engine(DATABASE_URL,connect_args={"check_same_thread":False} if DATABASE_URL.startswith("sqlite") else {})
SessionLocal=sessionmaker(autocommit=False,autoflush=False,bind=engine)
Base=declarative_base()
pwd=CryptContext(schemes=["bcrypt"],deprecated="auto")
oauth2=OAuth2PasswordBearer(tokenUrl="/api/auth/login")

class User(Base):
 __tablename__="users"
 id=Column(Integer,primary_key=True,index=True); name=Column(String(120)); email=Column(String(180),unique=True,index=True); password_hash=Column(String(255)); role=Column(String(20),default="patient"); patient_code=Column(String(30),unique=True,nullable=True); phone=Column(String(40),default="")
 sessions=relationship("RehabSession",back_populates="user")
class SensorReading(Base):
 __tablename__="sensor_readings"
 id=Column(Integer,primary_key=True); device_id=Column(String(80),index=True); flex_angle=Column(Float); wrist_angle=Column(Float); flex_adc=Column(Integer); ax=Column(Float); ay=Column(Float); az=Column(Float); gx=Column(Float); gy=Column(Float); gz=Column(Float); reps=Column(Integer,default=0); quality=Column(Float,default=0); received_at=Column(DateTime,default=lambda:datetime.now(timezone.utc))
class RehabSession(Base):
 __tablename__="sessions"
 id=Column(Integer,primary_key=True); user_id=Column(Integer,ForeignKey("users.id")); exercise_id=Column(String(80)); exercise_name=Column(String(120)); duration_seconds=Column(Integer); reps=Column(Integer); average_quality=Column(Float); max_rom=Column(Float); created_at=Column(DateTime,default=lambda:datetime.now(timezone.utc))
 user=relationship("User",back_populates="sessions")
Base.metadata.create_all(bind=engine)

EXERCISES=[
 {"id": "finger-flexion", "name": "Finger Flexion", "region": "Fingers", "description": "Practice controlled finger closing and opening movements.", "target_rom": 90, "sets": 3, "reps": 10, "icon": "hand"},
 {"id": "finger-extension", "name": "Finger Extension", "region": "Fingers", "description": "Practice extending and relaxing the fingers.", "target_rom": 70, "sets": 3, "reps": 10, "icon": "hand"},
 {"id": "wrist-rotation", "name": "Wrist Rotation", "region": "Wrist", "description": "Explore comfortable wrist rotation with steady movement.", "target_rom": 60, "sets": 2, "reps": 8, "icon": "rotate"},
 {"id": "grip-strength", "name": "Grip Strength", "region": "Hand", "description": "Practice gentle grip and release using a soft therapy object.", "target_rom": 60, "sets": 3, "reps": 10, "icon": "activity"},
 {"id": "wrist-flexion", "name": "Wrist Flexion", "region": "Wrist", "description": "Move the wrist forward within a comfortable range.", "target_rom": 45, "sets": 2, "reps": 8, "icon": "rotate"},
 {"id": "wrist-extension", "name": "Wrist Extension", "region": "Wrist", "description": "Move the wrist backward with slow controlled motion.", "target_rom": 45, "sets": 2, "reps": 8, "icon": "rotate"},
 {"id": "finger-abduction", "name": "Finger Abduction", "region": "Fingers", "description": "Gently spread the fingers apart and return them together.", "target_rom": 35, "sets": 2, "reps": 10, "icon": "hand"},
 {"id": "finger-adduction", "name": "Finger Adduction", "region": "Fingers", "description": "Bring separated fingers together with controlled movement.", "target_rom": 35, "sets": 2, "reps": 10, "icon": "hand"},
 {"id": "thumb-opposition", "name": "Thumb Opposition", "region": "Thumb", "description": "Move the thumb toward each fingertip in sequence.", "target_rom": 50, "sets": 2, "reps": 8, "icon": "hand"},
 {"id": "wrist-radial-ulnar", "name": "Radial & Ulnar Deviation", "region": "Wrist", "description": "Move the wrist gently side to side without forcing the range.", "target_rom": 35, "sets": 2, "reps": 8, "icon": "rotate"},
]
def db_dep():
 db=SessionLocal()
 try: yield db
 finally: db.close()
class RegisterIn(BaseModel):
 name:str=Field(min_length=2,max_length=120); email:EmailStr; password:str=Field(min_length=8,max_length=128); role:str="patient"
class LoginIn(BaseModel):
 email:EmailStr; password:str
class ProfileIn(BaseModel):
 phone:str=""; patient_code:str=""
class ReadingIn(BaseModel):
 device_id:str="rehabsense-esp32"; flex_angle:float=Field(ge=0,le=180); wrist_angle:float=Field(ge=0,le=180); flex_adc:int=0
 ax:float=0; ay:float=0; az:float=0; gx:float=0; gy:float=0; gz:float=0
 reps:int=0
class SessionIn(BaseModel):
 exercise_id:str; duration_seconds:int=Field(ge=1,le=86400); reps:int=Field(ge=0,le=10000); average_quality:float=Field(ge=0,le=100); max_rom:float=Field(ge=0,le=180)
def token_for(user):
 return jwt.encode({"sub":str(user.id),"exp":datetime.now(timezone.utc)+timedelta(minutes=TOKEN_MINUTES)},SECRET_KEY,algorithm=ALGORITHM)
def user_dep(token:str=Depends(oauth2),db:Session=Depends(db_dep)):
 try: uid=int(jwt.decode(token,SECRET_KEY,algorithms=[ALGORITHM])["sub"])
 except (JWTError,ValueError): raise HTTPException(401,"Invalid or expired access token")
 user=db.query(User).filter(User.id==uid).first()
 if not user: raise HTTPException(401,"Account not found")
 return user
def user_json(u): return {"id":u.id,"name":u.name,"email":u.email,"role":u.role,"patient_code":u.patient_code}
app=FastAPI(title="RehabSense API",version="1.0.0",description="Hand and wrist movement monitoring")
origins=os.getenv("CORS_ORIGINS","http://localhost:5173").split(",")
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=True,allow_methods=["*"],allow_headers=["*"])
@app.get("/")
def root(): return {"service":"RehabSense API","status":"online","docs":"/docs"}
@app.get("/api/health")
def health(): return {"status":"ok","database":"configured"}
@app.post("/api/auth/register")
def register(payload:RegisterIn,db:Session=Depends(db_dep)):
 if payload.role not in ("patient","doctor"): raise HTTPException(400,"Role must be patient or doctor")
 if db.query(User).filter(User.email==payload.email.lower()).first(): raise HTTPException(409,"Email already registered")
 code=f"RS-{datetime.now().strftime('%y%m')}-{db.query(User).count()+1:04d}" if payload.role=="patient" else None
 user=User(name=payload.name.strip(),email=payload.email.lower(),password_hash=pwd.hash(payload.password),role=payload.role,patient_code=code)
 db.add(user);db.commit();db.refresh(user)
 return {"access_token":token_for(user),"token_type":"bearer","user":user_json(user)}
@app.post("/api/auth/login")
def login(payload:LoginIn,db:Session=Depends(db_dep)):
 user=db.query(User).filter(User.email==payload.email.lower()).first()
 if not user or not pwd.verify(payload.password,user.password_hash): raise HTTPException(401,"Incorrect email or password")
 return {"access_token":token_for(user),"token_type":"bearer","user":user_json(user)}
@app.get("/api/auth/me")
def me(user:User=Depends(user_dep)): return user_json(user)
@app.get("/api/profile")
def profile(user:User=Depends(user_dep)): return {"name":user.name,"email":user.email,"phone":user.phone,"patient_code":user.patient_code}
@app.put("/api/profile")
def update_profile(payload:ProfileIn,user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 user.phone=payload.phone
 if payload.patient_code and user.role=="patient": user.patient_code=payload.patient_code[:30]
 db.commit();return {"ok":True}
@app.get("/api/exercises")
def exercises(): return EXERCISES
@app.post("/api/sensor/readings")
def ingest(payload:ReadingIn,db:Session=Depends(db_dep)):
 quality=max(0,min(100,100-abs(payload.flex_angle-75)*0.35-abs(payload.wrist_angle-30)*0.2))
 row=SensorReading(**payload.model_dump(),quality=quality,received_at=datetime.now(timezone.utc))
 db.add(row);db.commit();db.refresh(row)
 return {"ok":True,"reading_id":row.id,"quality":quality}
@app.get("/api/sensor/latest")
def latest(db:Session=Depends(db_dep)):
 row=db.query(SensorReading).order_by(SensorReading.id.desc()).first()
 if not row:return {"connected":False,"reading":None}
 stamp=row.received_at
 if stamp.tzinfo is None: stamp=stamp.replace(tzinfo=timezone.utc)
 if (datetime.now(timezone.utc)-stamp).total_seconds()>10:
  return {"connected":False,"reading":None}
 return {"connected":True,"reading":{"flex_angle":row.flex_angle,"wrist_angle":row.wrist_angle,"reps":row.reps,"quality":row.quality,"received_at":row.received_at.isoformat(),"device_id":row.device_id}}
@app.post("/api/sessions")
def create_session(payload:SessionIn,user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 ex=next((x for x in EXERCISES if x["id"]==payload.exercise_id),None)
 if not ex: raise HTTPException(404,"Exercise not found")
 row=RehabSession(user_id=user.id,exercise_id=payload.exercise_id,exercise_name=ex["name"],**payload.model_dump(exclude={"exercise_id"}))
 db.add(row);db.commit();db.refresh(row)
 return session_json(row)
def session_json(s):return {"id":s.id,"exercise_id":s.exercise_id,"exercise_name":s.exercise_name,"duration_seconds":s.duration_seconds,"reps":s.reps,"average_quality":round(s.average_quality,1),"max_rom":round(s.max_rom,1),"created_at":s.created_at.isoformat()}
@app.get("/api/sessions")
def list_sessions(user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 return [session_json(s) for s in db.query(RehabSession).filter(RehabSession.user_id==user.id).order_by(RehabSession.created_at.desc()).all()]
@app.get("/api/sessions/{session_id}/report")
def report(session_id:int,user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 s=db.query(RehabSession).filter(RehabSession.id==session_id,RehabSession.user_id==user.id).first()
 if not s:raise HTTPException(404,"Session not found")
 buf=io.BytesIO();c=canvas.Canvas(buf,pagesize=A4);w,h=A4
 c.setFillColorRGB(.04,.12,.19);c.rect(0,h-125,w,125,fill=1,stroke=0)
 c.setFillColorRGB(1,1,1);c.setFont("Helvetica-Bold",24);c.drawString(48,h-68,"RehabSense")
 c.setFont("Helvetica",10);c.drawString(48,h-88,"MOVE  ·  HEAL  ·  THRIVE")
 c.setFillColorRGB(.12,.2,.27);c.setFont("Helvetica-Bold",18);c.drawString(48,h-165,"Rehabilitation Session Report")
 c.setFont("Helvetica",11);y=h-205
 rows=[("Patient",user.name),("Patient reference",user.patient_code or "Not set"),("Exercise",s.exercise_name),("Date",s.created_at.strftime("%d %B %Y, %I:%M %p")),("Duration",f"{s.duration_seconds//60} min {s.duration_seconds%60} sec"),("Repetitions",str(s.reps)),("Average movement quality",f"{s.average_quality:.1f}%"),("Maximum recorded ROM",f"{s.max_rom:.1f} degrees")]
 for label,value in rows:
  c.setFillColorRGB(.48,.52,.54);c.drawString(50,y,label);c.setFillColorRGB(.1,.17,.22);c.setFont("Helvetica-Bold",11);c.drawString(245,y,str(value));c.setFont("Helvetica",11);y-=31
 c.setStrokeColorRGB(.9,.48,.36);c.line(48,y-8,w-48,y-8);c.setFillColorRGB(.45,.48,.5);c.setFont("Helvetica-Oblique",9)
 c.drawString(48,y-30,"Prototype report. Sensor-derived values are estimates and are not a diagnosis.")
 c.drawString(48,y-45,"Review results with a qualified rehabilitation professional.")
 c.showPage();c.save();buf.seek(0)
 return StreamingResponse(buf,media_type="application/pdf",headers={"Content-Disposition":f'attachment; filename="rehabsense-session-{s.id}.pdf"'})
@app.get("/api/analytics/summary")
def analytics(user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 rows=db.query(RehabSession).filter(RehabSession.user_id==user.id).all()
 return {"sessions":len(rows),"total_duration_seconds":sum(x.duration_seconds for x in rows),"average_quality":round(sum(x.average_quality for x in rows)/len(rows),1) if rows else 0,"average_reps":round(sum(x.reps for x in rows)/len(rows),1) if rows else 0}
@app.get("/api/doctor/patients")
def doctor_patients(user:User=Depends(user_dep),db:Session=Depends(db_dep)):
 if user.role!="doctor":raise HTTPException(403,"Doctor role required")
 patients=db.query(User).filter(User.role=="patient").all()
 return [{"id":p.id,"name":p.name,"email":p.email,"patient_code":p.patient_code,"sessions":db.query(RehabSession).filter(RehabSession.user_id==p.id).count()} for p in patients]
