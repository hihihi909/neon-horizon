import {cp,mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
await mkdir('_site',{recursive:true});
await cp('public','_site',{recursive:true});
await cp('node_modules/three/build/three.module.js','_site/three.js');
await cp('node_modules/three/build/three.core.js','_site/three.core.js');
const version=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const assetVersion=version.slice(0,12);
let page=await readFile('_site/index.html','utf8');
page=page.replace('name="neon-build" content="dev"','name="neon-build" content="'+version+'"').replace(/(href|src)="\.\/([\w-]+\.css|game\.js)(?:\?[^"]*)?"/g,(_,attr,file)=>attr+'="./'+file+'?v='+assetVersion+'"');
await writeFile('_site/index.html',page);
for(const file of (await readdir('_site')).filter(name=>name.endsWith('.js'))){
 const source=await readFile('_site/'+file,'utf8');
 const revised=source.replace(/(\bfrom\s*)(['"])(\.\/[^?'"]+\.js)(?:\?[^'"]*)?\2/g,(_,prefix,quote,path)=>prefix+quote+path+'?v='+assetVersion+quote);
 if(source!==revised)await writeFile('_site/'+file,revised);
}
await writeFile('_site/version.json',JSON.stringify({version}));
const files=(await readdir('_site')).filter(name=>name.endsWith('.js')&&name!=='sw.js');
const offlineAssets=['index.html','version.json','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png',...(await readdir('_site')).filter(name=>name.endsWith('.css')).map(name=>name+'?v='+assetVersion),...files.map(name=>name+'?v='+assetVersion)];
const workerTemplate=await readFile('scripts/offline-worker.js','utf8');
await writeFile('_site/sw.js',workerTemplate.replace('__NEON_BUILD__',version).replace('__NEON_ASSETS__',JSON.stringify(offlineAssets)));
await writeFile('_site/.nojekyll','');

