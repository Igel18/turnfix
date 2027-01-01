import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExerciseElementTable, type ExerciseElement } from '@turnfix/shared';
import ExerciseElementsEditor from '@/components/ExerciseElementsEditor';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});

const labels = {
  elementNumber: 'Nr.', elementContent: 'Inhalt', elementValue: 'Wert D', elementFaults: 'Fehler',
  elementDeduction: 'Abzug', elementSmall: 'k', elementMedium: 'm', elementLarge: 'g', elementSum: 'Summe D',
};

function Editor({ onChange }: { onChange: (elements: ExerciseElement[]) => void }) {
  const [elements, setElements] = useState<ExerciseElement[]>([]);
  return <ExerciseElementsEditor elements={elements} disabled={false} onChange={next => { setElements(next); onChange(next); }} />;
}

describe('exercise elements', () => {
  it('shows bold text, one deduction row per fault and the sum of the D values', () => {
    render(<ExerciseElementTable labels={labels} elements={[
      { content: 'Start **Sprung** Ende', parts: [
        { value: 0.2, faults: [
          { text: 'Fehler A', small: true, medium: false, large: false },
          { text: 'Fehler B', small: false, medium: true, large: true },
        ] },
        { value: 0.4, faults: [] },
      ] },
      { content: 'Zweites', parts: [{ value: 0.1, faults: [] }] },
    ]} />);
    expect(screen.getByText('Sprung').tagName).toBe('STRONG');
    const row = screen.getByText('Fehler B').closest('tr')!;
    expect(within(row).getAllByRole('cell').slice(-3).map(cell => cell.textContent)).toEqual(['', 'X', 'X']);
    expect(screen.getByText('Summe D: 0,7')).toBeInTheDocument();
  });

  it('creates, formats and reorders elements', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Editor onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'exerciseElements.addElement' }));
    const content = screen.getByLabelText('exerciseElements.content 1') as HTMLTextAreaElement;
    await user.type(content, 'Beispiel Sprung');
    content.setSelectionRange(9, 15);
    await user.click(screen.getByRole('button', { name: 'exerciseElements.bold 1' }));
    await user.type(screen.getByLabelText('exerciseElements.value 1.1'), '0.5');
    await user.type(screen.getByLabelText('exerciseElements.faults 1.1.1'), 'Fehler');
    await user.click(screen.getByLabelText('exerciseElements.mediumLong 1.1.1'));
    expect(onChange).toHaveBeenLastCalledWith([{ content: 'Beispiel **Sprung**', parts: [
      { value: 0.5, faults: [{ text: 'Fehler', small: false, medium: true, large: false }] },
    ] }]);
    await user.click(screen.getByRole('button', { name: 'exerciseElements.addElement' }));
    await user.click(screen.getByRole('button', { name: 'exerciseElements.moveUp 2' }));
    expect(onChange.mock.lastCall![0].map((element: ExerciseElement) => element.content)).toEqual(['', 'Beispiel **Sprung**']);
    await user.click(screen.getByRole('button', { name: 'exerciseElements.removeElement 1' }));
    expect(onChange.mock.lastCall![0]).toHaveLength(1);
  });
});
