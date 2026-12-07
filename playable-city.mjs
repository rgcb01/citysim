import {initializeWorldTerrain} from './world-space.mjs';
import {syncCityRoadGraph} from './road-graph.mjs';
// Start with a small native street attached to the town entrance.
// The original center marker remains the compatibility network root;
// no legacy road construction is enabled.
export function createPlayableCity(fresh,buildNative,seed){
 const state=fresh(seed);state.nativeRoadOnly=true;initializeWorldTerrain(state);syncCityRoadGraph(state,{enable:true});
 const c=Math.floor(state.size/2),root=state.roadTopology?.anchors?.[c*state.size+c];
 if(root){
  const result=buildNative(state,root,{x:c+Math.min(4,Math.floor(state.size/8))+.5,y:c+.5,z:0},{section:'street'});
  if(result.error)console.warn('Starter street:',result.error);
 }
 return state;
}
