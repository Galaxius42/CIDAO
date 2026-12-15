/**
 * Données des 20 premiers éléments (programme collège / seconde).
 * `neutrons` = nombre de neutrons de l'isotope le plus abondant.
 */
export interface ElementInfo {
  z: number;
  symbol: string;
  name: string;
  neutrons: number;
  family: 'non-metal' | 'gaz-noble' | 'alcalin' | 'alcalino-terreux' | 'metalloide' | 'halogene' | 'metal-pauvre';
  color: string;
}

export const ELEMENTS: readonly ElementInfo[] = [
  { z: 1, symbol: 'H', name: 'Hydrogène', neutrons: 0, family: 'non-metal', color: '#7dd3fc' },
  { z: 2, symbol: 'He', name: 'Hélium', neutrons: 2, family: 'gaz-noble', color: '#f0abfc' },
  { z: 3, symbol: 'Li', name: 'Lithium', neutrons: 4, family: 'alcalin', color: '#fca5a5' },
  { z: 4, symbol: 'Be', name: 'Béryllium', neutrons: 5, family: 'alcalino-terreux', color: '#fdba74' },
  { z: 5, symbol: 'B', name: 'Bore', neutrons: 6, family: 'metalloide', color: '#d9f99d' },
  { z: 6, symbol: 'C', name: 'Carbone', neutrons: 6, family: 'non-metal', color: '#a3a3a3' },
  { z: 7, symbol: 'N', name: 'Azote', neutrons: 7, family: 'non-metal', color: '#93c5fd' },
  { z: 8, symbol: 'O', name: 'Oxygène', neutrons: 8, family: 'non-metal', color: '#f87171' },
  { z: 9, symbol: 'F', name: 'Fluor', neutrons: 10, family: 'halogene', color: '#bef264' },
  { z: 10, symbol: 'Ne', name: 'Néon', neutrons: 10, family: 'gaz-noble', color: '#f472b6' },
  { z: 11, symbol: 'Na', name: 'Sodium', neutrons: 12, family: 'alcalin', color: '#fda4af' },
  { z: 12, symbol: 'Mg', name: 'Magnésium', neutrons: 12, family: 'alcalino-terreux', color: '#fcd34d' },
  { z: 13, symbol: 'Al', name: 'Aluminium', neutrons: 14, family: 'metal-pauvre', color: '#cbd5e1' },
  { z: 14, symbol: 'Si', name: 'Silicium', neutrons: 14, family: 'metalloide', color: '#facc15' },
  { z: 15, symbol: 'P', name: 'Phosphore', neutrons: 16, family: 'non-metal', color: '#fb923c' },
  { z: 16, symbol: 'S', name: 'Soufre', neutrons: 16, family: 'non-metal', color: '#fde047' },
  { z: 17, symbol: 'Cl', name: 'Chlore', neutrons: 18, family: 'halogene', color: '#86efac' },
  { z: 18, symbol: 'Ar', name: 'Argon', neutrons: 22, family: 'gaz-noble', color: '#c4b5fd' },
  { z: 19, symbol: 'K', name: 'Potassium', neutrons: 20, family: 'alcalin', color: '#f9a8d4' },
  { z: 20, symbol: 'Ca', name: 'Calcium', neutrons: 20, family: 'alcalino-terreux', color: '#e5e7eb' },
];

export function elementByZ(z: number): ElementInfo | undefined {
  return ELEMENTS.find((e) => e.z === z);
}

export function elementBySymbol(symbol: string): ElementInfo | undefined {
  return ELEMENTS.find((e) => e.symbol === symbol);
}
