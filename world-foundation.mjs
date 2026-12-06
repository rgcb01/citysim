// Read-only shared earthwork and foundation planning. No terrain samples
// are changed until a later operation can apply an exact boundary-conforming
// cut or a separately represented solid foundation.
import {worldPolygonBounds} from './world-space.mjs';
import {validConvex,nativeWorldVolumes} from './world-volumes.mjs';
import {inspectTerrainEarthwork,inspectTerrainVolume} from './world-terrain-volume.mjs';
import {convexFootprintsOverlap,parcelPolygon} from './construction-space.mjs';
const EPS=1e-8;
function legacyBlockers(state,polygon){
 const b=worldPolygonBounds(polygon),n=state.size,ids=[];
 for(let y=Math.floor(b.yMin);y<Math.ceil(b.yMax);y++)for(let x=Math.floor(b.xMin);x<Math.ceil(b.xMax);x++){
  const k=y*n+x,t=state.tiles[k];
  if(t&&(t.kind||t.zone||t.urbanOwner!==undefined||t.wallEast||t.wallSouth||t.overpass||t.roadDeck)&&convexFootprintsOverlap(polygon,parcelPolygon(x,y)))ids.push(k);
 }
 return ids;
}
export function planWorldFoundation(state,{polygon,mode='balanced',level,depth=.15,maxCut=2,maxFill=2,clearance=.05}={}){
 const fail=(error,details={})=>({error,cost:0,...details});
 if(!validConvex(polygon)||!['balanced','raised','fixed'].includes(mode)||![depth,maxCut,maxFill,clearance].every(Number.isFinite)||depth<=0||depth>4||maxCut<0||maxFill<0||clearance<0||mode==='fixed'&&!Number.isFinite(level))return fail('Invalid foundation parameters');
 const base=inspectTerrainEarthwork(state,{polygon,level:0});
 if(base.error)return fail(base.error);
 const z=mode==='balanced'?Math.max(base.meanHeight,base.waterLevel):mode==='raised'?Math.max(base.maxHeight,base.waterLevel):level;
 if(z<base.waterLevel-EPS)return fail('Foundation platform is below water');
 const work=inspectTerrainEarthwork(state,{polygon,level:z}),cutDepth=Math.max(0,work.maxHeight-z),fillDepth=Math.max(0,z-work.minHeight);
 if(work.wetArea>EPS)return fail('Foundation needs dry land', {work,level:z});
 if(cutDepth>maxCut+EPS||fillDepth>maxFill+EPS)return fail('Foundation exceeds earthwork limits',{work,level:z,cutDepth,fillDepth});
 // Reserve the entire affected vertical envelope, including soil to cut,
 // supporting fill and foundation thickness below the platform.
 const reservation={polygon,zMin:Math.min(work.minHeight,z-depth),zMax:Math.max(work.maxHeight,z)+.01};
 const blockers=nativeWorldVolumes(state).queryPrism({...reservation,clearance});
 const legacy=legacyBlockers(state,polygon);
 const cost=Math.ceil(work.cut*30+work.fill*25+work.footprintArea*depth*80);
 const result={mode,level:z,work,cutDepth,fillDepth,reservation,blockers,legacy,cost};
 if(blockers.length||legacy.length)return {...result,error:'Foundation intersects existing construction'};
 if(!Number.isFinite(state.money)||state.money<cost)return {...result,error:'Not enough funds'};
 return {...result,error:null};
}
export function planWorldExcavation(state,{polygon,zMin,zMax,mode='open',minCover=.25,clearance=.05}={}){
 const fail=(error,details={})=>({error,cost:0,...details});
 if(!['open','buried'].includes(mode)||![minCover,clearance].every(Number.isFinite)||minCover<0||clearance<0)return fail('Invalid excavation parameters');
 const volume=inspectTerrainVolume(state,{polygon,zMin,zMax});
 if(volume.error)return fail(volume.error);
 const earth=inspectTerrainEarthwork(state,{polygon,level:zMin});
 // Open cuts must reach the surface across the full footprint; buried
 // cavities must retain cover everywhere. Neither is applied by this API.
 if(mode==='open'&&zMax<volume.maxHeight-EPS)return fail('Open excavation must reach terrain surface',{volume});
 if(mode==='buried'&&volume.minCover<minCover-EPS)return fail('Insufficient terrain cover',{volume});
 if(mode==='open'&&(earth.wetArea>EPS||zMin<earth.waterLevel-EPS))return fail('Open excavation would intersect water',{volume});
 if(volume.solidVolume<=EPS)return fail('No solid terrain to excavate',{volume});
 const reservation={polygon,zMin,zMax},blockers=nativeWorldVolumes(state).queryPrism({...reservation,clearance}),legacy=legacyBlockers(state,polygon);
 const cost=Math.ceil(volume.solidVolume*(mode==='buried'?75:30));
 const result={mode,volume,reservation,blockers,legacy,cost};
 if(blockers.length||legacy.length)return {...result,error:'Excavation intersects existing construction'};
 if(!Number.isFinite(state.money)||state.money<cost)return {...result,error:'Not enough funds'};
 return {...result,error:null};
}
