// Guangzai ESP32-S3 controller without a servo.
//
// The two IR sensors only report which side a hand is on. There is no servo
// timer, no hold timer and no return-to-center delay in this sketch.

#include <Arduino.h>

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

constexpr uint32_t kIrDebounceMs = 25;
constexpr uint32_t kButtonDebounceMs = 35;
constexpr uint32_t kReportMs = 200;

struct DebouncedInput {
  uint8_t pin;
  bool raw;
  bool stable;
  uint32_t changedAt;
};

struct MomentaryButton {
  uint8_t pin;
  const char* action;
  bool raw;
  bool stable;
  uint32_t changedAt;
};

DebouncedInput irLeft{kIrLeftPin, false, false, 0};
DebouncedInput irRight{kIrRightPin, false, false, 0};
MomentaryButton buttons[] = {
    {kPatPin, "PAT", HIGH, HIGH, 0},
    {kFeedPin, "FEED", HIGH, HIGH, 0},
    {kPlayPin, "PLAY", HIGH, HIGH, 0},
    {kFocusPin, "FOCUS", HIGH, HIGH, 0},
};

char zone = 'N';
char targetName = 'C';
char lastGestureDirection = 'N';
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
  if (reading != input.stable && now - input.changedAt >= kIrDebounceMs) {
    input.stable = reading;
  }
  return input.stable;
}

void beginButton(MomentaryButton& button, uint32_t now) {
  pinMode(button.pin, INPUT_PULLUP);
  const bool reading = digitalRead(button.pin);
  button.raw = reading;
  button.stable = reading;
  button.changedAt = now;
}

const char* pollButton(MomentaryButton& button, uint32_t now) {
  const bool reading = digitalRead(button.pin);
  if (reading != button.raw) {
    button.raw = reading;
    button.changedAt = now;
  }
  if (reading != button.stable && now - button.changedAt >= kButtonDebounceMs) {
    button.stable = reading;
    if (button.stable == LOW) return button.action;
  }
  return nullptr;
}

void report() {
  Serial.printf("GZ1,%lu,%c,%c,%lu,%s\n",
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
  Serial.println("GZBOOT,2");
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
  } else if (zone == 'N' || zone == 'B') {
    lastGestureDirection = 'N';
  }

  for (MomentaryButton& button : buttons) {
    const char* action = pollButton(button, now);
    if (!action) continue;
    ++actionSequence;
    if (actionSequence == 0) actionSequence = 1;
    lastAction = action;
    Serial.printf("GZB1,%lu,%s\n",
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
