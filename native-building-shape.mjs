// Lot-fitted building footprints and deterministic minimalist appearance.
// A building may carry `shape`: a convex 4-point footprint fitted to its
// lot. Rectangle fields (x, y, width, depth, angle) remain as a compatible
// summary; every land, volume and render query uses nativeBuildingFootprint.
import {insetPolygon} from './native-block-lots.mjs';
const EPS=1e-9;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),cross=(a,b)=>a.x*b.y-a.y*b.x;
const signedArea=p=>p.reduce((s,v,i)=>{const q=p[(i+1)%p.length];return s+v.x*q.y-q.x*v.y;},0)/2;
export function convexCCW(q){
 if(!Array.isArray(q)||q.length<3)return false;
 for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length],c=q[(i+2)%q.length];if(!a||![a.x,a.y].every(Number.isFinite)||cross(sub(b,a),sub(c,b))<=1e-9)return false;}
 return true;
}
export const validBuildingShape=shape=>Array.isArray(shape)&&shape.length===4&&convexCCW(shape)&&signedArea(shape)>=.01;
export function rectangleCorners({x,y,width,depth,angle=0}){
 const c=Math.cos(angle),s=Math.sin(angle);
 return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]].map(([u,v])=>({x:x+c*u-s*v,y:y+s*u+c*v}));
}
export function nativeBuildingFootprint(b){return b.shape&&validBuildingShape(b.shape)?b.shape:rectangleCorners(b);}
// Density 1–3 setbacks: front garden, side gaps and rear yard shrink with density.
const SETBACKS={
 residential:[{front:.34,side:.14,rear:.42},{front:.18,side:.08,rear:.26},{front:.12,side:.06,rear:.16}],
 commercial:[{front:.12,side:.06,rear:.3},{front:.08,side:.06,rear:.18},{front:.08,side:.06,rear:.12}],
 industrial:[{front:.3,side:.12,rear:.2},{front:.22,side:.1,rear:.16},{front:.16,side:.08,rear:.12}]
};
/** Footprint for a lot (convex quad, first edge on the street). */
export function lotBuildingShape(lot,density=1){
 let pts=lot.polygon.map(p=>({x:p.x,y:p.y})),front=[0];
 if(lot.corner)front=[0,1];
 // Normalize to CCW; remember which edges front a street.
 if(signedArea(pts)<0){pts=[pts[1],pts[0],pts[3],pts[2]];front=front.map(i=>i===0?0:2);}
 const set=(SETBACKS[lot.zone]||SETBACKS.residential)[Math.max(1,Math.min(3,density))-1];
 const distances=pts.map((_,i)=>front.includes(i)?set.front:i===2&&!lot.corner?set.rear:set.side);
 // Shallow lots keep at least half their depth for the building.
 for(let scale=1;scale>.2;scale*=.75){
  const shape=insetPolygon(pts,distances.map(d=>d*scale));
  if(shape.length===4&&validBuildingShape(shape))return shape.map(p=>({x:p.x,y:p.y}));
 }
 return null;
}
// Compatible rectangle summary of a shape: centroid, front direction.
export function shapeSummary(shape){
 const c=shape.reduce((v,p)=>({x:v.x+p.x/4,y:v.y+p.y/4}),{x:0,y:0}),a=shape[0],b=shape[1],d=shape[3];
 return {x:c.x,y:c.y,width:Math.max(.1,Math.hypot(b.x-a.x,b.y-a.y)),depth:Math.max(.1,Math.hypot(d.x-a.x,d.y-a.y)),angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
function hash(text){let h=2166136261;for(const ch of String(text)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;}
const ZONE_OF={home:'residential',shop:'commercial',factory:'industrial'};
const PALETTE={
 residential:{walls:['#f1e8d8','#e9dcc4','#f4eee3','#e6d6c0'],roofs:['#c47e64','#8e9ca4','#b38b66','#a3705c'],trim:'#9c8a74'},
 commercial:{walls:['#dce8ec','#d2dfe4','#e8eef0','#cfd9d2'],roofs:['#c4cfd3','#b9c6c2','#ccd4d6'],glass:'#7ea6b4',trim:'#6e8d97'},
 industrial:{walls:['#d9d5ca','#cfcabe','#dcd8d0'],roofs:['#a9aea8','#b3b0a4','#9ea7a4'],accent:'#d3a24b',trim:'#857f74'}
};
// Floors in screen units (px at zoom 1) match the existing 27 px per world unit.
export const FLOOR_PX=6.5;
export function nativeBuildingAppearance(b){
 const zone=ZONE_OF[b.kind];
 if(!zone)return {zone:null,height:b.kind==='park'?1:14,roof:'flat',floors:1};
 const r=hash(b.id??(b.x+','+b.y)),density=b.density??null;
 let floors,roof;
 if(density===null){const legacy={home:14,shop:18,factory:22}[b.kind];return {zone,density,floors:1,roof:'flat',height:legacy,roofHeight:0,wall:PALETTE[zone].walls[0],roofColor:PALETTE[zone].roofs[0],glass:PALETTE[zone].glass,accent:PALETTE[zone].accent,trim:PALETTE[zone].trim,variant:0,chimney:false,legacy:true};}
 else if(zone==='residential'){floors=[1+Math.floor(r*2),3+Math.floor(r*3),8+Math.floor(r*7)][density-1];roof=density===1?(r<.55?'hip':'gable'):'flat';}
 else if(zone==='commercial'){floors=[1+Math.floor(r*2),3+Math.floor(r*4),10+Math.floor(r*11)][density-1];roof='flat';}
 else{floors=[2,3,4][density-1]+Math.floor(r*2);roof=density===1?'gable':'flat';}
 const p=PALETTE[zone],pick=(list,k)=>list[Math.floor(hash((b.id??'')+k)*list.length)%list.length];
 const roofPx=roof==='flat'?0:Math.min(12,4+FLOOR_PX*.9);
 return {zone,density,floors,roof,height:floors*FLOOR_PX+(zone==='industrial'?4:2),roofHeight:roofPx,wall:pick(p.walls,'w'),roofColor:pick(p.roofs,'r'),glass:p.glass,accent:p.accent,trim:p.trim,variant:Math.floor(r*3),chimney:zone==='industrial'&&density!==null&&r>.4};
}
export function nativeBuildingTop(b){const a=nativeBuildingAppearance(b);return (a.height+a.roofHeight)/27;}
