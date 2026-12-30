import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ScoreInputCell } from '@/pages/ScoreCapture/components/ScoreInputCell';
import type { Discipline } from '@/types/ScoreCapture.types';

describe('ScoreInputCell letter input', () => {
  it.each(['', '1*x'])('rejects letters and prevents blur/Enter autosave for formula %s', (formula) => {
    const onSave = vi.fn(async () => {});
    function Cell() {
      const [value, setValue] = useState('12');
      return (
        <ScoreInputCell
          participantId={1}
          discipline={{ int_disziplinid: 1, var_name: 'Boden', var_formel: formula } as Discipline}
          disciplineFields={[]}
          scoreValue={value}
          onScoreChange={(_participant, _discipline, next) => setValue(next)}
          onSave={onSave}
          onFieldSave={vi.fn(async () => {})}
          normalizeScoreInput={v => v}
          getScorePlaceholder={() => '0.00'}
          validation={{ isValid: true }}
        />
      );
    }

    render(<Cell />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '12abc' } });
    expect(input).toHaveValue('12');
    expect(screen.getByText(/Buchstaben sind nicht erlaubt/)).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '12,5' } });
    expect(screen.queryByText(/Buchstaben sind nicht erlaubt/)).not.toBeInTheDocument();
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledWith(1, 1, '12,5');
  });
});
