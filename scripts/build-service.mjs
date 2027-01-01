import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
import path from 'node:path';
const target=process.argv[2];
if(!target)throw Error('Supply the race service checkout directory');
await build({entryPoints:['service/worker.js'],outfile:path.join(target,'dist/server/index.js'),bundle:true,format:'esm',platform:'browser',target:'es2022'});
await copyFile('service/0001_championship.sql',path.join(target,'drizzle/0001_championship.sql'));
await copyFile('service/0002_teams.sql',path.join(target,'drizzle/0002_teams.sql'));
