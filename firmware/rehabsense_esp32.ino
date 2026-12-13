/*
 * RehabSense ESP32 firmware — prototype
 * MPU6050 I2C: SDA 21, SCL 22
 * Flex sensor voltage-divider output: GPIO 34 (ADC1)
 *
 * Install libraries: Adafruit MPU6050, Adafruit Unified Sensor, ArduinoJson.
 * Configure Wi-Fi, API_HOST, device ID and calibration values before upload.
 * Use a fixed resistor in series with the flex sensor; never exceed ESP32 ADC voltage.
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_MPU6050.h>
#include <Adafruit_Sensor.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* API_HOST = "http://192.168.1.10:8000"; // Use computer LAN IP, not localhost
const char* DEVICE_ID = "rehabsense-esp32-01";
const int FLEX_PIN = 34;

// Calibrate these using Serial Monitor for your own sensor/glove placement.
const int FLEX_STRAIGHT_ADC = 1800;
const int FLEX_BENT_ADC = 2800;
const float FLEX_MIN_ANGLE = 0.0;
const float FLEX_MAX_ANGLE = 90.0;
const unsigned long SEND_INTERVAL_MS = 250;

Adafruit_MPU6050 mpu;
unsigned long lastSend = 0;
bool mpuReady = false;
float previousAngle = 0;
bool inBentPhase = false;
int repetitions = 0;

float mapFloat(float x,float inMin,float inMax,float outMin,float outMax){
  if (inMax == inMin) return outMin;
  float v=(x-inMin)*(outMax-outMin)/(inMax-inMin)+outMin;
  return constrain(v,min(outMin,outMax),max(outMin,outMax));
}
void connectWiFi(){
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID,WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  unsigned long start=millis();
  while(WiFi.status()!=WL_CONNECTED && millis()-start<20000){delay(500);Serial.print(".");}
  Serial.println();
  if(WiFi.status()==WL_CONNECTED){Serial.print("IP: ");Serial.println(WiFi.localIP());}
}
void setup(){
  Serial.begin(115200);
  analogReadResolution(12);
  Wire.begin(21,22);
  mpuReady=mpu.begin();
  if(mpuReady){mpu.setAccelerometerRange(MPU6050_RANGE_4_G);mpu.setGyroRange(MPU6050_RANGE_500_DEG);mpu.setFilterBandwidth(MPU6050_BAND_21_HZ);}
  else Serial.println("WARNING: MPU6050 not detected; wrist angle will be unavailable.");
  connectWiFi();
}
void loop(){
  if(millis()-lastSend<SEND_INTERVAL_MS)return;
  lastSend=millis();
  int adc=analogRead(FLEX_PIN);
  float flexAngle=mapFloat(adc,FLEX_STRAIGHT_ADC,FLEX_BENT_ADC,FLEX_MIN_ANGLE,FLEX_MAX_ANGLE);
  float wristAngle=0,ax=0,ay=0,az=0,gx=0,gy=0,gz=0;
  if(mpuReady){
    sensors_event_t a,g,temp;mpu.getEvent(&a,&g,&temp);
    ax=a.acceleration.x;ay=a.acceleration.y;az=a.acceleration.z;
    gx=g.gyro.x;gy=g.gyro.y;gz=g.gyro.z;
    // Static tilt estimate from accelerometer. Dynamic motion needs sensor fusion.
    wristAngle=atan2(a.acceleration.x,sqrt(a.acceleration.y*a.acceleration.y+a.acceleration.z*a.acceleration.z))*180.0/PI;
    wristAngle=abs(wristAngle);
  }
  // Basic hysteresis rep counter. Tune threshold and debounce for the prescribed exercise.
  if(flexAngle>45 && !inBentPhase)inBentPhase=true;
  if(flexAngle<20 && inBentPhase){repetitions++;inBentPhase=false;}
  StaticJsonDocument<384> doc;
  doc["device_id"]=DEVICE_ID;doc["flex_angle"]=flexAngle;doc["wrist_angle"]=wristAngle;
  doc["flex_adc"]=adc;doc["ax"]=ax;doc["ay"]=ay;doc["az"]=az;doc["gx"]=gx;doc["gy"]=gy;doc["gz"]=gz;doc["reps"]=repetitions;
  String body;serializeJson(doc,body);
  if(WiFi.status()==WL_CONNECTED){
    HTTPClient http;http.begin(String(API_HOST)+"/api/sensor/readings");http.addHeader("Content-Type","application/json");
    int code=http.POST(body);Serial.printf("POST %d | ADC %d | Flex %.1f | Wrist %.1f | Reps %d\n",code,adc,flexAngle,wristAngle,repetitions);http.end();
  }else Serial.println("Wi-Fi offline; reading not sent.");
}
