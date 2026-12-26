import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root));

test('glass favicon, touch icon and header links resolve to the matching image dimensions',async()=>{
  const html=await (await read('index.html')).toString();
  for(const [file,size] of [['favicon-16x16.png',16],['favicon-32x32.png',32],['favicon-48x48.png',48],['apple-touch-icon.png',180],['icon-192.png',192]]){
    assert.ok(html.includes(`branding/${file}?v=20261226-glass1`),file);
    const png=await read('branding/'+file);
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
  }
  assert.equal((html.match(/rel="manifest"/g)||[]).length,1);
  assert.equal((html.match(/rel="apple-touch-icon"/g)||[]).length,1);
  assert.ok(html.includes('Skyhaven library'));
  assert.ok(html.includes('branding/site.webmanifest'));
  assert.ok(!html.includes('20261031-family1'));
  const ico=await read('branding/favicon.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),7);
  const sizes=Array.from({length:7},(_,i)=>{const w=ico[6+i*16]||256,h=ico[7+i*16]||256;assert.equal(w,h);return `${w}x${h}`;});
  assert.ok(html.includes(`sizes="${sizes.join(' ')}"`));
});

test('manifest uses this site scope, real any and maskable icons, and preserved source hashes',async()=>{
  const manifest=JSON.parse(await read('branding/site.webmanifest'));
  assert.equal(manifest.name,'Skyhaven Resource Library');assert.equal(manifest.id,'/');assert.equal(manifest.scope,'/');assert.equal(manifest.start_url,'/#home');
  assert.deepEqual(manifest.icons.map(i=>[i.sizes,i.purpose]),[['192x192','any'],['512x512','any'],['1024x1024','any'],['192x192','maskable'],['512x512','maskable']]);
  for(const icon of manifest.icons){
    const [w,h]=icon.sizes.split('x').map(Number),png=await read(icon.src.slice(1).split('?')[0]);
    assert.equal(png.readUInt32BE(16),w);assert.equal(png.readUInt32BE(20),h);
    assert.equal(icon.type,'image/png');assert.ok(['any','maskable'].includes(icon.purpose));
    assert.ok(icon.src.endsWith('?v=20261226-glass1'));
  }
  const sources=JSON.parse(await read('branding/asset-sources.json'));
  assert.equal(sources.source,'genesis-glass-20261226/apps/skyhaven');assert.equal(sources.version,'20261226-glass1');
  assert.equal(Object.keys(sources.sourceFiles).length,10);
  for(const [file,digest] of Object.entries(sources.sourceFiles))assert.equal(sources.files[file],digest,file);
  for(const [file,digest] of Object.entries(sources.files))assert.equal(createHash('sha256').update(await read('branding/'+file)).digest('hex'),digest,file);
});
