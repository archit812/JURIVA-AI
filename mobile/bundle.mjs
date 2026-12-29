import {build} from 'esbuild'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const {outputFiles}=await build({absWorkingDir:process.cwd(),entryPoints:['workspace/app.js'],bundle:true,minify:true,write:false,platform:'browser',target:['safari17','chrome100']})
mkdirSync('build/assets',{recursive:true})
const html=readFileSync('workspace/index.html','utf8').replace('/*BUNDLE*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
writeFileSync('build/assets/index.html',html.replace('</body>',()=>'<template id="licenses">'+readFileSync('../node_modules/jsqr/LICENSE','utf8').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>'))
