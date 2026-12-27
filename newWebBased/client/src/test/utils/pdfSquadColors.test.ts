import { describe, expect, it, vi } from 'vitest';
import { getPdfSquadColors, pdfSquadCell } from '@/utils/pdfSquadColors';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

describe('PDF squad colors', () => {
  it('uses the configured background and text colors', () => {
    expect(pdfSquadCell('Rot', { name: 'Rot', backgroundColor: '#ff0011', textColor: '#ffffff' }))
      .toEqual({ content: 'Rot', styles: { fillColor: [255, 0, 17], textColor: [255, 255, 255] } });
  });

  it('keeps uncolored names unchanged and chooses contrast when only one color is set', () => {
    expect(pdfSquadCell('Ohne')).toBe('Ohne');
    expect(getPdfSquadColors({ name: 'Dunkel', backgroundColor: '#123456' }).textColor).toEqual([255, 255, 255]);
    expect(getPdfSquadColors({ name: 'Hell', backgroundColor: '#eeeeee' }).textColor).toEqual([0, 0, 0]);
    expect(getPdfSquadColors({ name: 'Weiss', textColor: '#ffffff' }).fillColor).toEqual([0, 0, 0]);
  });

  it('reports invalid colors rather than treating them as valid PDF colors', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(pdfSquadCell('Rot', { name: 'Rot', backgroundColor: 'bad' })).toBe('Rot');
    expect(warning).toHaveBeenCalled();
    warning.mockRestore();
  });

  it('writes the configured colors and name into a generated PDF', () => {
    const doc = new jsPDF({ compress: false });
    autoTable(doc, { body: [[pdfSquadCell('Rot', { name: 'Rot', backgroundColor: '#ff0000', textColor: '#ffffff' })]] });
    const output = doc.output();
    expect(output).toContain('(Rot)');
    expect(output).toContain('1. 0. 0. rg');
    expect(output).toMatch(/1\. g[\s\S]*\(Rot\) Tj/);
  });
});
