export function getJuryPortalUrl(): string {
  const configured = import.meta.env.VITE_JURY_PORTAL_URL;
  if (configured) return `${configured.replace(/\/+$/, '')}/jury`;
  return `${window.location.protocol}//${window.location.hostname}:3002/jury`;
}

export function hasConfiguredJuryPortalUrl(): boolean {
  return Boolean(import.meta.env.VITE_JURY_PORTAL_URL);
}
