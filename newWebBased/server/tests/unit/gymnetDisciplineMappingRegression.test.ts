/**
 * Regression test for Issue #123: Gerätezuordnung beim GymNet Import stimmt nicht
 *
 * Bug: When importing GymNet data, gymnastics disciplines were incorrectly mapped
 * to swimming/artistic gymnastics disciplines (e.g. "50m Schmetterling", "Reifen", etc.)
 * because the old name-based fallback matched wrong database rows.
 *
 * Fix: The import now uses precise wedDisNr/wedDisID-based mapping with gender validation.
 * Name-based matching is only used for suggestions (not auto-linking) when no XML device data exists.
 *
 * This test verifies that the 6 male apparatus (Sechskampf) and 4 female apparatus
 * are correctly resolved via wedDisNr codes, and that unrelated disciplines
 * (swimming, rhythmic gymnastics) are never matched.
 */

import {
  wedDisNrToTurnFixId,
  turnFixIdToWedDisNr,
  clearMappingCache,
  getExpectedDisciplineCount,
  detectGenderFromName,
  matchesLevel,
  detectLevelFromDevices,
} from '../../src/utils/gymnetMapping';
import { DISCIPLINE_IDS, DISCIPLINE_NAMES } from '../../src/utils/gymnetDisciplineIds';

