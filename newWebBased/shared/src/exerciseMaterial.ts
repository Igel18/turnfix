export interface ExerciseMaterialAttachment {
  id: number;
  kind: 'head' | 'description';
  name: string;
  contentType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
}

export interface ExerciseMaterial {
  version: number;
  notes: string | null;
  errors: string | null;
  description: string | null;
  attachments: ExerciseMaterialAttachment[];
}

export function isExerciseMaterial(value: unknown): value is ExerciseMaterial {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return Number.isInteger(row.version) && typeof row.version === 'number' && row.version >= 0 &&
    (row.notes === null || typeof row.notes === 'string') &&
    (row.errors === null || typeof row.errors === 'string') &&
    (row.description === null || typeof row.description === 'string') &&
    Array.isArray(row.attachments) && row.attachments.every((file: unknown) => {
      if (!file || typeof file !== 'object') return false;
      const item = file as Record<string, unknown>;
      return typeof item.id === 'number' && Number.isInteger(item.id) && item.id > 0 &&
        (item.kind === 'head' || item.kind === 'description') && typeof item.name === 'string' &&
        typeof item.contentType === 'string' &&
        ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(item.contentType);
    });
}
