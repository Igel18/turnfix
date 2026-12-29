/**
 * Tests for useEventImportWizard hook
 *
 * Covers:
 *  - Initial state (starts at eventDetails step)
 *  - canGoNextEventDetails / canGoNextFileSelection
 *  - goNextFromEventDetails / goNextFromFileSelection
 *  - Auto-advance: importing → results on completed/error
 *  - resetAndClose: calls onImportComplete on success
 *  - resetAndClose: does NOT call onImportComplete on error
 *  - retry: resets state and goes back to fileSelection
 *  - handleAcceptHint: POSTs to /api/events/accept-discipline-suggestions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { server } from '../msw/server';
import { useEventImportWizard } from '@/pages/Events/components/EventImportWizard/useEventImportWizard';
import type { Venue } from '@/pages/Events/Events.types';
import type { DisciplineHint } from '@/pages/Events/Events.types';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, defaultValue?: unknown) => {
      if (typeof defaultValue === 'string') return defaultValue;
      return key;
    },
  }),
}));

vi.mock('@/utils/debug', () => ({
  debugLog: vi.fn(),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

const venue: Venue = {
  int_wettkampforteid: 1,
  var_name: 'Sporthalle',
  var_ort: 'Musterstadt',
};

const baseProps = {
  isOpen: false,
  venues: [venue],
  onImportComplete: vi.fn(),
  onClose: vi.fn(),
};

const successImportResponse = {
  success: true,
  message: 'OK',
  createdEvent: { id: 99, name: 'Test Event', startDate: '2025-01-01', endDate: '2025-01-02' },
  insertionResults: {
    clubs: { inserted: 2, updated: 0, errors: 0 },
    participants: { inserted: 10, updated: 0, errors: 0 },
    competitions: { inserted: 3, updated: 0, errors: 0 },
    devices: { inserted: 5, updated: 0, errors: 0 },
    teams: { inserted: 0, members: 0, errors: 0 },
  },
  warnings: [],
  hints: [],
  extractedData: {
    clubs: [], competitions: [], participants: [], devices: [], teams: [],
    summary: { clubsCount: 2, competitionsCount: 3, participantsCount: 10, devicesCount: 5, teamsCount: 0 },
  },
};

const makeFile = (name = 'test.xml') =>
  new File(['<data>test</data>'], name, { type: 'text/xml' });

/** Helper: advance hook from eventDetails → fileSelection */
function setEventName(result: ReturnType<typeof renderHook<ReturnType<typeof useEventImportWizard>, unknown>>['result'], name = 'Test Event') {
  act(() => {
    result.current.setImportEventData(d => ({ ...d, eventName: name }));
  });
  act(() => {
    result.current.goNextFromEventDetails();
  });
}

// ── Initial state ─────────────────────────────────────────────────────────────

describe('useEventImportWizard – initial state', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts at eventDetails step', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    expect(result.current.step).toBe('eventDetails');
  });

  it('importState is idle initially', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    expect(result.current.importState).toBe('idle');
  });

  it('no file selected initially', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    expect(result.current.importFiles).toHaveLength(0);
  });
});

// ── Reset on open ─────────────────────────────────────────────────────────────

describe('useEventImportWizard – reset on open', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resets to eventDetails and clears import state on re-open', async () => {
    const { result, rerender } = renderHook(
      (props: { isOpen: boolean }) =>
        useEventImportWizard({ ...baseProps, ...props }),
      { initialProps: { isOpen: false } },
    );
    rerender({ isOpen: true });
    await act(async () => {});
    expect(result.current.step).toBe('eventDetails');
    expect(result.current.importFiles).toHaveLength(0);
    expect(result.current.errorMessage).toBeNull();
  });
});

// ── canGoNext (step-specific) ─────────────────────────────────────────────────

describe('useEventImportWizard – canGoNextEventDetails', () => {
  beforeEach(() => vi.clearAllMocks());

  it('false when eventName is empty', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    expect(result.current.canGoNextEventDetails).toBe(false);
  });

  it('false when eventName is whitespace only', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    act(() => {
      result.current.setImportEventData(d => ({ ...d, eventName: '   ' }));
    });
    expect(result.current.canGoNextEventDetails).toBe(false);
  });

  it('true when eventName is filled', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    act(() => {
      result.current.setImportEventData(d => ({ ...d, eventName: 'WK 2025' }));
    });
    expect(result.current.canGoNextEventDetails).toBe(true);
  });
});

