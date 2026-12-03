export const MAX_ELEVATION=12;
export function generateTerrain(seed,N=24){
 const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
 const base=hash(seed);
 const rnd=(x,y,salt)=>{let h=(base^Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(salt,1274126177))|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
 const smooth=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
 function noise(x,y,scale,salt){const a=x/scale,b=y/scale,i=Math.floor(a),j=Math.floor(b),u=smooth(a-i),v=smooth(b-j);return mix(mix(rnd(i,j,salt),rnd(i+1,j,salt),u),mix(rnd(i,j+1,salt),rnd(i+1,j+1,salt),u),v);}
 const center=Math.floor(N/2),scale=N/24,oreX=N-Math.round(6*scale)+Math.floor(rnd(2,1,7)*3)-1,oreY=Math.round((4+Math.floor(rnd(1,2,7)*5))*scale);
 // Broad underground fields are independent of surface appearance.
 const deposits={stone:[oreX,oreY,5,11],coal:[Math.floor(N*.58),Math.floor(N*(.25+.45*rnd(4,2,12))),6,12],iron:[Math.floor(N*.77),Math.floor(N*(.30+.50*rnd(3,5,13))),5,13],oil:[Math.floor(N*.42),Math.floor(N*(.50+.28*rnd(6,3,14))),6,14]};
 function geology(x,y,water){
  const fields={};
  for(const [name,[cx,cy,radius,salt]] of Object.entries(deposits)){
   const distance=Math.hypot(x-cx,y-cy);
   const core=Math.max(0,1-distance/(radius*scale));
   const background=noise(x,y,6,salt);
   fields[name]=water?0:Math.max(0,Math.min(100,Math.round(80*core+20*background)));
  }
  return fields;
 }
 const tiles=[];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const coast=Math.round((2+Math.floor(noise(0,y,5*scale,1)*4))*Math.sqrt(scale)),heightNoise=.7*noise(x,y,7,2)+.3*noise(x,y,3,3);
  const starter=Math.abs(x-center)<=(N>24?5:2)&&Math.abs(y-center)<=(N>24?5:2);
  const water=x<coast&&!starter,shore=!water&&x===coast;
  let elevation=water||shore||starter?0:Math.max(0,Math.min(3,Math.floor((heightNoise-.33)*5)));
  if(N>24&&!water&&!shore&&!starter){
   // Broad rolling hills and ridges, with smaller-scale undulation and a
   // gradual approach to the coastal plain and flat starter plateau.
   const regional=.58*noise(x,y,32,30)+.27*noise(x,y,15,31)+.15*noise(x,y,7,32);
   const ridge=Math.max(0,1-Math.abs(noise(x,y,24,33)-.5)*4);
   const relief=Math.max(0,(regional-.25)*15+ridge*2.5);
   const starterDistance=Math.max(Math.abs(x-center),Math.abs(y-center));
   const approach=smooth(Math.min(1,Math.max(0,(starterDistance-5)/12)));
   const coastal=smooth(Math.min(1,Math.max(0,(x-coast)/10)));
   elevation=Math.max(0,Math.min(MAX_ELEVATION,Math.round(relief*approach*coastal)));
  }
  let terrain=water?"water":shore?"sand":"grass";
  if(!water&&!shore&&!starter){
   if(noise(x,y,4,4)>.53)terrain="forest";
  }
  const fields=geology(x,y,water);
  // Surface suitability is a continuous field, not a harvestable tile.
  const farmCore=Math.max(0,1-Math.hypot(x-Math.floor(N*.42),y-Math.floor(N*.33))/(8*scale));
  const forestCore=Math.max(0,1-Math.hypot(x-Math.floor(N*.76),y-Math.floor(N*.67))/(8*scale));
  const bounded=v=>Math.max(0,Math.min(100,Math.round(v)));
  fields.crops=water?0:bounded(20+45*noise(x,y,7,21)+55*farmCore-(N>24?2.5:8)*elevation-(shore?20:0));
  fields.timber=water?0:bounded(12+45*noise(x,y,6,22)+65*forestCore+(terrain==="forest"?15:0)-(shore?15:0));
  tiles.push({terrain,elevation,kind:null,geology:fields});
 }
 return tiles;
}
