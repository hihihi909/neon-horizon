import {cp, mkdir, writeFile} from 'node:fs/promises';
await mkdir('_site',{recursive:true});
await cp('public','_site',{recursive:true});
await cp('node_modules/three/build/three.module.js','_site/three.js');
await cp('node_modules/three/build/three.core.js','_site/three.core.js');
await writeFile('_site/.nojekyll','');