describe('useEventImportWizard – canGoNextFileSelection', () => {
  beforeEach(() => vi.clearAllMocks());

  it('false when no file selected', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    expect(result.current.canGoNextFileSelection).toBe(false);
  });

  it('true when file is selected', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });
    expect(result.current.canGoNextFileSelection).toBe(true);
  });
});

// ── Navigation ────────────────────────────────────────────────────────────────

describe('useEventImportWizard – navigation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('offers an optional staff selection step before starting the event import', () => {
    const fetchSpy = vi.spyOn(global, 'fetch');
    const { result } = renderHook(() => useEventImportWizard({ ...baseProps, isOpen: true }));
    setEventName(result);
    act(() => { result.current.setImportFiles([makeFile()]); });
    act(() => { result.current.goNextFromFileSelection(); });
    expect(result.current.step).toBe('staffSelection');
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('goNextFromEventDetails advances to fileSelection when name is set', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    act(() => {
      result.current.setImportEventData(d => ({ ...d, eventName: 'Test' }));
    });
    act(() => {
      result.current.goNextFromEventDetails();
    });
    expect(result.current.step).toBe('fileSelection');
  });

  it('goNextFromEventDetails does nothing when name is empty', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    act(() => {
      result.current.goNextFromEventDetails();
    });
    expect(result.current.step).toBe('eventDetails');
  });

  it('goNextFromFileSelection starts import when file is set', async () => {
    server.use(
      http.post('/api/events/import-gymnet', async () => {
        await new Promise(() => {}); // never resolves
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);

    act(() => {
      result.current.setImportFiles([makeFile()]);
    });
    act(() => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
    });

    expect(result.current.step).toBe('importing');
  });

  it('goBackFromFileSelection returns to eventDetails', () => {
    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );
    setEventName(result);
    expect(result.current.step).toBe('fileSelection');
    act(() => {
      result.current.goBackFromFileSelection();
    });
    expect(result.current.step).toBe('eventDetails');
  });
});

// ── Auto-advance to results ───────────────────────────────────────────────────

