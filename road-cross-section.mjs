// One authoritative cross section for native road geometry, costs and
// occupancy. Width units match the continuous world; not physical meters.
// Existing untyped links retain the original .27 half width.
export const NATIVE_ROAD_SECTIONS=Object.freeze({
 street:Object.freeze({id:'street',lanes:2,median:0,laneWidth:.27,halfWidth:.27,costFactor:1}),
 avenue:Object.freeze({id:'avenue',lanes:4,median:0,laneWidth:.24,halfWidth:.48,costFactor:1.8}),
 boulevard:Object.freeze({id:'boulevard',lanes:4,median:.18,laneWidth:.24,halfWidth:.57,costFactor:2.2}),
 arterial:Object.freeze({id:'arterial',lanes:6,median:.18,laneWidth:.24,halfWidth:.81,costFactor:3}),
 highway:Object.freeze({id:'highway',lanes:3,median:0,laneWidth:.28,halfWidth:.42,costFactor:3.2})
});
export const validNativeSection=id=>id===undefined||typeof id==='string'&&Object.hasOwn(NATIVE_ROAD_SECTIONS,id);
// Highway carriageways have 3 lanes by default; lanes:2 gives a 2+2 road.
const HIGHWAY_TWO=Object.freeze({id:'highway',lanes:2,median:0,laneWidth:.28,halfWidth:.28,costFactor:2.4});
export const validNativeLanes=(section,lanes)=>lanes===undefined||section==='highway'&&(lanes===2||lanes===3);
export const nativeSection=link=>link?.section==='highway'&&link?.lanes===2?HIGHWAY_TWO:NATIVE_ROAD_SECTIONS[validNativeSection(link?.section)?link?.section??'street':'street'];
export const nativeRoadReserve=link=>nativeSection(link).halfWidth+.13;
export function laneSeparators(link){
 const s=nativeSection(link),out=[];
 if(nativeOneWay(link)){for(let i=1;i<s.lanes;i++)out.push(-s.halfWidth+i*s.laneWidth);return out;}
 for(const side of [-1,1])for(let i=1;i<s.lanes/2;i++)out.push(side*(s.median/2+i*s.laneWidth));
 return out;
}

// Direction is relative to the stored alignment (first point to last).
export const validNativeDirection=id=>id===undefined||id==='both'||id==='forward';
export const nativeOneWay=link=>link?.direction==='forward';
export const nativeDirectionAllowed=(link,reverse=false)=>!reverse||!nativeOneWay(link);
