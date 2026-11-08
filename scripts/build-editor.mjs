import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const result=await build({entryPoints:['src/markdown-editor.js'],outfile:'dist/markdown-editor.js',bundle:true,minify:true,format:'esm',target:['es2022'],legalComments:'linked',metafile:true});
const packages=new Set();
for(const input of Object.keys(result.metafile.inputs)){
  const parts=input.split('/'),index=parts.lastIndexOf('node_modules');if(index<0)continue;
  const end=index+(parts[index+1].startsWith('@')?3:2);packages.add(parts.slice(0,end).join('/'));
}
let notices='Third-party packages bundled into the Lilaxy description editor.\n\n';
for(const folder of [...packages].sort()){
  const pkg=JSON.parse(await readFile(path.join(folder,'package.json'),'utf8'));notices+=`${pkg.name} ${pkg.version} — ${pkg.license||'see package license'}\n`;
  for(const file of ['LICENSE','LICENSE.md','LICENSE.txt','LICENSE-MIT','license']){try{notices+=(await readFile(path.join(folder,file),'utf8'))+'\n';break;}catch{}}
  notices+='\n';
}
await writeFile('dist/EDITOR_LICENSES.txt',notices);
console.log('Built the local Markdown editor bundle and third-party notices.');
