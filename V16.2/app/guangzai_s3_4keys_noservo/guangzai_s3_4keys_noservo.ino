// Guangzai ESP32-S3 controller without a servo.
//
// The two IR sensors only report which side a hand is on. There is no servo
// output. The host controls movement and return to center.

#include <Arduino.h>
#include <esp_system.h>
#include "press.h"

#if __has_include(<esp_arduino_version.h>)
#include <esp_arduino_version.h>
#endif

constexpr uint8_t kIrLeftPin = 4;
constexpr uint8_t kIrRightPin = 5;
constexpr uint8_t kPatPin = 7;
constexpr uint8_t kFeedPin = 15;
constexpr uint8_t kPlayPin = 16;
constexpr uint8_t kFocusPin = 17;

// Most blue reflective modules output LOW on detection.
constexpr bool kIrActiveLow = true;

constexpr uint32_t kIrAssertMs = 80;
constexpr uint32_t kIrReleaseMs = 140;
constexpr uint32_t kReportMs = 200;

struct DebouncedInput {
  uint8_t pin;
  bool raw;
  bool stable;
  uint32_t changedAt;
  uint16_t assertMs;
  uint16_t releaseMs;
};

struct MomentaryButton {
  uint8_t pin;
  const char* tap;
  const char* hold;
  Press state;
};

DebouncedInput irLeft{kIrLeftPin, false, false, 0, kIrAssertMs, kIrReleaseMs};
DebouncedInput irRight{kIrRightPin, false, false, 0, kIrAssertMs, kIrReleaseMs};
MomentaryButton buttons[] = {
    {kPatPin, "PAT", "HOLD_PAT", {}},
    {kFeedPin, "FEED", "HOLD_FEED", {}},
    {kPlayPin, "PLAY", "HOLD_PLAY", {}},
    {kFocusPin, "FOCUS", "HOLD_FOCUS", {}},
};

char zone = 'N';
char targetName = 'C';
char lastGestureDirection = 'N';
uint32_t bootId = 0;
uint32_t gestureSequence = 0;
uint32_t actionSequence = 0;
const char* lastAction = "-";
uint32_t lastReportAt = 0;
bool forceReport = true;

void beginInput(DebouncedInput& input) {
  pinMode(input.pin, INPUT_PULLUP);
  const bool detected = digitalRead(input.pin) == (kIrActiveLow ? LOW : HIGH);
  input.raw = detected;
  input.stable = detected;
  input.changedAt = millis();
}

bool readInput(DebouncedInput& input, uint32_t now) {
  const bool reading = digitalRead(input.pin) == (kIrActiveLow ? LOW : HIGH);
  if (reading != input.raw) {
    input.raw = reading;
    input.changedAt = now;
  }
  if (reading != input.stable && now - input.changedAt >= (reading ? input.assertMs : input.releaseMs)) {
    input.stable = reading;
  }
  return input.stable;
}

void beginButton(MomentaryButton& button, uint32_t now) {
  pinMode(button.pin, INPUT_PULLUP);
  button.state.begin(digitalRead(button.pin) == LOW, now);
}

const char* pollButton(MomentaryButton& button, uint32_t now) {
  switch (button.state.update(digitalRead(button.pin) == LOW, now)) {
    case Press::Short: return button.tap;
    case Press::Long: return button.hold;
    default: return nullptr;
  }
}

void report() {
  Serial.printf("GZ4,%08lX,%lu,%c,%c,%lu,%s\n",
                static_cast<unsigned long>(bootId),
                static_cast<unsigned long>(gestureSequence), zone, targetName,
                static_cast<unsigned long>(actionSequence), lastAction);
}

void setup() {
  Serial.begin(115200);
  delay(50);

  beginInput(irLeft);
  beginInput(irRight);
  const uint32_t now = millis();
  for (MomentaryButton& button : buttons) beginButton(button, now);

  lastReportAt = now;
  bootId = esp_random();
  if (bootId == 0) bootId = 1;
  Serial.printf("GZBOOT,4,%08lX\n", static_cast<unsigned long>(bootId));
  report();
  forceReport = false;
}

void loop() {
  const uint32_t now = millis();
  const bool left = readInput(irLeft, now);
  const bool right = readInput(irRight, now);

  const char nextZone = left ? (right ? 'B' : 'L') : (right ? 'R' : 'N');
  if (nextZone != zone) {
    zone = nextZone;
    forceReport = true;
  }

  const char nextTarget = zone == 'L' ? 'L' : zone == 'R' ? 'R' : 'C';
  if (nextTarget != targetName) {
    targetName = nextTarget;
    forceReport = true;
  }

  if (zone == 'L' && lastGestureDirection != 'L') {
    lastGestureDirection = 'L';
    ++gestureSequence;
    forceReport = true;
  } else if (zone == 'R' && lastGestureDirection != 'R') {
    lastGestureDirection = 'R';
    ++gestureSequence;
    forceReport = true;
  } else if (zone == 'N') {
    lastGestureDirection = 'N';
  }

  for (MomentaryButton& button : buttons) {
    const char* action = pollButton(button, now);
    if (!action) continue;
    ++actionSequence;
    if (actionSequence == 0) actionSequence = 1;
    lastAction = action;
    Serial.printf("GZB4,%08lX,%lu,%s\n",
                  static_cast<unsigned long>(bootId),
                  static_cast<unsigned long>(actionSequence), lastAction);
    forceReport = true;
  }

  if (forceReport || now - lastReportAt >= kReportMs) {
    report();
    lastReportAt = now;
    forceReport = false;
  }
  delay(2);
}
