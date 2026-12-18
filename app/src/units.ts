// Flying units: knots, feet, feet a minute, nautical miles and Mach. The code works in metres and seconds; these only turn numbers into words.
export const FT = 3.28084, NM = 1852, KT = 1.94384;
const n = (v: number, d = 0) => v.toLocaleString('en-AU', { maximumFractionDigits: d, minimumFractionDigits: d });
/** km/h to knots, to the nearest step */ export const knots = (kmh: number, step = 10) => n(Math.round(kmh / 1.852 / step) * step);
/** metres to feet, to the nearest step */ export const feet = (m: number, step = 50) => n(Math.round((m * FT) / step) * step);
/** A distance on screen: feet close in, nautical miles past half a mile. */
export const far = (m: number) => (m < NM * 0.5 ? `${n(Math.round((m * FT) / 100) * 100)} ft` : `${(m / NM).toFixed(m < NM * 9.95 ? 1 : 0)} nm`);
/** Speed of sound, m/s, at this height. */
export const sound = (y: number) => Math.sqrt(1.4 * 287 * Math.max(216.6, 288.15 - 0.0065 * y));
/** Metres a second up or down, as feet a minute. */
export const fpm = (v: number, step = 10) => n(Math.round((v * FT * 60) / step) * step);
