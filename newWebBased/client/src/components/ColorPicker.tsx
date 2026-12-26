import { useId } from 'react';

interface ColorPickerProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

export function ColorPicker({ label, value, onChange, disabled = false }: ColorPickerProps) {
  const id = useId();

  return (
    <div className="flex items-center gap-2 text-sm text-gray-700">
      <input
        id={id}
        type="checkbox"
        checked={value !== null}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked ? '#000000' : null)}
      />
      <label htmlFor={id}>{label}</label>
      {value !== null && (
        <input
          type="color"
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-gray-300"
        />
      )}
    </div>
  );
}
