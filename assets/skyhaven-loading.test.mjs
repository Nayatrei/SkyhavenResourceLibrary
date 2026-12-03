import test from 'node:test';
import assert from 'node:assert/strict';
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
