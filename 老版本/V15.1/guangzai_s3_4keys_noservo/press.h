#pragma once
#include <stdint.h>

// Active-low switch. Reject unstable edges and ignore buttons held at boot.
// Durations use raw edges after debounce, so a 649 ms release stays short.
struct Press {
  static constexpr uint32_t debounce = 35;
  static constexpr uint32_t threshold = 650;
  enum Result { None, Short, Long };
  bool raw = false, down = false, armed = false;
  uint32_t changedAt = 0, pressedAt = 0;

  constexpr void begin(bool held, uint32_t now) {
    raw = down = held;
    changedAt = now;
    armed = false;
  }

  constexpr Result update(bool held, uint32_t now) {
    if (raw != held) {
      raw = held;
      changedAt = now;
    }
    if (raw != down && now - changedAt >= debounce) {
      down = raw;
      if (down) {
        pressedAt = changedAt;
        armed = true;
      } else if (armed) {
        armed = false;
        return changedAt - pressedAt >= threshold ? Long : Short;
      }
    }
    if (armed && raw && now - pressedAt >= threshold) {
      armed = false;
      return Long;
    }
    return None;
  }
};

