import type { PinVetConfig } from "../types.js";

export const DEFAULT_CONFIG_FILENAME = "pinvet.config.json";

export const DEFAULT_CONFIG: PinVetConfig = {
  weights: {
    availability: 15,
    ssl: 15,
    speed: 15,
    mobile: 15,
    localSeo: 20,
    cta: 20,
  },
  thresholds: {
    ttfbPassMs: 600,
    ttfbWarnMs: 1500,
    maxHtmlBytes: 512 * 1024,
    sslWarnDays: 30,
    sslFailDays: 7,
    highOpportunityMaxHealth: 50,
    mediumOpportunityMaxHealth: 74,
    lowOpportunityMaxHealth: 89,
  },
  bookingDomains: [
    "calendly.com",
    "cal.com",
    "fresha.com",
    "booksy.com",
    "squareup.com",
    "acuityscheduling.com",
    "treatwell.",
    "mindbodyonline.com",
    "opentable.com",
    "resy.com",
    "sevenrooms.com",
    "thefork.com",
    "ialoc.ro",
    "mero.ro",
    "stailer.ro",
    "setmore.com",
    "vagaro.com",
    "simplybook.me",
    "doctolib.",
    "zocdoc.com",
  ],
  concurrency: 5,
  timeoutMs: 10_000,
  maxRedirects: 5,
  maxHtmlBytes: 2 * 1024 * 1024,
  allowPrivate: false,
};

export function createStarterConfigJson(): string {
  return `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`;
}
