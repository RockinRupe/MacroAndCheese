/**
 * The database stores metric (grams, kg, cm) without exception. These convert at the
 * display edge only — storing whatever unit happened to be typed is how unit bugs and
 * float drift get into a dataset permanently.
 */

export type UnitSystem = 'imperial' | 'metric';

const LB_PER_KG = 2.20462262;
const CM_PER_IN = 2.54;
const KM_PER_MI = 1.609344;

export const kgToLb = (kg: number): number => Math.round(kg * LB_PER_KG * 10) / 10;
export const lbToKg = (lb: number): number => Math.round((lb / LB_PER_KG) * 1000) / 1000;
export const cmToIn = (cm: number): number => Math.round((cm / CM_PER_IN) * 10) / 10;
export const inToCm = (inches: number): number => Math.round(inches * CM_PER_IN * 100) / 100;
export const kmToMi = (km: number): number => Math.round((km / KM_PER_MI) * 100) / 100;
export const miToKm = (mi: number): number => Math.round(mi * KM_PER_MI * 1000) / 1000;

export const ozToG = (oz: number): number => Math.round(oz * 28.349523 * 10) / 10;
export const gToOz = (g: number): number => Math.round((g / 28.349523) * 100) / 100;

export function weightLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'lb' : 'kg';
}

export function lengthLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'in' : 'cm';
}

export function distanceLabel(units: UnitSystem): string {
  return units === 'imperial' ? 'mi' : 'km';
}

/** kg (storage) -> display number in the user's system. */
export function displayWeight(kg: number, units: UnitSystem): number {
  return units === 'imperial' ? kgToLb(kg) : Math.round(kg * 10) / 10;
}

/** display number in the user's system -> kg (storage). */
export function storeWeight(value: number, units: UnitSystem): number {
  return units === 'imperial' ? lbToKg(value) : value;
}

export function displayLength(cm: number, units: UnitSystem): number {
  return units === 'imperial' ? cmToIn(cm) : Math.round(cm * 10) / 10;
}

export function storeLength(value: number, units: UnitSystem): number {
  return units === 'imperial' ? inToCm(value) : value;
}

export function displayDistance(km: number, units: UnitSystem): number {
  return units === 'imperial' ? kmToMi(km) : Math.round(km * 100) / 100;
}

export function storeDistance(value: number, units: UnitSystem): number {
  return units === 'imperial' ? miToKm(value) : value;
}
