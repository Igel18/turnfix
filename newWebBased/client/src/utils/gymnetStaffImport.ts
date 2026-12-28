export type StaffTaskMapping = { number: string; name: string; typeId: number };
export type UnresolvedStaffTask = { number: string; name: string; candidateIds: number[] };

export class StaffTaskMappingError extends Error {
  constructor(public tasks: UnresolvedStaffTask[]) {
    super('Aufgabentypen müssen manuell zugeordnet werden.');
  }
}

export async function uploadGymnetStaff(eventId: string | number, file: File, mappings: StaffTaskMapping[] = []) {
  const form = new FormData();
  form.append('file', file);
  if (mappings.length) form.append('mappings', JSON.stringify(mappings));
  const response = await fetch(`/api/event-staff/${eventId}/import`, { method: 'POST', body: form });
  const result: { error?: string; code?: string; tasks?: number | UnresolvedStaffTask[]; persons?: number; warnings?: string[] } = await response.json();
  if (!response.ok && result.code === 'TASK_MAPPING_REQUIRED' && Array.isArray(result.tasks))
    throw new StaffTaskMappingError(result.tasks);
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return { ...result, tasks: typeof result.tasks === 'number' ? result.tasks : undefined };
}
