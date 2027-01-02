export type ExerciseProgram = { id: number; name: string; used: boolean };
export type CatalogExercise = {
  id: number; programId: number; disciplineId: number; level: string; maxScore: number | null; used: boolean;
  images: { id: number; name: string }[]; hasTexts: boolean; attachmentCount: number;
};
export type CatalogDiscipline = { id: number; name: string };

const base = '/api/exercise-catalog';

class CatalogError extends Error {
  constructor(readonly status: number) { super(`Catalog request failed: ${status}`); }
}

export async function catalogRequest(path: string, method = 'GET', body?: object | FormData): Promise<Response> {
  const json = body !== undefined && !(body instanceof FormData);
  const response = await fetch(`${base}${path}`, {
    method,
    headers: json ? { 'Content-Type': 'application/json' } : undefined,
    body: json ? JSON.stringify(body) : body as FormData | undefined,
  });
  if (!response.ok) throw new CatalogError(response.status);
  return response;
}

export const catalogErrorKey = (error: unknown) =>
  error instanceof CatalogError && error.status === 409 ? 'exerciseCatalog.inUse' : 'exerciseCatalog.saveError';

export const duplicateErrorKey = (error: unknown) =>
  error instanceof CatalogError && error.status === 409 ? 'exerciseCatalog.duplicateExists' : 'exerciseCatalog.saveError';
