/** Synthetic email so field staff can log in with agent code only. */
export function agentEmail(agentCode: string): string {
  const normalized = agentCode
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
  return `${normalized}@nukpenu.local`;
}
