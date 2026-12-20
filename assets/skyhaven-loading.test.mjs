import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {paintLoading} from './skyhaven-loading.mjs';

test('a hidden tab with no animation frame still reaches source loading and cancels the pending frame',{timeout:1500},async()=>{
  const original={requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame};
  let cancelled;
  globalThis.requestAnimationFrame=()=>42;
  globalThis.cancelAnimationFrame=id=>{cancelled=id;};
  try{
    await paintLoading();
    const response=await fetch('data:application/octet-stream,model');
    assert.equal(await response.text(),'model');assert.equal(cancelled,42);
  }finally{Object.assign(globalThis,original);}
});

test('a normal paint frame resolves without waiting for the fallback and clears every timer',async()=>{
  const original={requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout};
  const pending=new Set();let frameCallback,cancelled;
  globalThis.setTimeout=(callback,delay)=>{const timer=original.setTimeout(()=>{pending.delete(timer);callback();},delay);pending.add(timer);return timer;};
  globalThis.clearTimeout=timer=>{pending.delete(timer);original.clearTimeout(timer);};
  globalThis.requestAnimationFrame=callback=>{frameCallback=callback;return 7;};
  globalThis.cancelAnimationFrame=id=>{cancelled=id;};
  try{
    const ready=paintLoading();frameCallback();await ready;
    assert.equal(cancelled,7);assert.equal(pending.size,0);
  }finally{Object.assign(globalThis,original);}
});

test('the binary FBX loader stops at the top-level null record before a longer footer',async()=>{
  const hooks=registerHooks({resolve(specifier,context,next){
    if(specifier==='three')return {url:new URL('../vendor/three/build/three.module.js',import.meta.url).href,shortCircuit:true};
    return next(specifier,context);
  }});
  try{
    const {FBXLoader}=await import('../vendor/three/examples/jsm/loaders/FBXLoader.js');
    for(const version of [7400,7500]){
      const wide=version>=7500, word=wide?8:4, header=3*word+1;
      const name=Buffer.from('Objects');
      const nodeEnd=27+header+name.length;
      const footer=nodeEnd+header;
      const bytes=new Uint8Array(footer+185);
      const view=new DataView(bytes.buffer);
      const offset=(at,value)=>wide?view.setBigUint64(at,BigInt(value),true):view.setUint32(at,value,true);
      bytes.set(Buffer.from('Kaydara FBX Binary  \0\x1a\0'));
      view.setUint32(23,version,true);
      offset(27,nodeEnd);
      bytes[27+3*word]=name.length;
      bytes.set(name,27+header);
      offset(footer,1);
      offset(footer+word,1);
      bytes[footer+header]=32;
      assert(new FBXLoader().parse(bytes.buffer,'').isGroup);
    }
  }finally{hooks.deregister();}
});