describe('useEventImportWizard – auto-advance', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resolves staff task mappings without creating the event twice', async () => {
    const eventImport = vi.fn();
    const staffUploads: FormData[] = [];
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
      if (input === '/api/events/import-gymnet') {
        eventImport();
        return new Response(JSON.stringify(successImportResponse), { status: 200 });
      }
      if (input === '/api/event-staff/task-types') return new Response(JSON.stringify({
        types: [{ int_aufgabentypid: 1, var_wa_nr: '22', var_bezeichnung: 'Judge' }],
      }), { status: 200 });
      if (input === '/api/event-staff/99/import') {
        staffUploads.push(init?.body as FormData);
        return staffUploads.length === 1
          ? new Response(JSON.stringify({ code: 'TASK_MAPPING_REQUIRED', tasks: [{ number: '22', name: 'Judge', candidateIds: [1] }] }), { status: 409 })
          : new Response(JSON.stringify({ persons: 1, tasks: 1 }), { status: 200 });
      }
      throw new Error(`Unexpected request ${String(input)}`);
    });
    const { result } = renderHook(() => useEventImportWizard({ ...baseProps, isOpen: true }));
    setEventName(result);
    act(() => { result.current.setImportFiles([makeFile()]); });
    act(() => { result.current.goNextFromFileSelection(); });
    act(() => { result.current.setStaffFile(new File(['test'], 'staff.xlsx')); });
    expect(result.current.staffFile?.name).toBe('staff.xlsx');
    act(() => { result.current.goNextFromStaffSelection(); });
    await waitFor(() => expect(eventImport).toHaveBeenCalledOnce());
    await waitFor(() => expect(result.current.step).toBe('staffReview'));
    await waitFor(() => expect(result.current.loadingStaffTypes).toBe(false));
    expect(result.current.importResult?.createdEvent?.id).toBe(99);
    expect(result.current.unresolvedStaffTasks).toHaveLength(1);
    act(() => { result.current.setStaffMappingIds({ 0: 1 }); });
    await act(async () => { await result.current.confirmStaffMappings(); });
    await waitFor(() => expect(result.current.step).toBe('results'));
    expect(eventImport).toHaveBeenCalledTimes(1);
    expect(staffUploads).toHaveLength(2);
    expect(JSON.parse(String(staffUploads[1].get('mappings')))).toEqual([{ number: '22', name: 'Judge', typeId: 1 }]);
    fetchSpy.mockRestore();
  });

  it('requires confirmation of the displayed changes before retrying the import', async () => {
    const changes = [{ kind: 'participant', id: 8, label: 'Alex Test', field: 'lastName', before: 'Test', after: 'New' }];
    const fetchSpy = vi.spyOn(global, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'CONFIRM_IDENTITY_CHANGES', changes }), {
        status: 409, headers: { 'Content-Type': 'application/json' },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify(successImportResponse), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      }));
    const { result } = renderHook(() => useEventImportWizard({ ...baseProps, isOpen: true }));
    setEventName(result);
    act(() => { result.current.setImportFiles([makeFile()]); });
    act(() => { result.current.goNextFromFileSelection(); });
    act(() => { result.current.goNextFromStaffSelection(); });
    await waitFor(() => expect(result.current.step).toBe('review'));
    expect(result.current.identityChanges).toEqual(changes);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    act(() => { result.current.confirmIdentityChanges(); });
    await waitFor(() => expect(result.current.step).toBe('results'));
    const formData = fetchSpy.mock.calls[1][1]?.body as FormData;
    expect(formData.get('approvedChanges')).toBe(JSON.stringify(changes));
    fetchSpy.mockRestore();
  });

  it('keeps the created event and reports a staff import conflict', async () => {
    server.use(
      http.post('/api/events/import-gymnet', () => HttpResponse.json(successImportResponse)),
      http.post('/api/event-staff/99/import', () => HttpResponse.json({ error: 'Vereinskennung fehlt' }, { status: 409 })),
    );
    const { result } = renderHook(() => useEventImportWizard({ ...baseProps, isOpen: true }));
    setEventName(result);
    act(() => {
      result.current.setImportFiles([makeFile()]);
      result.current.setStaffFile(new File(['test'], 'staff.xlsx'));
    });
    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(resolve => setTimeout(resolve, 50));
    });
    expect(result.current.importState).toBe('completed');
    expect(result.current.importResult?.createdEvent?.id).toBe(99);
    expect(result.current.importResult?.warnings).toContainEqual(expect.objectContaining({
      message: 'eventStaff.wizardImportFailed', details: 'Vereinskennung fehlt',
    }));
  });

  it('auto-advances from importing to results on successful import', async () => {
    server.use(
      http.post('/api/events/import-gymnet', () =>
        HttpResponse.json(successImportResponse),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);

    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(result.current.step).toBe('results');
    expect(result.current.importState).toBe('completed');
  });

  it('sends selected scoringMode in import form data', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(successImportResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }) as Response,
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);

    act(() => {
      result.current.setImportEventData(d => ({ ...d, scoringMode: 'final_only' }));
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(fetchSpy).toHaveBeenCalled();
    const [, init] = fetchSpy.mock.calls[0] || [];
    const body = init?.body as FormData;
    expect(body.get('scoringMode')).toBe('final_only');
    fetchSpy.mockRestore();
  });

  it('auto-advances to results on import error', async () => {
    server.use(
      http.post('/api/events/import-gymnet', () =>
        HttpResponse.json({ success: false, message: 'Parse error' }, { status: 400 }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);

    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(result.current.step).toBe('results');
    expect(result.current.importState).toBe('error');
  });
});

// ── resetAndClose ─────────────────────────────────────────────────────────────

describe('useEventImportWizard – resetAndClose', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls onImportComplete and onClose on successful import', async () => {
    const onImportComplete = vi.fn();
    const onClose = vi.fn();

    server.use(
      http.post('/api/events/import-gymnet', () =>
        HttpResponse.json(successImportResponse),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true, onImportComplete, onClose }),
    );

    setEventName(result);
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    act(() => result.current.resetAndClose());

    expect(onImportComplete).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('does NOT call onImportComplete on error import', async () => {
    const onImportComplete = vi.fn();
    const onClose = vi.fn();

    server.use(
      http.post('/api/events/import-gymnet', () =>
        HttpResponse.json({ success: false, message: 'error' }, { status: 500 }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true, onImportComplete, onClose }),
    );

    setEventName(result);
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    act(() => result.current.resetAndClose());

    expect(onImportComplete).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});

// ── retry ─────────────────────────────────────────────────────────────────────

