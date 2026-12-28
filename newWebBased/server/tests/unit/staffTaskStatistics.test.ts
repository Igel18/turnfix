import { summarizeStaffTasks } from '../../src/utils/staffTaskStatistics';

describe('staff task statistics', () => {
  it('counts each imported, manual and legacy task rather than counting people', () => {
    expect(summarizeStaffTasks([{
      var_aufgabe: 'Legacy free text',
      tfx_aufgaben: [
        { tfx_aufgabentyp: { var_statistik_kategorie: 'judge' } },
        { tfx_aufgabentyp: null },
        { tfx_aufgabentyp: { var_statistik_kategorie: 'office' } },
      ],
      tfx_manuelle_aufgaben: [
        { tfx_aufgabentyp: { var_statistik_kategorie: 'helper' } },
        { tfx_aufgabentyp: { var_statistik_kategorie: 'other' } },
      ],
    }])).toEqual({ total: 6, judge: 1, helper: 1, office: 1, other: 1, unclassified: 2 });
  });
});
