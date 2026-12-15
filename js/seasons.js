// Northern Hemisphere equinoxes and solstices, in UTC.
// https://aa.usno.navy.mil/api/seasons?year=2026
const seasonStarts = {
  2025: ["03-20T09:01", "06-21T02:42", "09-22T18:19", "12-21T15:03"],
  2026: ["03-20T14:46", "06-21T08:24", "09-23T00:05", "12-21T20:50"],
  2027: ["03-20T20:25", "06-21T14:11", "09-23T06:02", "12-22T02:42"],
  2028: ["03-20T02:17", "06-20T20:02", "09-22T11:45", "12-21T08:19"],
};

function calendarSeason(date) {
  const year = date.getUTCFullYear();
  // Estimate dates outside the table by advancing one tropical year at a time.
  const referenceYear = Math.max(2025, Math.min(year, 2028));
  const offset = (year - referenceYear) * 365.2422 * 86400000;
  const next = seasonStarts[referenceYear].findIndex(
    (start) => date.getTime() < Date.parse(`${referenceYear}-${start}Z`) + offset,
  );
  return ["winter", "spring", "summer", "fall"][next] ?? "winter";
}