describe('useEventImportWizard – retry', () => {
  beforeEach(() => vi.clearAllMocks());

  it('resets importState to idle and goes back to fileSelection', async () => {
    server.use(
      http.post('/api/events/import-gymnet', () =>
        HttpResponse.json({ success: false, message: 'error' }, { status: 500 }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(result.current.step).toBe('results');

    act(() => result.current.retry());

    expect(result.current.step).toBe('fileSelection');
    expect(result.current.importState).toBe('idle');
    expect(result.current.errorMessage).toBeNull();
  });
});

// ── handleAcceptHint ──────────────────────────────────────────────────────────

describe('useEventImportWizard – handleAcceptHint', () => {
  beforeEach(() => vi.clearAllMocks());

  it('POSTs to /api/events/accept-discipline-suggestions', async () => {
    let captured: unknown = null;
    server.use(
      http.post('/api/events/accept-discipline-suggestions', async ({ request }) => {
        captured = await request.json();
        return HttpResponse.json({ success: true });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    const hint: DisciplineHint = {
      competition: 'AK 10',
      competitionId: 42,
      type: 'suggestion',
      disciplines: [{ id: 1, name: 'Boden' }],
      message: '',
    };

    await act(async () => {
      await result.current.handleAcceptHint(hint);
    });

    expect(captured).toMatchObject({
      competitionId: 42,
      disciplines: [{ id: 1, name: 'Boden' }],
    });
    expect(result.current.acceptedHints.has(42)).toBe(true);
  });

  it('does nothing for hints with no disciplines', async () => {
    let called = false;
    server.use(
      http.post('/api/events/accept-discipline-suggestions', () => {
        called = true;
        return HttpResponse.json({ success: true });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    const hint: DisciplineHint = {
      competition: 'AK 10',
      competitionId: 42,
      type: 'suggestion',
      disciplines: [],
      message: '',
    };

    await act(async () => {
      await result.current.handleAcceptHint(hint);
    });

    expect(called).toBe(false);
  });

  it('does nothing for already-accepted hints', async () => {
    let callCount = 0;
    server.use(
      http.post('/api/events/accept-discipline-suggestions', () => {
        callCount++;
        return HttpResponse.json({ success: true });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    const hint: DisciplineHint = {
      competition: 'AK 10',
      competitionId: 99,
      type: 'suggestion',
      disciplines: [{ id: 5, name: 'Reck' }],
      message: '',
    };

    await act(async () => { await result.current.handleAcceptHint(hint); });
    expect(callCount).toBe(1);

    await act(async () => { await result.current.handleAcceptHint(hint); });
    expect(callCount).toBe(1);
  });

  it('accumulates multiple accepted hints instead of overwriting earlier ones', async () => {
    let callCount = 0;
    server.use(
      http.post('/api/events/accept-discipline-suggestions', async () => {
        callCount++;
        return HttpResponse.json({ success: true });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    const firstHint: DisciplineHint = {
      competition: 'AK 10',
      competitionId: 101,
      type: 'suggestion',
      disciplines: [{ id: 5, name: 'Reck' }],
      message: '',
    };

    const secondHint: DisciplineHint = {
      competition: 'AK 11',
      competitionId: 102,
      type: 'suggestion',
      disciplines: [{ id: 6, name: 'Sprung' }],
      message: '',
    };

    await act(async () => {
      await result.current.handleAcceptHint(firstHint);
      await result.current.handleAcceptHint(secondHint);
    });

    expect(callCount).toBe(2);
    expect(result.current.acceptedHints.has(101)).toBe(true);
    expect(result.current.acceptedHints.has(102)).toBe(true);
  });
});

// ── handleStandardExportFile (optional GymNet Standardexport.xls) ────────────

describe('useEventImportWizard – handleStandardExportFile', () => {
  beforeEach(() => vi.clearAllMocks());

  const standardExportFile = () => new File(['xls-content'], 'Standardexport.xls', { type: 'application/vnd.ms-excel' });

  it('prefills eventName/startDate/endDate and stores the evID on success', async () => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({ evName: 'Landesmeisterschaft 2026', evStart: '2026-05-01', evStop: '2026-05-02', evId: '654321', warning: null }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    await act(async () => {
      await result.current.handleStandardExportFile(standardExportFile());
    });

    expect(result.current.importEventData.eventName).toBe('Landesmeisterschaft 2026');
    expect(result.current.importEventData.startDate).toBe('2026-05-01');
    expect(result.current.importEventData.endDate).toBe('2026-05-02');
    expect(result.current.standardExportData).toEqual({
      gymnetEventId: '654321',
      evName: 'Landesmeisterschaft 2026',
      evStart: '2026-05-01',
      evStop: '2026-05-02',
    });
    expect(result.current.standardExportWarning).toBeNull();
    expect(result.current.standardExportError).toBeNull();
  });

  it('converts German-formatted dates (DD.MM.YYYY) to the <input type="date"> format', async () => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({ evName: 'Test Event', evStart: '01.05.2026', evStop: '02.05.2026', evId: '111', warning: null }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    await act(async () => {
      await result.current.handleStandardExportFile(standardExportFile());
    });

    expect(result.current.importEventData.startDate).toBe('2026-05-01');
    expect(result.current.importEventData.endDate).toBe('2026-05-02');
  });

  it('surfaces the inconsistent-evID warning from the server', async () => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({
          evName: 'Test Event',
          evStart: '2026-05-01',
          evStop: '2026-05-02',
          evId: '111',
          warning: 'Die Datei enthält unterschiedliche evID-Werte. Es wurde die erste gefundene ID verwendet.',
        }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    await act(async () => {
      await result.current.handleStandardExportFile(standardExportFile());
    });

    expect(result.current.standardExportWarning).toContain('unterschiedliche evID');
  });

  it('sets standardExportError when parsing fails', async () => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({ error: 'Erforderliche Spalten fehlen in der Datei: evId' }, { status: 400 }),
      ),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    await act(async () => {
      await result.current.handleStandardExportFile(standardExportFile());
    });

    expect(result.current.standardExportError).toContain('Erforderliche Spalten fehlen');
    expect(result.current.standardExportData).toBeNull();
  });

  it('links the parsed evID to the newly created event after a successful import', async () => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({ evName: 'Test Event', evStart: '2026-05-01', evStop: '2026-05-02', evId: '654321', warning: null }),
      ),
      http.post('/api/events/import-gymnet', () => HttpResponse.json(successImportResponse)),
    );

    let linkedBody: unknown = null;
    let linkedUrl: string | null = null;
    server.use(
      http.put('/api/results/gymnet-event-id/:eventId', async ({ request, params }) => {
        linkedUrl = String(params.eventId);
        linkedBody = await request.json();
        return HttpResponse.json({ mapping: {}, resultsServiceUrl: '' });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    await act(async () => {
      await result.current.handleStandardExportFile(standardExportFile());
    });

    setEventName(result, 'Test Event');
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(linkedUrl).toBe(String(successImportResponse.createdEvent.id));
    expect(linkedBody).toEqual({
      gymnetEventId: '654321',
      evName: 'Test Event',
      evStart: '2026-05-01',
      evStop: '2026-05-02',
    });
  });

  it.each([
    { status: 200, body: { warning: 'Duplicate event ID' }, expected: 'Duplicate event ID' },
    { status: 500, body: { error: 'Database unavailable' }, expected: 'events.import.standardExport.linkError' },
  ])('retains the successful import and surfaces linking warnings (HTTP $status)', async ({ status, body, expected }) => {
    server.use(
      http.post('/api/events/gymnet-standard-export/parse', () =>
        HttpResponse.json({ evName: 'Test Event', evStart: '2026-05-01', evStop: '2026-05-02', evId: '654321' })),
      http.post('/api/events/import-gymnet', () => HttpResponse.json(successImportResponse)),
      http.put('/api/results/gymnet-event-id/:eventId', () => HttpResponse.json(body, { status })),
    );
    const { result } = renderHook(() => useEventImportWizard({ ...baseProps, isOpen: true }));
    await act(async () => { await result.current.handleStandardExportFile(standardExportFile()); });
    setEventName(result);
    act(() => { result.current.setImportFiles([makeFile()]); });
    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });
    expect(result.current.importState).toBe('completed');
    expect(result.current.importResult?.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: expected })]));
  });

  it('does not attempt to link when no Standardexport.xls was uploaded', async () => {
    server.use(
      http.post('/api/events/import-gymnet', () => HttpResponse.json(successImportResponse)),
    );

    let linkCalled = false;
    server.use(
      http.put('/api/results/gymnet-event-id/:eventId', () => {
        linkCalled = true;
        return HttpResponse.json({ mapping: {}, resultsServiceUrl: '' });
      }),
    );

    const { result } = renderHook(() =>
      useEventImportWizard({ ...baseProps, isOpen: true }),
    );

    setEventName(result);
    act(() => {
      result.current.setImportFiles([makeFile()]);
    });

    await act(async () => {
      result.current.goNextFromFileSelection();
      result.current.goNextFromStaffSelection();
      await new Promise(r => setTimeout(r, 50));
    });

    expect(linkCalled).toBe(false);
  });
});