describe('Issue #123 regression – GymNet discipline mapping must not cross sport boundaries', () => {
  afterEach(() => {
    clearMappingCache();
  });

  // ==========================================================================
  // Male Sechskampf: 6 apparatus via wedDisNr Kür codes (100–150)
  // Issue #123 reported these were mapped to swimming disciplines instead
  // ==========================================================================
  describe('Male Sechskampf – wedDisNr Kür codes 100–150', () => {
    const maleKuerCodes: Array<[string, number, string]> = [
      // [wedDisNr, expected TurnFix preset ID, expected name]
      ['100', DISCIPLINE_IDS.BODEN_M_KUER, 'Boden m. Kür'],
      ['110', DISCIPLINE_IDS.P_PFERD_KUER, 'P.-Pferd Kür'],
      ['120', DISCIPLINE_IDS.RINGE_M, 'Ringe m.'],
      ['130', DISCIPLINE_IDS.SPRUNG_M_KUER, 'Sprung m. Kür'],
      ['140', DISCIPLINE_IDS.PAR_BARREN_KUER, 'Par.-Barren Kür'],
      ['150', DISCIPLINE_IDS.RECK_M_KUER, 'Reck m. Kür'],
    ];

    it.each(maleKuerCodes)('wedDisNr=%s maps to correct gymnastics discipline (ID=%d, "%s")',
      (code, expectedId, expectedName) => {
        const mappedId = wedDisNrToTurnFixId(code);
        expect(mappedId).toBe(expectedId);
      }
    );

    it('all 6 male Kür apparatus are distinct (no cross-mapping)', () => {
      const ids = maleKuerCodes.map(([, id]) => id);
      expect(new Set(ids).size).toBe(6);
    });

    it('none of the 6 mapped IDs correspond to swimming/rhythmic disciplines', () => {
      const ids = maleKuerCodes.map(([, id]) => id);
      // All IDs must be in the DISCIPLINE_IDS range for gymnastics (1-83)
      for (const id of ids) {
        expect(id).toBeGreaterThanOrEqual(1);
        expect(id).toBeLessThanOrEqual(83);
        // The name must NOT contain swimming/rhythmic keywords
        const name = DISCIPLINE_NAMES[id];
        if (name) {
          const lower = name.toLowerCase();
          expect(lower).not.toContain('schmetterling'); // butterfly (swimming)
          expect(lower).not.toContain('lauf');           // running
          expect(lower).not.toContain('reifen');          // hoop (rhythmic)
          expect(lower).not.toContain('band');            // ribbon (rhythmic)
          expect(lower).not.toContain('keule');           // club (rhythmic)
        }
      }
    });
  });

  // ==========================================================================
  // Female Vierkampf: 4 apparatus via wedDisNr Kür codes (160–190)
  // Issue #123 also reported female disciplines were wrong
  // ==========================================================================
  describe('Female Vierkampf – wedDisNr Kür codes 160–190', () => {
    const femaleKuerCodes: Array<[string, number, string]> = [
      ['160', DISCIPLINE_IDS.SPRUNG_W_KUER, 'Sprung w. Kür'],
      ['170', DISCIPLINE_IDS.STUFENBARREN, 'Stufenbarren'],
      ['180', DISCIPLINE_IDS.SCHWEBEBALKEN, 'Schwebebalken'],
      ['190', DISCIPLINE_IDS.BODEN_W_KUER, 'Boden w. Kür'],
    ];

    it.each(femaleKuerCodes)('wedDisNr=%s maps to correct female gymnastics discipline (ID=%d, "%s")',
      (code, expectedId, expectedName) => {
        const mappedId = wedDisNrToTurnFixId(code);
        expect(mappedId).toBe(expectedId);
      }
    );

    it('all 4 female Kür apparatus are distinct', () => {
      const ids = femaleKuerCodes.map(([, id]) => id);
      expect(new Set(ids).size).toBe(4);
    });

    it('none of the 4 mapped IDs correspond to swimming/rhythmic disciplines', () => {
      const ids = femaleKuerCodes.map(([, id]) => id);
      for (const id of ids) {
        expect(id).toBeGreaterThanOrEqual(1);
        expect(id).toBeLessThanOrEqual(83);
        const name = DISCIPLINE_NAMES[id];
        if (name) {
          const lower = name.toLowerCase();
          expect(lower).not.toContain('schmetterling');
          expect(lower).not.toContain('brust');    // breaststroke (swimming)
          expect(lower).not.toContain('bank');     // "Bank" was erroneously imported
        }
      }
    });
  });

  // ==========================================================================
  // Male LK1 codes: ensure level-specific mapping works for all 6 apparatus
  // ==========================================================================
  describe('Male LK1 – wedDisNr codes 101–151', () => {
    const maleLK1Codes: Array<[string, number]> = [
      ['101', DISCIPLINE_IDS.BODEN_M_LK1],
      ['111', DISCIPLINE_IDS.P_PFERD_LK1],
      ['121', DISCIPLINE_IDS.RINGE_LK1],
      ['131', DISCIPLINE_IDS.SPRUNG_M_LK1],
      ['141', DISCIPLINE_IDS.PAR_BARREN_LK1],
      ['151', DISCIPLINE_IDS.RECK_M_LK1],
    ];

    it.each(maleLK1Codes)('wedDisNr=%s → ID %d', (code, expectedId) => {
      expect(wedDisNrToTurnFixId(code)).toBe(expectedId);
    });
  });

  // ==========================================================================
  // Female LK1 codes: ensure level-specific mapping works for all 4 apparatus
  // ==========================================================================
  describe('Female LK1 – wedDisNr codes 161–191', () => {
    const femaleLK1Codes: Array<[string, number]> = [
      ['161', DISCIPLINE_IDS.SPRUNG_W_LK1],
      ['171', DISCIPLINE_IDS.STUFENBARREN_LK1],
      ['181', DISCIPLINE_IDS.SCHWEBEBALKEN_LK1],
      ['191', DISCIPLINE_IDS.BODEN_W_LK1],
    ];

    it.each(femaleLK1Codes)('wedDisNr=%s → ID %d', (code, expectedId) => {
      expect(wedDisNrToTurnFixId(code)).toBe(expectedId);
    });
  });

  // ==========================================================================
  // Base DTB codes: legacy 200–290 range used by TurnFixImport.exe
  // ==========================================================================
  describe('Base DTB codes 200–290', () => {
    const baseCodes: Array<[string, number, string]> = [
      ['200', DISCIPLINE_IDS.BODEN, 'Boden'],
      ['210', DISCIPLINE_IDS.PAUSCHENPFERD, 'Pauschenpferd'],
      ['220', DISCIPLINE_IDS.RINGE, 'Ringe'],
      ['230', DISCIPLINE_IDS.SPRUNG, 'Sprung'],
      ['240', DISCIPLINE_IDS.BARREN, 'Barren'],
      ['250', DISCIPLINE_IDS.RECK, 'Reck'],
      ['260', DISCIPLINE_IDS.SPRUNG_W, 'Sprung w'],
      ['270', DISCIPLINE_IDS.STUFENBARREN, 'Stufenbarren'],
      ['280', DISCIPLINE_IDS.SCHWEBEBALKEN, 'Schwebebalken'],
      ['290', DISCIPLINE_IDS.BODEN_W, 'Boden w'],
    ];

    it.each(baseCodes)('DTB code %s → ID %d ("%s")', (code, expectedId, expectedName) => {
      expect(wedDisNrToTurnFixId(code)).toBe(expectedId);
    });
  });

  // ==========================================================================
  // Reverse mapping: TurnFix ID → wedDisNr (used by XML export)
  // ==========================================================================
  describe('Reverse mapping: TurnFix ID → wedDisNr', () => {
    it('base apparatus round-trip via DTB codes', () => {
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.BODEN)).toBe(200);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.PAUSCHENPFERD)).toBe(210);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.RINGE)).toBe(220);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.SPRUNG)).toBe(230);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.BARREN)).toBe(240);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.RECK)).toBe(250);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.STUFENBARREN)).toBe(270);
      expect(turnFixIdToWedDisNr(DISCIPLINE_IDS.SCHWEBEBALKEN)).toBe(280);
    });
  });

  // ==========================================================================
  // Competition name parsing: must correctly detect gender and discipline count
  // ==========================================================================
  describe('Competition name parsing (no cross-sport confusion)', () => {
    it('detects male Sechskampf', () => {
      expect(detectGenderFromName('Gerätsechskampf m (17-18Jahre)')).toBe('male');
      expect(getExpectedDisciplineCount('Gerätsechskampf m')).toBe(6);
    });

    it('detects female Vierkampf', () => {
      expect(detectGenderFromName('Gerätvierkampf w (9-10Jahre)')).toBe('female');
      expect(getExpectedDisciplineCount('Gerätvierkampf w')).toBe(4);
    });

    it('detects Kür level from device data', () => {
      expect(detectLevelFromDevices([{ code: 100 }])).toBe('Kür');
      expect(detectLevelFromDevices([{ code: 160 }])).toBe('Kür');
      expect(detectLevelFromDevices([{ name: 'Boden m. Kür' }])).toBe('Kür');
    });

    it('matchesLevel does not false-positive on "Sprung" or "Pauschenpferd"', () => {
      // This was the root cause of #123: naive includes('p') matched "Sprung"/"Pauschenpferd"
      expect(matchesLevel('Sprung', 'P')).toBe(false);
      expect(matchesLevel('Pauschenpferd', 'P')).toBe(false);
      expect(matchesLevel('Sprung m. Kür', 'P')).toBe(false);
    });
  });

  // ==========================================================================
  // Unknown/invalid wedDisNr codes must return null (not a wrong discipline)
  // ==========================================================================
  describe('Unknown codes return null (no silent mis-mapping)', () => {
    it('returns null for unassigned codes', () => {
      expect(wedDisNrToTurnFixId(999)).toBeNull();
      expect(wedDisNrToTurnFixId(0)).toBeNull();
      expect(wedDisNrToTurnFixId('abc')).toBeNull();
      expect(wedDisNrToTurnFixId(-1)).toBeNull();
    });
  });
});
