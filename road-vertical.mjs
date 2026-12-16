// Native road horizontal alignment and vertical profile share one cubic.
 // Horizontal curvature retains the existing production restrictions.
 // Vertical grade bounds are conservative: each subdivided derivative
 // control hull bounds the numerator and forward projected speed.
import {nativeAlignment,nativeAlignmentProblem,splitCubic} from './road-graph.mjs';
import {inspectWorldCorridor} from './world-corridors.mjs';
import {NATIVE_ROAD_RESERVE} from './construction-space.mjs';
const EPS=1e-9;
export const NATIVE_MAX_GRADE=.12;
function gradeBound(p,ux,uy,limit,depth=0){
 const v=p.slice(1).map((q,i)=>({forward:(q.x-p[i].x)*ux+(q.y-p[i].y)*uy,dz:q.z-p[i].z}));
 const min=Math.min(...v.map(q=>q.forward)),max=Math.max(...v.map(q=>Math.abs(q.dz)));
 const bound=min>EPS?max/min:Infinity;
 if(bound<=limit+EPS||depth>=12)return bound;
 // An endpoint violation already disproves the proposed bound.
 if([v[0],v[2]].some(q=>q.forward<=EPS||Math.abs(q.dz)/q.forward>limit+EPS))return bound;
 const {left,right}=splitCubic(p,.5);
 return Math.max(gradeBound(left,ux,uy,limit,depth+1),gradeBound(right,ux,uy,limit,depth+1));
}
export function makeNativeVerticalProfile(from,to,{control=null,startGrade=null,endGrade=null,maxGrade=NATIVE_MAX_GRADE}={}){
 const fail=error=>({error,points:[]});
 if(!from||!to||![from.x,from.y,from.z,to.x,to.y,to.z,maxGrade].every(Number.isFinite)||Math.abs(from.z)>32||Math.abs(to.z)>32||maxGrade<=0||maxGrade>.35)return fail('Invalid vertical road profile');
 if(control&&![control.x,control.y].every(Number.isFinite))return fail('Invalid horizontal curve control');
 const horizontal=nativeAlignment({...from,z:0},{...to,z:0},control?{...control,z:0}:null);
 if(!horizontal)return fail(nativeAlignmentProblem({...from,z:0},{...to,z:0},control?{...control,z:0}:null)||'Invalid horizontal alignment');
 const dx=to.x-from.x,dy=to.y-from.y,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L;
 const average=(to.z-from.z)/L,g0=startGrade??average,g1=endGrade??average;
 if(![g0,g1].every(Number.isFinite)||Math.abs(g0)>maxGrade+EPS||Math.abs(g1)>maxGrade+EPS)return fail('Road endpoint grade exceeds limit');
 const [a,b,c,d]=horizontal;
 const forward0=(b.x-a.x)*ux+(b.y-a.y)*uy,forward1=(d.x-c.x)*ux+(d.y-c.y)*uy;
 const points=[{...a,z:from.z},{...b,z:from.z+g0*forward0},{...c,z:to.z-g1*forward1},{...d,z:to.z}];
 const upperGrade=gradeBound(points,ux,uy,maxGrade);
 if(!Number.isFinite(upperGrade)||upperGrade>maxGrade+EPS)return {...fail('Road profile exceeds maximum grade'),upperGrade,maxGrade};
 return {error:null,points,startGrade:g0,endGrade:g1,upperGrade,maxGrade};
}
// An inspection proposal only. The existing native road persistence and
// junction machinery deliberately remains level-only until W4 integration.
export function planNativeVerticalAlignment(state,from,to,options={}){
 const profile=makeNativeVerticalProfile(from,to,options);
 if(profile.error)return profile;
 const corridor=inspectWorldCorridor(state,{points:profile.points,radius:NATIVE_ROAD_RESERVE,clearance:.05,ignore:options.ignore??[]});
 if(corridor.error)return {...profile,error:corridor.error};
 return {...profile,corridor,error:corridor.blockers.length?'Road corridor intersects existing construction':null};
}
