#include <Arduino.h>
#include "gesture.h"

// Example pinout for ESP32 Dev Module (classic ESP32), Arduino-ESP32 3.x.
#if !defined(CONFIG_IDF_TARGET_ESP32)
#error "This wiring is for classic ESP32 Dev Module. Map GPIOs for the actual board first."
#endif
constexpr uint8_t leftPin = 32;
constexpr uint8_t rightPin = 33;

constexpr uint8_t detectedLevel = LOW;

constexpr uint32_t heartbeatMs = 200;
uint32_t lastReportAt = 0;

// Connect three normally open switches to ground. Emit once per press.
struct Button {
  uint8_t pin;
  char code;
  bool raw;
  bool down;
  uint32_t since;
  bool update(uint32_t now) {
    const bool sample = digitalRead(pin) == LOW;
    if (raw != sample) {
      raw = sample;
      since = now;
    }
    if (down == raw || now - since < 35) return false;
    down = raw;
    return down;
  }
};
Button buttons[] = {{25, 'L', false, false, 0}, {26, 'C', false, false, 0}, {27, 'R', false, false, 0}};
uint32_t keySequence = 0;

void setup() {
  Serial.begin(115200);
  for (auto &button : buttons) pinMode(button.pin, INPUT_PULLUP);
  Serial.println("GZK1,0,BOOT");
  pinMode(leftPin, INPUT_PULLUP);
  pinMode(rightPin, INPUT_PULLUP);

}

void loop() {
  const uint32_t now = millis();
  static Gesture gesture(now);
  for (auto &button : buttons) {
    if (button.update(now)) {
      Serial.printf("GZK1,%lu,%c\n", static_cast<unsigned long>(++keySequence), button.code);
    }
  }

  const char before = gesture.zone;
  const bool accepted = gesture.update(digitalRead(leftPin) == detectedLevel,
                                       digitalRead(rightPin) == detectedLevel, now);
  if (accepted || before != gesture.zone || now - lastReportAt >= heartbeatMs) {
    Serial.printf("GZ1,%lu,%c,%c\n", static_cast<unsigned long>(gesture.sequence),
                  gesture.zone, gesture.target);
    lastReportAt = now;
  }
  delay(5);
}
