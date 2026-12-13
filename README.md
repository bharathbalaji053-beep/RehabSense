# RehabSense — Movement Intelligence Experience

A fresh full-stack rehabilitation monitoring starter built around the visual direction in the supplied reference image.

## Stack
- Frontend: React + TypeScript + Vite
- Backend: FastAPI + SQLite + SQLAlchemy
- Hardware: ESP32 + MPU6050 + one flex sensor
- Reports: PDF export via ReportLab
- Live updates: REST sensor ingestion with browser polling

## Important safety and scope notes
- ROM, repetition and movement-quality values are engineering estimates. Calibrate against a known reference and validate clinically before interpreting them.
- The dashboard starts in **Waiting for Hardware Connection** state. It does not invent live sensor readings; readings older than 10 seconds are treated as disconnected.
- Demo/sample data is not automatically inserted. The database starts empty.
- Doctor/patient roles are basic prototype roles; do not expose this deployment to the public without security review, HTTPS, rate limiting, password reset, audit logging and production secret management.

## 1. Requirements
- Windows 10/11
- Python 3.10+
- Node.js 20+
- USB cable and ESP32 board for hardware testing

## 2. Start the backend (Windows PowerShell)
```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API docs: http://localhost:8000/docs

## 3. Start the frontend (new PowerShell window)
```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```
Open the Vite URL shown in the terminal (normally http://localhost:5173).

## 4. Create the first account
Use **Create account** on the login screen. The first account can select Patient or Doctor for local academic testing. For a real clinic, role assignment must be controlled by an administrator.

## 5. Connect ESP32
1. Install Arduino IDE and the ESP32 board package.
2. Open `firmware/rehabsense_esp32.ino`.
3. Set Wi-Fi SSID/password and the backend host address.
4. Set the flex sensor ADC pin and MPU6050 I2C pins to match your wiring.
5. Upload to ESP32.
6. Calibrate the flex sensor using the documented straight/bent ADC values.
7. Open Live Monitoring. It will show Connected only after valid readings arrive.

### Hardware wiring baseline
- MPU6050 VIN -> 3V3 (check your breakout board voltage requirements)
- MPU6050 GND -> GND
- MPU6050 SDA -> GPIO 21
- MPU6050 SCL -> GPIO 22
- Flex sensor divider output -> GPIO 34
- Use a suitable fixed resistor in a voltage divider; do not connect a raw flex sensor directly to an ADC pin.
- Share ground. Confirm the ADC voltage never exceeds the ESP32 input limit.

## 6. Features included
- Patient/doctor registration and login (JWT)
- Patient profiles and doctor patient list
- Exercise library with ten finger, thumb, hand and wrist movement protocols
- Live sensor ingestion endpoint and live dashboard
- Flex sensor calibration configuration
- MPU6050 orientation estimate and flex-angle estimate
- Repetition counting with configurable threshold/debounce
- ROM target comparison and movement quality estimate
- Session save/history and per-session PDF report
- Progress analytics from saved sessions
- Hardware online/offline indicator
- Responsive dark navy / warm ivory / coral visual system

## 7. API endpoints
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET/PUT /api/profile`
- `GET /api/exercises`
- `POST /api/sensor/readings`
- `GET /api/sensor/latest`
- `POST /api/sessions`
- `GET /api/sessions`
- `GET /api/sessions/{id}/report`
- `GET /api/analytics/summary`
- `GET /api/doctor/patients`

The API uses bearer tokens. Sensor ingestion is intentionally separated from patient-facing endpoints for the prototype; add device authentication before production use.

## 8. Calibration
The firmware and backend accept:
- `flex_straight_adc`: ADC reading when finger is straight
- `flex_bent_adc`: ADC reading at a safely comfortable bend
- `flex_min_angle`: estimated angle at straight
- `flex_max_angle`: estimated angle at bent

The angle estimate is a linear mapping between calibrated points. Real flex sensor behaviour is nonlinear and differs by glove placement, so calibrate each device and validate the result with a goniometer.

## 9. Known next steps before real-world use
- Add secure device provisioning and per-device API keys.
- Add consent, audit trails, clinician approval and data retention controls.
- Validate sensor algorithms against reference measurements.
- Add HTTPS, managed database backups and deployment secrets.
- Add robust IMU fusion (e.g. complementary/Kalman filter) and exercise-specific movement segmentation.
- Review accessibility and clinical workflow with intended users.


## Visual update
The interface uses artwork crops from the supplied RehabSense reference board, warm cream panels, deep navy surfaces, coral-orange accents, Berkshire Swash display typography and Poppins interface typography. The typography is loaded from Google Fonts when an internet connection is available.
