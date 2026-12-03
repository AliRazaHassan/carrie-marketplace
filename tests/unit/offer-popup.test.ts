import { describe, expect, it } from "vitest";
import { POPUP_DEFAULTS, popupEligible, popupSchema, popupSeen } from "@/features/promotions/popup";
const now = Date.parse("2026-12-04T12:00:00Z");
const config = { ...POPUP_DEFAULTS, enabled: true };
describe("offer popup targeting and schedule", () => {
  it("stays off by default and supports only explicit public pages", () => {
    expect(popupEligible(POPUP_DEFAULTS,"/",false,false,now)).toBe(false);
    expect(popupEligible(config,"/",false,false,now)).toBe(true);
    for (const path of ["/admin","/vendor","/account","/login","/register","/checkout","/sell","/products-fake"])
      expect(popupEligible({...config,pages:"shop"},path,false,false,now),path).toBe(false);
    for (const path of ["/","/products","/products/test","/vendors/shop","/blog/article"])
      expect(popupEligible({...config,pages:"shop"},path,false,false,now),path).toBe(true);
  });
  it("enforces start-inclusive, end-exclusive UTC windows", () => {
    const p = {...config,startsAt:"2026-12-04T12:00:00Z",endsAt:"2026-12-04T13:00:00Z"};
    expect(popupEligible(p,"/",false,false,now-1)).toBe(false);
    expect(popupEligible(p,"/",false,false,now)).toBe(true);
    expect(popupEligible(p,"/",false,false,now+3600000)).toBe(false);
  });
  it("targets signed-in visitors and screen sizes independently", () => {
    expect(popupEligible({...config,audience:"guests"},"/",true,false,now)).toBe(false);
    expect(popupEligible({...config,audience:"signed_in"},"/",false,false,now)).toBe(false);
    expect(popupEligible({...config,showOnMobile:false},"/",false,true,now)).toBe(false);
    expect(popupEligible({...config,showOnDesktop:false},"/",false,false,now)).toBe(false);
  });
});
it("caps session, campaign and daily impressions and allows a new visit when requested", () => {
  for (const f of ["session","once","daily"] as const) expect(popupSeen(f,String(now),now+1)).toBe(true);
  expect(popupSeen("always",String(now),now+1)).toBe(false);
  expect(popupSeen("daily",String(now),now+86400000)).toBe(false);
  expect(popupSeen("daily",null,now)).toBe(false);
  expect(popupSeen("daily","broken",now)).toBe(false);
});
it("validates safe links, image descriptions, device selection, timing and bounded delays", () => {
  expect(popupSchema.safeParse(POPUP_DEFAULTS).success).toBe(true);
  for (const patch of [
    {buttonUrl:"javascript:alert(1)"}, {buttonUrl:"//evil.example"}, {buttonUrl:""},
    {imageUrl:"/uploads/test.png",imageAlt:""}, {startsAt:"tomorrow"},
    {startsAt:"2026-12-05T00:00:00Z",endsAt:"2026-12-04T00:00:00Z"},
    {delaySeconds:-1}, {delaySeconds:121}, {enabled:true,showOnMobile:false,showOnDesktop:false},
  ]) expect(popupSchema.safeParse({...POPUP_DEFAULTS,...patch}).success).toBe(false);
});
