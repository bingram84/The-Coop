export function litterTargetDate(birthDate: string, targetAgeWeeks: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
      !Number.isInteger(targetAgeWeeks) || targetAgeWeeks < 1 || targetAgeWeeks > 104) return null;
  const date = new Date(`${birthDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== birthDate) return null;
  date.setUTCDate(date.getUTCDate() + targetAgeWeeks * 7);
  const result = date.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(result) ? result : null;
}
