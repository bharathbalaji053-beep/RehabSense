# Hardware setup and calibration

## Wiring reference
| Module | ESP32 |
|---|---|
| MPU6050 SDA | GPIO 21 |
| MPU6050 SCL | GPIO 22 |
| MPU6050 GND | GND |
| MPU6050 VIN | 3V3 (confirm module specification) |
| Flex divider output | GPIO 34 |

A flex sensor is resistive. Use it in a voltage divider with a suitable fixed resistor. Measure the output voltage before connecting it. ESP32 ADC input must remain within the board's specified range.

## Calibration
1. Mount the sensor consistently on the finger.
2. Open Arduino Serial Monitor at 115200 baud.
3. Record ADC values with the finger in a comfortable straight position.
4. Record ADC values at a comfortable clinician-approved bend.
5. Update `FLEX_STRAIGHT_ADC` and `FLEX_BENT_ADC`.
6. Verify that flex angle increases in the expected direction.
7. Compare angle estimates with a goniometer at several positions.
8. Repeat after repositioning the sensor.

## Limitations
- Flex angle is a linear estimate; sensor response is not perfectly linear.
- MPU6050 accelerometer tilt is only a static inclination estimate. It is not full 3D wrist kinematics.
- Gyroscope values are transmitted but not fused into a stable orientation estimate.
- The simple repetition counter requires exercise-specific threshold and debounce tuning.
- The backend's quality score is a prototype heuristic, not a validated clinical metric.
