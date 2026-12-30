import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { UnifiedScoreEntry } from '@/components/UnifiedScoreEntry';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('UnifiedScoreEntry letter input', () => {
  it('rejects mixed input without saving a partial score', () => {
    const onSave = vi.fn(async () => {});
    const onChange = vi.fn();
    function Entry() {
      const [value, setValue] = useState<number | null>(12);
      return (
        <UnifiedScoreEntry
          isOpen
          onClose={vi.fn()}
          title="Wertung"
          fields={[{ id: 1, name: 'Note', sortOrder: 1, group: 0, isFinalScore: false, isStartingScore: false, enabled: true }]}
          components={[{ fieldId: 1, fieldName: 'Note', value }]}
          onChange={(_id, next) => { onChange(next); setValue(next); }}
          calculationType={2}
          onSave={onSave}
        />
      );
    }

    render(<Entry />);
    const input = screen.getByPlaceholderText('0.00');
    fireEvent.change(input, { target: { value: '12abc' } });
    expect(input).toHaveValue('12');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Buchstaben sind nicht erlaubt.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'common.save' })).toBeDisabled();
    fireEvent.change(input, { target: { value: '12,5' } });
    expect(onChange).toHaveBeenCalledWith(12.5);
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
