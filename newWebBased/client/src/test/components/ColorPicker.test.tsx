import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ColorPicker } from '@/components/ColorPicker';

describe('ColorPicker', () => {
  it('selects and clears an optional color', () => {
    function Example() {
      const [color, setColor] = useState<string | null>(null);
      return <><ColorPicker label="Background" value={color} onChange={setColor} /><output>{color ?? 'none'}</output></>;
    }

    render(<Example />);
    const toggle = screen.getByRole('checkbox', { name: 'Background' });
    expect(screen.getByText('none')).toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.change(screen.getByLabelText('Background', { selector: 'input[type="color"]' }), { target: { value: '#123456' } });
    expect(screen.getByText('#123456')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByText('none')).toBeInTheDocument();
  });
});
