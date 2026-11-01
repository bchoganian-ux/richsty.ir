/** Package duration: explicit, or the sum of its services; null when a service has no duration yet. */
export function packageDuration(p: { durationMin: number | null; services: { service: { durationMin: number | null } }[] }): number | null {
  if (p.durationMin != null) return p.durationMin;
  if (p.services.some((s) => s.service.durationMin == null)) return null;
  return p.services.reduce((sum, s) => sum + (s.service.durationMin ?? 0), 0);
}
