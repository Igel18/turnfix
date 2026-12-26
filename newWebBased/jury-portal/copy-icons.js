import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, '..', 'client', 'public', 'assets', 'icons');
const destination = join(root, 'public', 'assets', 'icons');

console.log(`Copying icons from ${source} to ${destination}`);
mkdirSync(dirname(destination), { recursive: true });
cpSync(source, destination, { recursive: true });
