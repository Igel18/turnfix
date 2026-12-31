const ALLOWED_API_PATTERNS = [
  { method: 'GET',  pattern: /^\/api\/events(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/statuses(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/participant-status(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/squad-management(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/squad-disciplines(\?.*)?$/ },
  { method: 'POST', pattern: /^\/api\/squad-management\/complete$/ },
  { method: 'GET',  pattern: /^\/api\/competitions(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/competitions\/\d+\/disciplines(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/scores(\?.*)?$/ },
  { method: 'POST', pattern: /^\/api\/scores\/save-value$/ },
  { method: 'POST', pattern: /^\/api\/scores\/create-wertung$/ },
  { method: 'GET',  pattern: /^\/api\/formulas\/\d+(\?.*)?$/ },
  { method: 'PUT',  pattern: /^\/api\/squad-disciplines\/[^/]+\/\d+\/status(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/discipline-fields(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/jury-results(\?.*)?$/ },
  { method: 'POST', pattern: /^\/api\/jury-results$/ },
  { method: 'GET',  pattern: /^\/api\/app-settings(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/time-planning\/active-squads(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/time-planning\/durchgaenge(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/time-planning\/bahn-details(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/time-planning\/squad-rotation(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/judge-assignments\/\d+(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/apparatus-metadata\/\d+\/\d+(\?.*)?$/ },
  { method: 'PUT',  pattern: /^\/api\/apparatus-metadata\/\d+\/\d+$/ },
  { method: 'GET',  pattern: /^\/api\/exercise-catalog\/images\/\d+(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/exercise-catalog\/exercises\/\d+\/material(\?.*)?$/ },
  { method: 'GET',  pattern: /^\/api\/exercise-catalog\/material-attachments\/\d+(\?.*)?$/ },
];

export function isAllowedApiRequest(method, url) {
  const cleanUrl = url.split('#')[0];
  return ALLOWED_API_PATTERNS.some(
    rule => rule.method === method.toUpperCase() && rule.pattern.test(cleanUrl)
  );
}
