import { readFileSync } from 'node:fs';
import { readSchema } from 'consequitur';
import { BASE_KIT } from 'consequitur-base-kit';

const read = readSchema(JSON.parse(readFileSync(new URL('../../../cases/release-2/schema.json', import.meta.url), 'utf8')), BASE_KIT);
if (read.problems.length > 0) throw new Error(read.problems.join('\n'));
export const schema = read.schema;
