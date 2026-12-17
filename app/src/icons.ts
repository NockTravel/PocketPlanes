// Little pictures of the stores, drawn nose-up in a 14 by 40 box. The body takes the text colour, the markings take --ac.
import type { StoreKey } from './parts';

const a = 'fill="var(--ac)"', m = (d: string) => `<path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 14 0)"/>`; // m draws a left-hand fin and its mirror
const ART: Partial<Record<StoreKey, string>> = {
  heat: `<path d="M7 1.5c1 .6 1.5 1.8 1.5 3.2V39h-3V4.7c0-1.400.5-2.600 1.500-3.200z"/>${m('M5.600 8 2.800 12H5.600z')}${m('M5.600 30 1.400 36V39H5.600z')}<path ${a} d="M7 1.500c1 .6 1.500 1.800 1.500 3.200h-3c0-1.400.5-2.600 1.500-3.200zM5.500 15h3v2h-3z"/>`,
  radar: `<path d="M7 0c1.200 1.500 1.700 3.200 1.700 5V40H5.300V5C5.300 3.200 5.800 1.500 7 0z"/>${m('M5.400 15 .8 22.500V24H5.400z')}${m('M5.400 33 1.800 38V40H5.400z')}<path ${a} d="M5.300 9h3.400v2H5.300zM5.300 28h3.400v1.600H5.300z"/>`,
  long: `<path d="M7 0c1.600 2 2.200 4.200 2.200 6.500V40H4.800V6.500C4.800 4.200 5.400 2 7 0z"/>${m('M4.900 13 3.200 16V29H4.900z')}${m('M4.900 32 1 37V40H4.900z')}<path ${a} d="M4.800 8.500h4.400v2H4.800zM4.800 30h4.400v1.500H4.800z"/>`,
  iron: `<path d="M7 2c3 3.500 4.200 8 4.200 13 0 6-1.700 11-3 15.500V33H5.800v-2.500C4.500 26 2.800 21 2.800 15 2.800 10 4 5.500 7 2z"/><path d="M2.800 32h8.400v7H2.800z"/><path ${a} d="M3.300 10.200h7.400l.3 2.200H3z"/>`,
  guided: `<path d="M5.700 1h2.600v6.500c1.700.8 2.700 2.200 2.700 4V29l-2 2H5l-2-2V11.500c0-1.800 1-3.200 2.700-4z"/>${m('M5.600 3.500 2.400 7.500H5.600z')}${m('M4.800 27 .2 37V40H5.600V31z')}<path ${a} d="M5.700 1h2.600v2H5.700zM3 14h8v2.200H3z"/>`,
  glide: `<path d="M7 3c1.400 1.400 2 3 2 5V36l-1 2H6l-1-2V8c0-2 .6-3.600 2-5z"/>${m('M5.100 13 .2 25V28L5.100 21z')}${m('M5.100 32 2.200 36V38.500H5.500z')}<path ${a} d="M5 9.500h4v1.800H5z"/>`,
  rockets: `<path d="M4 5h6l1.600 4V33L10 37H4l-1.600-4V9z"/><path ${a} d="M4.200 5 5.200 1.500 6.200 5zM6.500 5 7 .5 7.500 5zM7.800 5 8.800 1.500 9.800 5zM2.400 27h9.200v2H2.400z"/>`,
  gunpod: `<path d="M6 0h2v10c1.900.8 3 2.400 3 4.500V33l-2.500 6h-3L3 33V14.500C3 12.400 4.100 10.800 6 10z"/><path ${a} d="M3 18h8v1.800H3z"/>`,
  tank: `<path d="M7 1c3.200 4 4.800 11 4.800 18 0 8-2 15-4.800 20.500C4.200 34 2.200 27 2.200 19 2.200 12 3.800 5 7 1z"/>${m('M4.300 30 1 36V38.500H5.800z')}<path ${a} d="M2.400 21h9.200l-.2 1.800H2.600z"/>`,
  jammer: `<path d="M7 2c2 0 3.400 1.600 3.400 3.800V34c0 2.600-1.400 4.500-3.400 4.500S3.600 36.600 3.600 34V5.800C3.600 3.600 5 2 7 2z"/><path ${a} d="M3.600 8h6.800v2.600H3.600zM3.600 29h6.800v2.600H3.600z"/>`,
  pod: `<path d="M4 8h6V34c0 2.600-1.200 4.500-3 4.500S4 36.600 4 34z"/><circle cx="7" cy="5.800" r="3.800"/><circle ${a} cx="7" cy="4.600" r="2"/>`,
};
/** Standing up for a pylon, or lying on its side with the nose to the right for a button. */
export const icon = (k: StoreKey, flat = false) => `<svg viewBox="${flat ? '0 0 40 14' : '0 0 14 40'}" aria-hidden="true">${flat ? `<g transform="matrix(0 1 -1 0 40 0)">${ART[k] ?? ''}</g>` : (ART[k] ?? '')}</svg>`;
