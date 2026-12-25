import Holidays from "date-holidays";
import type {
  BusinessRecord,
  ContactSchedule,
  ContactWindow,
  OpeningHoursPeriod,
} from "../types.js";

const DAY_LABELS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const HOSPITALITY_REGEX =
  /\b(restaurant|bistro|cafe|coffee|pizzeria|bakery|bar|pub|food|trattoria)\b/i;

export interface ScheduleOptions {
  countryCode?: string;
  timezone?: string;
  referenceDate?: Date;
  nicheHint?: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function computeWindowForPeriod(
  period: OpeningHoursPeriod,
  isHospitality: boolean,
): { start: string; end: string; reason: string } | null {
  const openMin = toMinutes(period.open);
  const closeMin = toMinutes(period.close);
  // Handle overnight or very short shifts safely
  const effectiveClose = closeMin > openMin ? closeMin : 23 * 60;
  const safeStart = openMin + 30;
  const safeEnd = effectiveClose - 30;
  if (safeEnd - safeStart < 45) return null;

  if (isHospitality) {
    // Prefer mid-afternoon lull (14:30 - 16:30) or pre-lunch (10:00 - 11:30)
    const afternoonStart = Math.max(safeStart, 14 * 60 + 30);
    const afternoonEnd = Math.min(safeEnd, 16 * 60 + 30);
    if (afternoonEnd - afternoonStart >= 45) {
      return {
        start: fromMinutes(afternoonStart),
        end: fromMinutes(afternoonEnd),
        reason:
          "Mid-afternoon window inside opening hours, avoiding lunch (12:00–14:30) and dinner rush.",
      };
    }
    const morningStart = Math.max(safeStart, 10 * 60);
    const morningEnd = Math.min(safeEnd, 11 * 60 + 30);
    if (morningEnd - morningStart >= 45) {
      return {
        start: fromMinutes(morningStart),
        end: fromMinutes(morningEnd),
        reason: "Pre-lunch window inside opening hours before midday rush.",
      };
    }
  }

  // General local business: mid-morning (09:30 - 11:45) or early afternoon (14:00 - 16:30)
  const midMorningStart = Math.max(safeStart, 9 * 60 + 30);
  const midMorningEnd = Math.min(safeEnd, 11 * 60 + 45);
  if (midMorningEnd - midMorningStart >= 45) {
    return {
      start: fromMinutes(midMorningStart),
      end: fromMinutes(midMorningEnd),
      reason:
        "Mid-morning window inside public opening hours (after opening ramp-up, before lunch).",
    };
  }

  const earlyAfternoonStart = Math.max(safeStart, 14 * 60);
  const earlyAfternoonEnd = Math.min(safeEnd, 16 * 60 + 30);
  if (earlyAfternoonEnd - earlyAfternoonStart >= 45) {
    return {
      start: fromMinutes(earlyAfternoonStart),
      end: fromMinutes(earlyAfternoonEnd),
      reason: "Early afternoon window inside public opening hours.",
    };
  }

  return {
    start: fromMinutes(safeStart),
    end: fromMinutes(Math.min(safeEnd, safeStart + 90)),
    reason: "Within public opening hours with 30-minute buffer from open/close.",
  };
}

export function recommendContactSchedule(
  business: BusinessRecord,
  opts?: ScheduleOptions,
): ContactSchedule {
  const countryCode = (opts?.countryCode ?? business.countryCode ?? "").trim().toUpperCase();
  const timezone = opts?.timezone ?? business.timezone ?? "local business time";
  const refDate = opts?.referenceDate ? new Date(opts.referenceDate) : new Date();
  const nicheCorpus = `${opts?.nicheHint ?? ""} ${business.category.value ?? ""} ${business.name}`;
  const isHospitality = HOSPITALITY_REGEX.test(nicheCorpus);

  let hd: Holidays | null = null;
  let holidaySource = "None (no country/region code provided)";
  if (countryCode) {
    try {
      const parts = countryCode.split("-");
      const instance =
        parts.length >= 2 ? new Holidays(parts[0]!, parts[1]!) : new Holidays(parts[0]!);
      // Verify the region actually exists in date-holidays
      const holidays = instance.getHolidays(refDate.getFullYear());
      if (Array.isArray(holidays) && holidays.length > 0) {
        hd = instance;
        holidaySource = `date-holidays offline dataset (${countryCode})`;
      } else {
        holidaySource = `Country/region "${countryCode}" not found in offline holiday dataset`;
      }
    } catch {
      holidaySource = `Invalid country/region code "${countryCode}" for offline holiday dataset`;
    }
  }

  const periods = business.openingHours.value?.periods ?? [];
  const hasStructuredHours = periods.length > 0;
  const avoidedHolidays: Array<{ date: string; name: string }> = [];
  const recommendedWindows: ContactWindow[] = [];

  for (let offset = 0; offset < 7 && recommendedWindows.length < 3; offset++) {
    const dayDate = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + offset,
    );
    const dateIso = formatDateIso(dayDate);
    const dow = dayDate.getDay();
    const dayLabel = DAY_LABELS[dow] ?? "Day";

    if (hd) {
      const hol = hd.isHoliday(dayDate);
      const publicHol = Array.isArray(hol)
        ? hol.find((h) => h.type === "public" || h.type === "bank")
        : null;
      if (publicHol) {
        avoidedHolidays.push({ date: dateIso, name: publicHol.name });
        continue;
      }
    }

    if (hasStructuredHours) {
      const period = periods.find((p) => p.dayOfWeek === dow);
      if (!period) continue;
      const win = computeWindowForPeriod(period, isHospitality);
      if (win) {
        recommendedWindows.push({
          dayLabel,
          dateIso,
          startLocal: win.start,
          endLocal: win.end,
          timezone,
          reason: win.reason,
          isEstimate: false,
        });
      }
    } else {
      // Fallback estimate: weekdays (Tue-Thu preferred, then Mon/Fri)
      if (dow === 0 || dow === 6) continue;
      recommendedWindows.push({
        dayLabel,
        dateIso,
        startLocal: isHospitality ? "14:30" : "10:00",
        endLocal: isHospitality ? "16:30" : "11:30",
        timezone,
        reason: isHospitality
          ? "Estimated weekday afternoon window (public opening hours were not found)."
          : "Estimated weekday mid-morning window (public opening hours were not found).",
        isEstimate: true,
      });
    }
  }

  const disclaimer = hasStructuredHours
    ? "Rule-based suggestions derived from public opening hours and regional holiday rules — not guaranteed optimal contact times."
    : "ESTIMATE ONLY: Public opening hours were missing or unstructured. Verify live hours before calling or visiting.";

  return {
    recommendedWindows,
    avoidedHolidays,
    hoursSource: business.openingHours.source,
    holidaySource,
    isEstimate: !hasStructuredHours,
    disclaimer,
  };
}
