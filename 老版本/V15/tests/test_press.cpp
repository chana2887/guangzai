// Syntax-check with a C++17 compiler. Test the exact switch logic at compile time.
#include "../guangzai_s3_4keys_noservo/press.h"
constexpr bool tap(uint32_t t, uint32_t duration, Press::Result expected) {
  Press p;
  p.begin(false,t);
  if (p.update(true,t)!=Press::None) return false;
  if (p.update(true,t+35)!=Press::None) return false;
  if (p.update(false,t+duration)!=Press::None) return false;
  return p.update(false,t+duration+35)==expected && p.update(false,t+duration+55)==Press::None;
}
constexpr bool hold(){
  Press p;
  p.begin(false,0);
  p.update(true,50);
  p.update(true,85);
  if(p.update(true,699)!=Press::None||p.update(true,700)!=Press::Long)return false;
  if(p.update(true,3000)!=Press::None||p.update(false,3010)!=Press::None)return false;
  return p.update(false,3050)==Press::None;
}
constexpr bool bounce(){
  Press p;
  p.begin(true,0);
  if(p.update(true,900)!=Press::None)return false;
  p.update(false,1000);
  if(p.update(false,1040)!=Press::None)return false;
  p.update(true,1200);
  p.update(false,1225);
  return p.update(false,1300)==Press::None;
}
static_assert(tap(10,100,Press::Short));
static_assert(tap(10,649,Press::Short));
static_assert(tap(10,650,Press::Long));
static_assert(tap(0xffffff80,680,Press::Long));
static_assert(hold());
static_assert(bounce());

