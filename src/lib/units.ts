import type { DistanceUnit, WeightUnit } from '../types/hevy';

const LBS_PER_KG = 2.2046226218;
const METERS_PER_KM = 1000;
const METERS_PER_MILE = 1609.344;

export function kgToDisplay(kg: number | null, unit: WeightUnit): number | null {
  if (kg === null || Number.isNaN(kg)) return null;
  if (unit === 'kg') return roundClean(kg, 2);
  return roundClean(kg * LBS_PER_KG, 1);
}

export function displayToKg(value: number | null, unit: WeightUnit): number | null {
  if (value === null || Number.isNaN(value)) return null;
  if (unit === 'kg') return roundClean(value, 3);
  return roundClean(value / LBS_PER_KG, 4);
}

export function formatWeight(kg: number | null, unit: WeightUnit): string {
  const val = kgToDisplay(kg, unit);
  if (val === null) return '—';
  return `${val} ${unit}`;
}

export function formatVolume(totalKg: number, unit: WeightUnit): string {
  const value = unit === 'kg' ? totalKg : totalKg * LBS_PER_KG;
  if (value >= 1000) {
    return `${Math.round(value).toLocaleString()} ${unit}`;
  }
  return `${roundClean(value, 1)} ${unit}`;
}

export function metersToDisplay(meters: number | null, unit: DistanceUnit): number | null {
  if (meters === null || Number.isNaN(meters)) return null;
  const divisor = unit === 'kilometers' ? METERS_PER_KM : METERS_PER_MILE;
  return roundClean(meters / divisor, 2);
}

export function displayToMeters(value: number | null, unit: DistanceUnit): number | null {
  if (value === null || Number.isNaN(value)) return null;
  const multiplier = unit === 'kilometers' ? METERS_PER_KM : METERS_PER_MILE;
  return Math.round(value * multiplier);
}

export function distanceUnitShort(unit: DistanceUnit): string {
  return unit === 'kilometers' ? 'km' : 'mi';
}

export function roundClean(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}
