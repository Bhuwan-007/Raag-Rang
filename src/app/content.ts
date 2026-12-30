import factsData from '../content/facts.json';
import raagTimesData from '../content/raagTimes.json';

export type FactItem = {
  id: string;
  text_en: string;
  text_hi?: string;
  source: string;
  verified: boolean;
};

export type RaagTimeSuggestion = {
  id: string;
  hours: readonly number[];
  raag: string;
  note: string;
};

export function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export function getDailyFact(date: Date = new Date()): FactItem | null {
  const verified = (factsData as FactItem[]).filter((item) => item.verified);
  if (verified.length === 0) {
    return null;
  }
  const idx = getDayOfYear(date) % verified.length;
  return verified[idx] ?? null;
}

export function getRaagOfTheHour(hour: number): RaagTimeSuggestion {
  const h = ((hour % 24) + 24) % 24;
  const list = raagTimesData as RaagTimeSuggestion[];
  const match = list.find((entry) => {
    const start = entry.hours[0] ?? 0;
    const end = entry.hours[1] ?? 24;
    return start <= end ? h >= start && h < end : h >= start || h < end;
  });
  return match ?? list[0]!;
}
