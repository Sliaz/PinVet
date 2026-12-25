import { describe, expect, it } from "vitest";
import { buildBusinessFromUrl, provenanced } from "../src/inputs/normalize.js";
import { recommendContactSchedule } from "../src/schedule/windows.js";

describe("Rule-based contact window & holiday engine", () => {
  it("avoids Romanian public holidays (Dec 25 & 26) and avoids restaurant rush hours", () => {
    const biz = {
      ...buildBusinessFromUrl("https://bistro.ro", 0),
      name: "Bistro Central",
      category: provenanced("restaurant", "places_api"),
      openingHours: provenanced(
        {
          periods: [
            { dayOfWeek: 0, open: "11:00", close: "22:00" },
            { dayOfWeek: 1, open: "11:00", close: "22:00" },
            { dayOfWeek: 5, open: "11:00", close: "23:00" },
            { dayOfWeek: 6, open: "11:00", close: "23:00" },
          ],
        },
        "places_api",
      ),
    };

    // 2026-12-25 is Friday (Christmas Day in RO), 2026-12-26 is Saturday (2nd day of Christmas in RO)
    const schedule = recommendContactSchedule(biz, {
      countryCode: "RO",
      timezone: "Europe/Bucharest",
      referenceDate: new Date(2026, 11, 25),
      nicheHint: "restaurant",
    });

    expect(schedule.isEstimate).toBe(false);
    expect(schedule.hoursSource).toBe("places_api");
    expect(schedule.holidaySource).toContain("RO");
    expect(schedule.avoidedHolidays.map((h) => h.date)).toContain("2026-12-25");
    expect(schedule.avoidedHolidays.map((h) => h.date)).toContain("2026-12-26");
    expect(schedule.recommendedWindows.length).toBeGreaterThan(0);
    // Hospitality window should avoid 12:00-14:30 lunch rush
    expect(schedule.recommendedWindows[0]!.startLocal).toBe("14:30");
    expect(schedule.recommendedWindows[0]!.dateIso).toBe("2026-12-27");
  });

  it("clearly marks fallback recommendations as estimates when opening hours are missing", () => {
    const biz = buildBusinessFromUrl("https://clinic.ro", 0);
    const schedule = recommendContactSchedule(biz, {
      countryCode: "RO",
      timezone: "Europe/Bucharest",
      referenceDate: new Date(2026, 5, 8), // Monday June 8, 2026
    });

    expect(schedule.isEstimate).toBe(true);
    expect(schedule.hoursSource).toBe("missing");
    expect(schedule.disclaimer).toMatch(/ESTIMATE/i);
    expect(schedule.recommendedWindows.every((w) => w.isEstimate)).toBe(true);
  });
});
