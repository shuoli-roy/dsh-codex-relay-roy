// Standalone DSH-Codex Relay build. Uses WASM bundling: no platform post-install scripts.
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild-wasm';
const root=path.resolve(import.meta.dirname,'..');
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
const styleNames=['AdvancedDebug','CodexActivityView','CodexRelayControls','CodexStatsPills','DshCodexContextMeter','WorkspaceImportAction'];
const styleData=Object.fromEntries(styleNames.map(name=>[name,fs.readFileSync(path.join(root,'src/client',name+'.module.css'),'utf8')]));
fs.writeFileSync(path.join(root,'src/client/legacy-style-data.json'),JSON.stringify(styleData,null,2)+'\n');
const cssModules={name:'class-map-only-css-modules',setup(build){
  build.onLoad({filter:/\.module\.css$/},args=>{
   const name=path.basename(args.path,'.module.css');
   if(!Object.hasOwn(styleData,name))throw new Error('CSS module has no React style owner: '+name);
   const classes=JSON.parse(fs.readFileSync(args.path+'.classes.json','utf8'));
   return {loader:'js',contents:`export default ${JSON.stringify(classes)};`};
  });
}};
fs.mkdirSync(path.join(root,'lib'),{recursive:true});
await esbuild.build({absWorkingDir:root,entryPoints:['host-plugin.js'],outfile:'lib/host-plugin.js',bundle:true,platform:'node',format:'esm',target:'node22',sourcemap:true,external:['@deepseek-ai/*'],logLevel:'info'});
const client=await esbuild.build({absWorkingDir:root,entryPoints:['src/client/index.ts'],bundle:true,platform:'browser',format:'cjs',target:'es2022',jsx:'automatic',write:false,sourcemap:false,plugins:[cssModules],external:['@deepseek-ai/*','react','react-dom','react/jsx-runtime'],logLevel:'info'});
const code=client.outputFiles[0].text;
// The loader id is the npm package name. Keep the row id (relay-codex-host),
// preset id (relay-codex), config namespace and stored typeIds unchanged.
fs.writeFileSync(path.join(root,'lib/client.js'),`window.__ModuleLoader__.load({id:'${pkg.name}',factory:(require)=>{var module={exports:{}};var exports=module.exports;\n${code}\nreturn module.exports;}});\n`);
await esbuild.build({absWorkingDir:root,entryPoints:['typert.host.mjs'],outfile:'lib/typert.host.js',platform:'node',format:'esm',target:'node22',sourcemap:true});
console.log(`${pkg.displayName} ${pkg.version}: Host and Client built from editable sources.`);
