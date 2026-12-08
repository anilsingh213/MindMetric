'use strict';
const fs=require('node:fs');
const zlib=require('node:zlib');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const budgets=[
 {file:'index.html',limit:350*1024},
 {file:'mindmetric-api.js',limit:200*1024},
 {file:'mindmetric-features.js',limit:500*1024},
 {file:'mindmetric-assessment-v2.js',limit:100*1024},
 {file:'mindmetric-assessment-v2.css',limit:100*1024},
 {file:'mindmetric-settings.js',limit:200*1024},
 {file:'game-zone.js',limit:400*1024},
 {file:'mindmetric-ux.css',limit:400*1024},
 {file:'mindmetric-arcade.css',limit:300*1024}
];
let failed=false;
for(const item of budgets){
 const full=path.join(root,item.file);
 if(!fs.existsSync(full)){console.error('Missing budget asset: '+item.file);failed=true;continue;}
 const data=fs.readFileSync(full),gzip=zlib.gzipSync(data,{level:9});
 console.log(item.file+': '+data.length+' bytes ('+gzip.length+' bytes gzip), budget '+item.limit);
 if(data.length>item.limit){console.error('Performance budget exceeded: '+item.file);failed=true;}
}
if(failed)process.exitCode=1;
