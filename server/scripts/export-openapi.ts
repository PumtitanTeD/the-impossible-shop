import { writeFileSync } from 'node:fs';
import { openapi } from '../src/openapi.js';

writeFileSync('openapi.json', JSON.stringify(openapi, null, 2) + '\n');
console.log(`Wrote openapi.json with ${Object.keys(openapi.paths).length} paths`);
