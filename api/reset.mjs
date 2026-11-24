// Restores the sample data: copies api/db.seed.json over api/db.json.
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const folder = dirname(fileURLToPath(import.meta.url));
copyFileSync(join(folder, 'db.seed.json'), join(folder, 'db.json'));
console.log('Sample data restored (api/db.json).');
