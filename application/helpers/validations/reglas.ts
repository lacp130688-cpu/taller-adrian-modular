export function nombreCompletoPersona(
  nombres: string,
  apellidos: string,
): string {
  const n = String(nombres ?? "").trim().replace(/\s+/g, " ");
  const a = String(apellidos ?? "").trim().replace(/\s+/g, " ");
  return `${n} ${a}`.trim();
}
