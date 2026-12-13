# API examples

## Register
```bash
curl -X POST http://localhost:8000/api/auth/register -H "Content-Type: application/json" -d "{\"name\":\"Test Patient\",\"email\":\"patient@example.com\",\"password\":\"ChangeMe123\",\"role\":\"patient\"}"
```

## Send a sensor reading
```bash
curl -X POST http://localhost:8000/api/sensor/readings -H "Content-Type: application/json" -d "{\"device_id\":\"rehabsense-esp32-01\",\"flex_angle\":42.5,\"wrist_angle\":18.2,\"flex_adc\":2200,\"ax\":0.1,\"ay\":0.2,\"az\":9.7,\"gx\":0,\"gy\":0,\"gz\":0,\"reps\":3}"
```
This example is for API testing only. It is not inserted automatically into the app.
