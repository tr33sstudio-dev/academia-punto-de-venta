import { el } from './ui';

/** Recuadro «Cómo se calcula»: la fórmula explicada paso a paso (plegable para no ocupar espacio). */
export const guiaPasos = (pasos: string[]) => {
  const d = el('details', { class: 'pasos', open: '' }, el('summary', {}, 'Cómo se calcula, paso a paso'));
  d.append(el('ol', { html: pasos.map((p) => `<li>${p}</li>`).join('') }));
  return d;
};
