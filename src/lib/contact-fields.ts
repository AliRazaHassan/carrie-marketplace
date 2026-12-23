import { z } from "zod";

// ISO 3166-1 alpha-2
const COUNTRY_CODES = new Set(
  ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ " +
    "DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
    "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM " +
    "PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ " +
    "UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW").split(" "),
);

export const countryCode = z
  .string()
  .trim()
  .length(2, "Use a 2-letter country code")
  .toUpperCase()
  .refine((c) => COUNTRY_CODES.has(c), "Enter a valid 2-letter country code, e.g. US");

export const postalCode = z
  .string()
  .trim()
  .min(2, "Enter a postal code")
  .max(20)
  .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "Enter a valid postal code");

/** Blank is allowed: phone is optional everywhere it is collected. */
export const phoneNumber = z
  .string()
  .trim()
  .max(30)
  .refine((p) => {
    if (!p) return true;
    const digits = p.replace(/\D/g, "").length;
    return /^[+(\d][\d\s().-]*(?:\s*(?:x|ext\.?)\s*\d{1,6})?$/i.test(p) && digits >= 6 && digits <= 21;
  }, "Enter a valid phone number");

export const personName = z.string().trim().min(2, "Enter your name").max(80);
