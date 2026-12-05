import {createRoadGraph} from './road-graph.mjs';
import {makeGraphFixture,snapLabPoint,drawLabRoad,LAB_OBSTACLES,makeStructureFixture,drawLabStructure} from './graph-lab-model.mjs';
const $=id=>document.getElementById(id),svg=$('map'),world=$('world');
let graph=makeGraphFixture(),history=[],mode='straight',points=[],cursor=null;
const node=(tag,attrs)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);world.append(el);return el;};
const xy=p=>p.x+' '+p.y;
const path=(d,stroke,width,extra={})=>node('path',{d,stroke,'stroke-width':width,fill:'none','stroke-linecap':'round','stroke-linejoin':'round',...extra});
const dot=(p,r,fill,stroke='#f3f1df')=>node('circle',{cx:p.x,cy:p.y,r,fill,stroke,'stroke-width':.035});
const opts=()=>({snap:$('snap').checked,width:Number($('width').value),oneWay:$('oneway').checked,obstacles:LAB_OBSTACLES});
function pointer(e){const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());const z=mode==='bridge'||mode==='tunnel'?0:mode==='ramp'&&points.length?Number($('end-height').value):Number($('height').value);return p.x>=0&&p.x<=28&&p.y>=0&&p.y<=18?{x:p.x,y:p.y,z}:null;}
function snapped(p){return snapLabPoint(graph,p,opts());}
const structural=()=>['ramp','bridge','tunnel'].includes(mode);
const attempt=(a,b,c)=>structural()?drawLabStructure(graph,a,b,{...opts(),structure:mode,level:Math.max(1,Math.abs(Number($('height').value)))}):drawLabRoad(graph,a,b,{...opts(),control:mode==='curve'?c:null});
const fixture=()=>$('scenario').value==='structures'?makeStructureFixture():makeGraphFixture();
function status(message){$('status').textContent=message??(!points.length?'Click a start point':mode==='curve'&&points.length===1?'Click the curve control point':'Click an endpoint to build');}
function render(){
 world.replaceChildren();const data=graph.serialize(),nodes=new Map(data.nodes.map(n=>[n.id,n]));
 for(const b of LAB_OBSTACLES){node('rect',{x:b.xMin,y:b.yMin,width:b.xMax-b.xMin,height:b.yMax-b.yMin,fill:'#c7b69c',stroke:'#766d5b','stroke-width':.06,rx:.06});node('rect',{x:b.xMin+.18,y:b.yMin+.18,width:b.xMax-b.xMin-.36,height:b.yMax-b.yMin-.36,fill:'#ded0b4',stroke:'#9a856e','stroke-width':.04});}
 $('preview-status').textContent='';
 const edges=data.edges.slice().sort((a,b)=>nodes.get(a.from).z+nodes.get(a.to).z-nodes.get(b.from).z-nodes.get(b.to).z);
 for(const e of edges){
  const [a,b,c,d]=graph.edgePoints(e.id),curve='M'+xy(a)+' C'+xy(b)+' '+xy(c)+' '+xy(d),z=(a.z+d.z)/2,ramp=Math.abs(a.z-d.z)>.001;
  if(z>0)path(curve,'#52644a55',e.width+.22,{transform:'translate(.1 .16)'});
  path(curve,z>0?'#d5e4e8':'#e1e1d0',e.width+.16);
  path(curve,ramp?'#687b78':z>0?'#516e82':z<0?'#756b8c':'#515d60',e.width,z<0&&!ramp?{'stroke-dasharray':'.22 .12'}:{});
  if(ramp)path(curve,'#d3b684',.09,{'stroke-dasharray':'.09 .19'});
  path(curve,'#e5e1c7',.035,{'stroke-dasharray':'.18 .12'});
  if(ramp||z!==0){const label=node('text',{x:(a.x+d.x)/2+.4,y:(a.y+d.y)/2,fill:'#273b34','font-size':.25,'paint-order':'stroke',stroke:'#e7ebd9','stroke-width':.07});label.textContent=ramp?(a.z+' → '+d.z):z>0?'Bridge +'+z:'Tunnel '+z;}
 }
 for(const p of data.nodes){const degree=data.edges.filter(e=>e.from===p.id||e.to===p.id).length;if(degree>=3)dot(p,.23,'#515d60','#d7d9cc');else dot(p,.085,p.z>0?'#467e9e':p.z<0?'#756b8c':'#476b51');}
 if(cursor){
  const controlStage=mode==='curve'&&points.length===1,snap=controlStage?{point:cursor,hit:null}:snapped(cursor),p=snap.point;
  if(points.length){
   const a=points[0],c=points[1];
   const curve=mode==='curve'&&c?'M'+xy(a)+' Q'+xy(c)+' '+xy(p):'M'+xy(a)+' L'+xy(p);
   let error=null;
   if(!controlStage)try{attempt(a,cursor,c);}catch(err){error=err.message;}
   $('preview-status').textContent=error||(!controlStage?'Clearance OK':'');$('preview-status').dataset.invalid=String(!!error);
   path(curve,error?'#ce4d4dbb':'#ffdf84aa',opts().width+.16);path(curve,error?'#fff0e5':'#fff5bb',.05,{'stroke-dasharray':'.16 .12'});
   if(c){path('M'+xy(a)+' L'+xy(c)+' L'+xy(p),'#866d37',.045,{'stroke-dasharray':'.1 .1'});dot(c,.12,'#c6a34f');}
   dot(a,.11,'#385c43');
  }
  dot(p,snap.hit ? .15 : .09,snap.hit?'#efc95b':'#f5f2d4');
 }
 $('counts').textContent=data.nodes.length+' nodes · '+data.edges.length+' segments';$('undo').disabled=!history.length;
}
function cancel(){points=[];cursor=null;status();render();}
svg.addEventListener('pointermove',e=>{cursor=pointer(e);render();});
svg.addEventListener('pointerleave',()=>{cursor=null;render();});
svg.addEventListener('pointerdown',e=>{
 if(e.button!==0)return;const p=pointer(e);if(!p)return;
 if(!points.length){points=[snapped(p).point];status();render();return;}
 if(mode==='curve'&&points.length===1){points.push(p);status();render();return;}
 try{const result=attempt(points[0],p,points[1]);history.push(graph.serialize());graph=result.graph;points=[];status('Road built · click another start');render();}catch(err){status(err.message);}
});
svg.addEventListener('contextmenu',e=>{e.preventDefault();cancel();});
window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;$('end-height-label').hidden=mode!=='ramp';document.querySelectorAll('[data-mode]').forEach(v=>v.setAttribute('aria-pressed',String(v===b)));cancel();});
$('height').onchange=cancel;$('width').onchange=render;$('snap').onchange=cancel;$('oneway').onchange=render;
$('undo').onclick=()=>{if(history.length)graph=createRoadGraph(history.pop());cancel();};
$('end-height').onchange=()=>{cursor=null;render();};
$('scenario').onchange=$('reset').onclick=()=>{graph=fixture();history=[];cancel();};
status();render();
