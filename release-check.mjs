/* Run node release-check.mjs --build after modifying styles or pool data.
 * Supports Sites checkout (dist/) and the clean public mirror (root).
 * This offline gate deliberately validates ONLY public display assets. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const top=path.dirname(fileURLToPath(import.meta.url));
const root=fs.existsSync(path.join(top,'dist','index.html'))?path.join(top,'dist'):top;
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const errors=[],check=(ok,msg)=>{if(!ok)errors.push(msg)};
function local(f){
 if(typeof f!=='string'||!f||/^(?:https?:|data:|blob:|\/)/i.test(f))return false;
 const abs=path.resolve(root,f.split(/[?#]/)[0]);
 return abs.startsWith(root+path.sep)&&fs.existsSync(abs)&&fs.statSync(abs).isFile();
}
const html=read('index.html'),styles=JSON.parse(read('styles.sources.json'));
check(Array.isArray(styles)&&styles.length>0&&new Set(styles).size===styles.length,'Styles manifest invalid');
const bundle='/* Generated from styles.sources.json; edit source files, then run node release-check.mjs --build. */\n'+styles.map(f=>'\n/* SOURCE '+f+' */\n'+read(f).trimEnd()+'\n').join('');
if(process.argv.includes('--build'))fs.writeFileSync(path.join(root,'styles.bundle.css'),bundle);
check(local('styles.bundle.css')&&read('styles.bundle.css')===bundle,'Styles bundle stale: run node release-check.mjs --build');
const linkedStyles=[...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"/g)].map(m=>m[1]);
check(linkedStyles.length===1&&linkedStyles[0].startsWith('styles.bundle.css?'),'Expected one versioned stylesheet');
const imports=[...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
for(const f of imports)check(local(f),'Missing head resource '+f);
const version=html.match(/app\.js\?v=(\d+)/)?.[1];
check(Boolean(version),'No release revision');
for(const f of imports.filter(f=>/\.(css|js)\?/.test(f)))check(f.endsWith('?v='+version),'Mixed code revisions '+f);
function verifyWebp(rel){
 if(!local(rel)||!rel.endsWith('.webp'))return;
 const b=fs.readFileSync(path.join(root,rel));
 check(b.length>20&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'&&b.readUInt32LE(4)+8===b.length,'Invalid or truncated WebP '+rel);
}
const js=fs.readdirSync(root).filter(f=>f.endsWith('.js'));
for(const f of js){const r=spawnSync(process.execPath,['--check',path.join(root,f)],{encoding:'utf8'});check(r.status===0,'JavaScript parse failed '+f+' '+(r.stderr||'').slice(0,120))}
const context={window:{}};vm.createContext(context);
for(const f of ['pool-data.js','draw.js'])vm.runInContext(read(f),context);
const pools=context.window.STARS_POOLS,draw=context.window.StarsDraw,ids=new Set();let cards=0,previewBytes=0,largest=0,packs=0;
for(const pool of pools){
 check(pool.cards.length>0,'Empty pool '+pool.id);
 for(const key of ['cover','ambient','thumb'])check(local(pool[key]),'Missing promotional '+key+' '+pool.id);
 for(const c of pool.cards){
  cards++;check(!ids.has(c.id),'Duplicate card '+c.id);ids.add(c.id);
  for(const key of ['src','preview']){check(local(c[key]),'Missing image '+c.id+' '+key);verifyWebp(c[key])}
  if(c.obfuscated){check(/-mixed\.webp$/i.test(c.src)&&/-mixed\.webp$/i.test(c.preview),'Unsafe mixed card path '+c.id)}
  if(local(c.preview)){const size=fs.statSync(path.join(root,c.preview)).size;previewBytes+=size;largest=Math.max(largest,size);check(size<=100*1024,'Preview exceeds 100 KiB '+c.id)}
 }
 for(let n=0;n<1000;n++){
  const sample=draw.draw(pool.cards,8),unique=new Set(sample.map(c=>c.id));packs++;
  check(sample.length===Math.min(8,pool.cards.length)&&unique.size===sample.length,'Incorrect pack size/duplicates '+pool.id);
  const hasSR=pool.cards.some(c=>!c.obfuscated&&c.tier==='rare');
  if(hasSR)check(sample.some(c=>!c.obfuscated&&['rare','legendary'].includes(c.tier)),'SR floor failed '+pool.id);
  if(errors.length>100)break;
 }
}
const hero=html.match(/<link rel="preload" as="image" href="([^"]+)"/)?.[1],first=pools[0];
check(hero===(first.ambient||first.cover),'First hero preload does not match default pool');
check(!fs.readdirSync(root).some(f=>/^qa-v\d|^test-fixture/i.test(f)),'QA fixtures must not ship');
const scriptBytes=js.reduce((a,f)=>a+fs.statSync(path.join(root,f)).size,0);
check(Buffer.byteLength(bundle)<=260*1024,'Combined CSS budget exceeds 260 KiB');
check(scriptBytes<=400*1024,'JavaScript budget exceeds 400 KiB');
if(errors.length){console.error('RELEASE BLOCKED',errors.slice(0,25));process.exit(1)}
console.log(JSON.stringify({result:'PASS',pools:pools.length,cards,randomPacks:packs,linkedStyles:linkedStyles.length,cssKiB:Math.round(Buffer.byteLength(bundle)/1024),jsKiB:Math.round(scriptBytes/1024),previewMeanKiB:Math.round(previewBytes/cards/1024),largestPreviewKiB:Math.ceil(largest/1024)},null,2));
