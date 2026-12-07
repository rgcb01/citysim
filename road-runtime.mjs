// One runtime registry for all ES-module URL variants of the city engine.
// Derived graph data is not serialized into legacy saves.
const enabled=new WeakSet(),entries=new WeakMap();
export function enableGraphRouting(state){enabled.add(state);}
export function graphRoutingEnabled(state){return enabled.has(state);}
export function invalidateGraphRouting(state){entries.delete(state);}
export function setRoadRuntime(state,entry){entries.set(state,entry);return entry;}
export function roadRuntime(state){return entries.get(state)||null;}
export function graphDrivingNeighbors(state,k){
 const entry=entries.get(state);
 return entry?entry.directed.get(k)||[]:null;
}

export function graphMotionCurve(state,a,b){return entries.get(state)?.curves?.get(a+':'+b)||null;}

export function nativeTrafficTransition(state,a,b){return entries.get(state)?.nativeTransitions?.get(a+':'+b)||null;}
export function hasNativeTraffic(state){return !!entries.get(state)?.nativeTransitions?.size;}

export function nativePort(state,k){return entries.get(state)?.ports?.get(k)||null;}

// Surface lane topology is derived alongside the shared road graph.
export function nativeLanes(state){return entries.get(state)?.laneNetwork??null;}
