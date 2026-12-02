/**
 * npm run db:types — regenerate lib/types/supabase.ts from the live database schema.
 *
 * Needs the Supabase CLI signed in (npx supabase login). Project: SUPABASE_PROJECT_REF, else the
 * House Pros Hub project. Run it after every migration you apply.
 *
 * What it keeps from the current file, because the generator cannot know it:
 *  - narrowed columns: a column typed as a set of values ('draft' | 'sent' …) or a named type
 *    (HubFeedKind) stays narrowed where the generator says plain `string` (they match the CHECK
 *    constraints in the migrations);
 *  - display_id is optional on insert (a BEFORE INSERT trigger fills it, migration 067);
 *  - the two unions at the top and the short aliases at the end (Profile, Business, …).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const TARGET = 'lib/types/supabase.ts';
const PROJECT = process.env.SUPABASE_PROJECT_REF || 'pnwsavbxhbwhwyefccih';

const current = readFileSync(TARGET, 'utf8').replace(/\r\n/g, '\n');
const generated = execFileSync(
  process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['--yes', 'supabase@latest', 'gen', 'types', 'typescript', '--project-id', PROJECT, '--schema', 'public'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32', maxBuffer: 64 * 1024 * 1024 }
).replace(/\r\n/g, '\n').trimEnd();
if (!generated.includes('export type Database')) throw new Error('Supabase CLI did not return types.');

// Hand-kept parts of the current file.
const unions = ['BillboardSlideKind', 'HubFeedKind'].map((name) => {
  const match = current.match(new RegExp(`export type ${name} =[\\s\\S]*?;\\n`));
  if (!match) throw new Error(`${name} not found in ${TARGET}`);
  return match[0].trimEnd();
});
const aliasStart = current.indexOf('export type Profile = ');
if (aliasStart < 0) throw new Error(`Aliases not found in ${TARGET}`);
const aliases = current.slice(aliasStart).trimEnd();

// Narrowed columns in the current file: table.column -> type (without null).
const PLAIN = /^(string|number|boolean|Json|NonNullable<Json>|null|undefined|\s|\||\[\])+$/;
const narrowed = new Map();
for (const table of current.matchAll(/^      ([a-z_0-9]+): \{\n        Row: \{\n([\s\S]*?)\n        \};?\n/gm)) {
  for (const column of table[2].matchAll(/^          ([a-z_0-9]+)\??: ([^;\n]+);?$/gm)) {
    const type = column[2].trim();
    if (PLAIN.test(type)) continue;
    const withoutNull = type.split('|').map((part) => part.trim()).filter((part) => part !== 'null').join(' | ');
    if (!withoutNull || /\{|Record|Array|\[\]/.test(withoutNull)) continue;
    narrowed.set(`${table[1]}.${column[1]}`, withoutNull);
  }
}

let narrowedCount = 0;
const body = generated
  .replace(/(\n        Insert: \{\n[\s\S]*?\n        \})/g, (block) => block.replace(/\n          display_id: string\n/, '\n          display_id?: string\n'))
  .replace(/^      ([a-z_0-9]+): \{\n([\s\S]*?)\n        Relationships: /gm, (block, table) =>
    block.replace(/^(          )([a-z_0-9]+)(\??): string( \| null)?$/gm, (line, indent, column, optional, nullable) => {
      const type = narrowed.get(`${table}.${column}`);
      if (!type) return line;
      narrowedCount += 1;
      return `${indent}${column}${optional}: ${type}${nullable ?? ''}`;
    })
  );

const header = `/**
 * Supabase database types, generated from the live schema. Do not edit the Database type by hand:
 * run \`npm run db:types\` after a migration (scripts/db-types.mjs). The narrowed columns, the two
 * unions below and the short aliases at the end are kept by that script.
 */

${unions.join('\n\n')}
`;
writeFileSync(TARGET, `${header}\n${body}\n\n${aliases}\n`);
console.log(`${TARGET}: ${narrowed.size} narrowed columns kept (${narrowedCount} places).`);
