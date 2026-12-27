import type { EventSquad } from '@/hooks/useEventSquads';

type PdfColor = [number, number, number];

function parseColor(value: string | null | undefined): PdfColor | undefined {
  if (!value) return undefined;
  if (!/^#[0-9a-f]{6}$/i.test(value)) {
    console.warn('Invalid squad color in PDF export:', value);
    return undefined;
  }
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function luminance(color: PdfColor) {
  const channels = color.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function getPdfSquadColors(squad?: EventSquad) {
  let fillColor = parseColor(squad?.backgroundColor);
  let textColor = parseColor(squad?.textColor);
  if (fillColor && !textColor) {
    textColor = luminance(fillColor) > 0.179 ? [0, 0, 0] : [255, 255, 255];
  } else if (textColor && !fillColor && luminance(textColor) > 0.179) {
    fillColor = [0, 0, 0];
  }
  return { fillColor, textColor };
}

export function pdfSquadCell(name: string, squad?: EventSquad) {
  const { fillColor, textColor } = getPdfSquadColors(squad);
  if (!fillColor && !textColor) return name;
  return {
    content: name,
    styles: { ...(fillColor && { fillColor }), ...(textColor && { textColor }) },
  };
}
