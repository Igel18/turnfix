export async function uploadGymnetStaff(eventId: string | number, file: File) {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(`/api/event-staff/${eventId}/import`, { method: 'POST', body: form });
  const result: { error?: string; persons?: number; tasks?: number; warnings?: string[] } = await response.json();
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}
