import fs from 'fs/promises';

export async function exerciseFileType(file: string): Promise<string | null> {
  const handle = await fs.open(file, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
    if (bytesRead >= 3 && header[0] === 255 && header[1] === 216 && header[2] === 255) return 'image/jpeg';
    if (bytesRead >= 6 && ['GIF87a', 'GIF89a'].includes(header.subarray(0, 6).toString('ascii'))) return 'image/gif';
    if (bytesRead >= 12 && header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    if (bytesRead >= 5 && header.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    return null;
  } finally { await handle.close(); }
}
