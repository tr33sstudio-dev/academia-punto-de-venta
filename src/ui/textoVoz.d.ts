export interface ConfigVoz {
  proveedor?: 'edge' | 'gemini';
  voz: string; vozHombre?: string; velocidad: string;
  gemini?: { modelo: string; voz: string; estilo?: string; vozHombre?: string; estiloHombre?: string };
}
export declare function plano(html: string): string;
export declare function clave(texto: string, cfg: { voz: string; velocidad: string }, voz?: string): string;
export declare function vozEfectiva(cfg: ConfigVoz, hombre?: boolean): string;
