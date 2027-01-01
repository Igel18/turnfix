export interface ExerciseMaterialAttachment {
  id: number;
  kind: 'head' | 'description';
  name: string;
  contentType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/gif' | 'image/webp';
}

export interface ExerciseFault {
  text: string;
  small: boolean;
  medium: boolean;
  large: boolean;
}

/** One D value with the execution faults that belong to it. */
export interface ExercisePart {
  value: number | null;
  faults: ExerciseFault[];
}

/** Numbered row of the exercise table; `**text**` in the content is shown bold. */
export interface ExerciseElement {
  content: string;
  parts: ExercisePart[];
}

export interface ExerciseMaterial {
  version: number;
  notes: string | null;
  errors: string | null;
  description: string | null;
  elements: ExerciseElement[];
  attachments: ExerciseMaterialAttachment[];
}

function isFault(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.text === 'string' && typeof row.small === 'boolean' &&
    typeof row.medium === 'boolean' && typeof row.large === 'boolean';
}

function isPart(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (row.value === null || typeof row.value === 'number') &&
    Array.isArray(row.faults) && row.faults.every(isFault);
}

function isElement(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.content === 'string' && Array.isArray(row.parts) && row.parts.every(isPart);
}

export function isExerciseMaterial(value: unknown): value is ExerciseMaterial {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return Number.isInteger(row.version) && typeof row.version === 'number' && row.version >= 0 &&
    (row.notes === null || typeof row.notes === 'string') &&
    (row.errors === null || typeof row.errors === 'string') &&
    (row.description === null || typeof row.description === 'string') &&
    Array.isArray(row.elements) && row.elements.every(isElement) &&
    Array.isArray(row.attachments) && row.attachments.every((file: unknown) => {
      if (!file || typeof file !== 'object') return false;
      const item = file as Record<string, unknown>;
      return typeof item.id === 'number' && Number.isInteger(item.id) && item.id > 0 &&
        (item.kind === 'head' || item.kind === 'description') && typeof item.name === 'string' &&
        typeof item.contentType === 'string' &&
        ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(item.contentType);
    });
}
