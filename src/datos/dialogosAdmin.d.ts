export interface Marca { id: string; nombre: string; chica: string; grande: string; categoria: string; share: number; crecimiento: string; competidor: string }
export const MARCAS: Marca[];
export interface LineasAdmin { apertura: string[]; objecion: string[]; beneficio: string[]; cierre: string[]; impaciente: string; acepta: string; rechaza: string }
export function lineasAdmin(m: Marca): LineasAdmin;
export function todasLasLineasAdmin(): string[];
