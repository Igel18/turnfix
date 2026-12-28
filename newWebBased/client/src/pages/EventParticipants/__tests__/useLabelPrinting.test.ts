/**
 * Tests for useLabelPrinting pure utility functions
 * Point 48b / 48c: startRow/startColumn offset + pagesNeeded preview calculation
 */

import { describe, it, expect, vi } from 'vitest';
import jsPDF from 'jspdf';
import {
  calcLabelStartOffset,
  calcLabelPagesNeeded,
  sortParticipantsForLabels,
  getParticipantSquadLabel,
  getLabelPosition,
  drawDesignedLabel,
} from '../hooks/useLabelPrinting';
import type { Participant } from '../EventParticipants.types';
import type { LabelDesignLayout, LabelFieldType } from '../labelDesign';

describe('designed labels', () => {
  it('renders selected fields at relative positions with squad colours', () => {
    const doc = new jsPDF();
    const text = vi.spyOn(doc, 'text');
    const rect = vi.spyOn(doc, 'rect');
    const layout: LabelDesignLayout = {
      format: { width: 50, height: 20 }, mode: 'free', fields: [
        { id: '1', type: 'squad', x: 0.1, y: 0.2, width: 0.8, height: 0.3, fontSize: 8, bold: true, align: 'left', text: '' },
      ],
    };
    const values: Record<LabelFieldType, string> = {
      nameAndNumber: '', name: '', startNumber: '', club: '', competition: '', squad: 'Riege A', text: '',
    };
    drawDesignedLabel(doc, layout, { x: 10, y: 20, width: 50, height: 20 }, values,
      { name: 'Riege A', backgroundColor: '#ff0000' });
    expect(rect).toHaveBeenCalledWith(15, 24, 40, 6, 'F');
    expect(text).toHaveBeenCalledWith('Riege A', 15, expect.closeTo(28.68), expect.objectContaining({ align: 'left' }));
  });

  it('warns and omits text that cannot fit in an extremely short field', () => {
    const doc = new jsPDF();
    const text = vi.spyOn(doc, 'text');
    const layout: LabelDesignLayout = {
      format: { width: 50, height: 10 }, mode: 'free', fields: [
        { id: '1', type: 'text', x: 0, y: 0, width: 1, height: 0.01, fontSize: 8, bold: false, align: 'left', text: 'Example' },
      ],
    };
    expect(drawDesignedLabel(doc, layout, { x: 0, y: 0, width: 50, height: 10 }, {
      nameAndNumber: '', name: '', startNumber: '', club: '', competition: '', squad: '', text: '',
    })).toBe(true);
    expect(text).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// calcLabelStartOffset
// ---------------------------------------------------------------------------

describe('calcLabelStartOffset', () => {
  it('returns 0 when start is row 1 / column 1 (no skip)', () => {
    expect(calcLabelStartOffset(1, 1, 4)).toBe(0);
  });

  it('skips first row when startRow=2, startColumn=1', () => {
    // 4 columns → 1 full row skipped = 4
    expect(calcLabelStartOffset(2, 1, 4)).toBe(4);
  });

  it('skips partial row when startRow=1, startColumn=3', () => {
    // column 3 means 2 positions skipped (col 1 and col 2)
    expect(calcLabelStartOffset(1, 3, 4)).toBe(2);
  });

  it('combines row and column offsets correctly', () => {
    // row 3, col 2, 4 cols → 2 full rows (8) + 1 = 9
    expect(calcLabelStartOffset(3, 2, 4)).toBe(9);
  });

  it('handles single-column layout', () => {
    expect(calcLabelStartOffset(5, 1, 1)).toBe(4);
  });
});

// ---------------------------------------------------------------------------
// calcLabelPagesNeeded
// ---------------------------------------------------------------------------

const baseConfig = { rows: 8, columns: 4, startRow: 1, startColumn: 1 };

describe('calcLabelPagesNeeded', () => {
  it('returns 0 for 0 participants', () => {
    expect(calcLabelPagesNeeded(0, baseConfig)).toBe(0);
  });

  it('fits exactly one page when count === labelsPerPage', () => {
    // 8 × 4 = 32
    expect(calcLabelPagesNeeded(32, baseConfig)).toBe(1);
  });

  it('needs 2 pages when count > labelsPerPage', () => {
    expect(calcLabelPagesNeeded(33, baseConfig)).toBe(2);
  });

  it('counts partial page as full page', () => {
    // 32 + 1 still = 2 pages
    expect(calcLabelPagesNeeded(63, baseConfig)).toBe(2);
    expect(calcLabelPagesNeeded(64, baseConfig)).toBe(2);
    expect(calcLabelPagesNeeded(65, baseConfig)).toBe(3);
  });

  it('accounts for start offset on first page', () => {
    // 8×4=32 per page, skip 2 rows (8 labels) → first page has 24 free slots
    const cfg = { rows: 8, columns: 4, startRow: 3, startColumn: 1 };
    expect(calcLabelPagesNeeded(24, cfg)).toBe(1);
    expect(calcLabelPagesNeeded(25, cfg)).toBe(2);
  });

  it('handles start on last position of first page → next participant on page 2', () => {
    // skip 31 → only 1 free on first page
    const cfg = { rows: 8, columns: 4, startRow: 8, startColumn: 4 };
    expect(calcLabelPagesNeeded(1, cfg)).toBe(1);
    expect(calcLabelPagesNeeded(2, cfg)).toBe(2);
  });

  it('returns 1 for 1 participant with no offset', () => {
    expect(calcLabelPagesNeeded(1, baseConfig)).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// sortParticipantsForLabels
// ---------------------------------------------------------------------------

const makeParticipant = (
  id: number,
  gender: string,
  squad_name: string,
  club: string
): Participant =>
  ({
    id,
    firstname: 'A',
    lastname: 'B',
    gender,
    squad_name,
    club,
    assignedCompetitions: [],
    startNumber: null,
  }) as unknown as Participant;

describe('sortParticipantsForLabels', () => {
  it('can group labels by club before squad', () => {
    const participants = [
      makeParticipant(1, 'female', 'A', 'Z'),
      makeParticipant(2, 'female', 'B', 'A'),
    ];
    expect(sortParticipantsForLabels(participants, 'club').map(p => p.id)).toEqual([2, 1]);
  });
  it('sorts by squad first and club second regardless of gender', () => {
    const p = [
      makeParticipant(1, 'female', 'Riege B', 'TSV A'),
      makeParticipant(2, 'male', 'Riege A', 'TSV Z'),
      makeParticipant(3, 'female', 'Riege A', 'TSV B'),
      makeParticipant(4, 'male', 'Riege A', 'TSV A'),
    ];
    const sorted = sortParticipantsForLabels(p);
    expect(sorted.map(participant => participant.id)).toEqual([4, 3, 2, 1]);
  });

  describe('label geometry', () => {
    it('uses the physical dimensions, gaps and printer correction', () => {
      const config = {
        rows: 8, columns: 3, width: 63.5, height: 33.9,
        marginLeft: 7.25, marginTop: 12.9, marginRight: 7.25, marginBottom: 12.9,
        gapX: 2.5, gapY: 1.2, offsetX: -0.5, offsetY: 0.8,
        startRow: 1, startColumn: 1, sortBy: 'squad' as const, showBorders: true,
      };
      expect(getLabelPosition(config, 0, 0).x).toBeCloseTo(6.75);
      expect(getLabelPosition(config, 0, 0).y).toBeCloseTo(13.7);
      expect(getLabelPosition(config, 2, 1).x).toBeCloseTo(72.75);
      expect(getLabelPosition(config, 2, 1).y).toBeCloseTo(83.9);
    });
  });

  it('sorts by squad name within same gender', () => {
    const p = [
      makeParticipant(1, 'male', 'Riege B', 'Club'),
      makeParticipant(2, 'male', 'Riege A', 'Club'),
    ];
    const sorted = sortParticipantsForLabels(p);
    expect(sorted[0].id).toBe(2);
    expect(sorted[1].id).toBe(1);
  });

  it('sorts by club within same gender and squad', () => {
    const p = [
      makeParticipant(1, 'male', 'Riege', 'TSV Z'),
      makeParticipant(2, 'male', 'Riege', 'TSV A'),
    ];
    const sorted = sortParticipantsForLabels(p);
    expect(sorted[0].id).toBe(2);
    expect(sorted[1].id).toBe(1);
  });

  it('does not mutate the original array', () => {
    const p = [
      makeParticipant(1, 'female', 'A', 'Club'),
      makeParticipant(2, 'male', 'A', 'Club'),
    ];
    const original = [...p];
    sortParticipantsForLabels(p);
    expect(p[0].id).toBe(original[0].id);
  });

  it('treats whitespace-only squad names as empty', () => {
    const p = [
      makeParticipant(1, 'male', '   ', 'Club A'),
      makeParticipant(2, 'male', 'Riege A', 'Club B'),
    ];
    const sorted = sortParticipantsForLabels(p);
    expect(sorted[0].id).toBe(1);
    expect(sorted[1].id).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// getParticipantSquadLabel
// ---------------------------------------------------------------------------

describe('getParticipantSquadLabel', () => {
  it('reads squad_name and trims it', () => {
    const participant = makeParticipant(1, 'male', '  mBlau  ', 'Club');
    expect(getParticipantSquadLabel(participant)).toBe('mBlau');
  });

  it('falls back to squadName when squad_name is missing', () => {
    const participant = ({
      ...makeParticipant(2, 'female', '', 'Club'),
      squad_name: undefined,
      squadName: 'wRot',
    } as unknown) as Participant;

    expect(getParticipantSquadLabel(participant)).toBe('wRot');
  });

  it('returns empty string for null/whitespace values', () => {
    const participant = ({
      ...makeParticipant(3, 'female', '   ', 'Club'),
      squad_name: null,
      squadName: '   ',
    } as unknown) as Participant;

    expect(getParticipantSquadLabel(participant)).toBe('');
  });
});
