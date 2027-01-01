import {build} from 'esbuild';
import {copyFile} from 'node:fs/promises';
import path from 'node:path';
const target=process.argv[2];
if(!target)throw Error('Supply the race service checkout directory');
await build({entryPoints:['service/worker.js'],outfile:path.join(target,'dist/server/index.js'),bundle:true,format:'esm',platform:'browser',target:'es2022'});
await copyFile('service/0001_championship.sql',path.join(target,'drizzle/0001_championship.sql'));
for(const name of ['0002_teams','0003_circuits','0004_convoys']){
 await copyFile('service/'+name+'.sql',path.join(target,'drizzle/'+name+'.sql'));
}
