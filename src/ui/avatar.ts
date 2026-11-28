/**
 * Avatar sencillo (SVG) de la persona que habla: cara, pelo y algún detalle (canas, gafas, barba, moño…).
 * Sin imágenes externas: se dibuja con unas pocas formas planas.
 */
export interface Avatar {
  piel?: string;
  pelo?: string;
  /** corto, largo, moño (recogido), calvo, gorra */
  peinado?: 'corto' | 'largo' | 'mono' | 'calvo' | 'gorra';
  gafas?: boolean;
  barba?: boolean;
  bigote?: boolean;
  fondo?: string;
  ropa?: string;
}

export function avatarSVG(a: Avatar = {}): string {
  const piel = a.piel ?? '#E8B48C', pelo = a.pelo ?? '#3B2A20', fondo = a.fondo ?? '#FFE000', ropa = a.ropa ?? '#2F6FDB';
  const p = a.peinado ?? 'corto';
  const atras = p === 'largo' ? `<path d="M18 40c0-17 8-26 22-26s22 9 22 26v22H18z" fill="${pelo}"/>` : '';
  const arriba = {
    corto: `<path d="M24 34c0-12 7-19 16-19s16 7 16 19c-3-6-9-9-16-9s-13 3-16 9z" fill="${pelo}"/>`,
    largo: `<path d="M23 36c0-13 7-21 17-21s17 8 17 21c-4-7-10-10-17-10s-13 3-17 10z" fill="${pelo}"/>`,
    mono: `<circle cx="40" cy="12" r="7" fill="${pelo}"/><path d="M24 35c0-12 7-19 16-19s16 7 16 19c-3-6-9-9-16-9s-13 3-16 9z" fill="${pelo}"/>`,
    calvo: `<path d="M24 38c0-3 1-5 2-7M56 38c0-3-1-5-2-7" stroke="${pelo}" stroke-width="4" stroke-linecap="round"/>`,
    gorra: `<path d="M23 33c0-11 7-18 17-18s17 7 17 18z" fill="${ropa}"/><path d="M40 31h24c0 3-2 5-5 5H40z" fill="${ropa}"/>`,
  }[p];
  const gafas = a.gafas ? `<g fill="none" stroke="#1D1D22" stroke-width="2"><circle cx="33.5" cy="40" r="5"/><circle cx="46.5" cy="40" r="5"/><path d="M38.5 40h3"/></g>` : '';
  const barba = a.barba ? `<path d="M27 44c0 11 6 17 13 17s13-6 13-17c-3 5-7 7-13 7s-10-2-13-7z" fill="${pelo}"/>` : '';
  const bigote = a.bigote || a.barba ? `<path d="M34 49c3-2 9-2 12 0-4 1-8 1-12 0z" fill="${pelo}"/>` : '';
  return `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill="${fondo}"/>
    ${atras}
    <path d="M14 80c2-14 13-21 26-21s24 7 26 21z" fill="${ropa}"/>
    <rect x="35" y="50" width="10" height="10" rx="3" fill="${piel}"/>
    <ellipse cx="40" cy="40" rx="15" ry="17" fill="${piel}"/>
    ${arriba}
    <circle cx="34" cy="40" r="1.8" fill="#1D1D22"/><circle cx="46" cy="40" r="1.8" fill="#1D1D22"/>
    <path d="M35 50c3 2 7 2 10 0" stroke="#7A3B2E" stroke-width="2" fill="none" stroke-linecap="round"/>
    ${barba}${bigote}${gafas}
  </svg>`;
}
