// Bounded, transient history of authoritative world data; renderer and
// graph runtime caches are regenerated when restoring a new state object.
export function createSandboxHistory({maxEntries=12,maxChars=32000000}={}){
 const past=[],future=[];let chars=0;
 function trim(stack){
  while(stack.length>maxEntries||chars>maxChars&&stack.length>1)chars-=stack.shift().length;
 }
 function clearStack(stack){while(stack.length)chars-=stack.pop().length;}
 function push(stack,value){stack.push(value);chars+=value.length;trim(stack);}
 function pop(stack){const value=stack.pop();if(value!==undefined)chars-=value.length;return value;}
 return {
  snapshot:state=>JSON.stringify(state),
  record(before){if(typeof before!=='string')return;clearStack(future);push(past,before);},
  undo(state){if(!past.length)return null;const prior=pop(past);push(future,JSON.stringify(state));return JSON.parse(prior);},
  redo(state){if(!future.length)return null;const next=pop(future);push(past,JSON.stringify(state));return JSON.parse(next);},
  clear(){clearStack(past);clearStack(future);},
  get canUndo(){return past.length>0;},get canRedo(){return future.length>0;}
 };
}
