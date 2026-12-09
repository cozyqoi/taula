import assert from "node:assert/strict";
import { parseGpx,displayGpx,GPX_LIMITS,pointsCoincide,GpxError } from "../lib/gpx";
import { validateGpx } from "../lib/upload-validation";
import { MAX_FILE_BYTES } from "../lib/upload-limits";
let checks=0;
function check(label:string,fn:()=>void){fn();checks++;console.log("PASS "+label);}
const doc=(body:string)=>Buffer.from(`<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`);
const point=(lat:number,lon:number)=>`<trkpt lat="${lat}" lon="${lon}"/>`;
const normal=doc(`<trk><trkseg>${point(43.1,77.1)}${point(43.2,77.2)}</trkseg></trk>`);
check("ordinary track and common upload validator",()=>{validateGpx(normal);assert.deepEqual(parseGpx(normal).segments,[[[43.1,77.1],[43.2,77.2]]]);});
check("GPX 1.0 route points with no namespace",()=>{assert.deepEqual(parseGpx(Buffer.from('<gpx version="1.0"><rte><rtept lat="-90" lon="180"/><rtept lat="90" lon="-180"/></rte></gpx>')).segments,[[[-90,180],[90,-180]]]);});
check("standard prefixed GPX namespace",()=>{assert.equal(parseGpx(Buffer.from('<p:gpx xmlns:p="http://www.topografix.com/GPX/1/1" version="1.1"><p:trk><p:trkseg><p:trkpt lat="0" lon="0"/></p:trkseg></p:trk></p:gpx>')).pointCount,1);});
check("separate tracks, segments and rte preserve file order without joining",()=>{const data=parseGpx(doc(`<rte><rtept lat="1" lon="2"/></rte><trk><trkseg>${point(3,4)}${point(5,6)}</trkseg><trkseg>${point(7,8)}${point(9,10)}</trkseg></trk><trk><trkseg>${point(11,12)}</trkseg></trk>`));assert.equal(data.segments.length,4);const shown=displayGpx(data);assert.deepEqual(shown.start,[1,2]);assert.deepEqual(shown.finish,[11,12]);assert.equal(shown.segments.length,4);});
check("closed track has a shared start/end",()=>{assert.equal(displayGpx(parseGpx(doc(`<trk><trkseg>${point(43,77)}${point(44,78)}${point(43,77)}</trkseg></trk>`))).closed,true);assert.ok(pointsCoincide([43,77],[43.00001,77]));assert.ok(!pointsCoincide([43,77],[44,78]));});
check("waypoints accepted as points without a track or direction",()=>{const bytes=doc('<wpt lat="43" lon="77"><name>&lt;img src=x onerror=alert(1)&gt;</name></wpt><wpt lat="44" lon="78"/>');validateGpx(bytes);const data=displayGpx(parseGpx(bytes));assert.equal(data.segments.length,0);assert.equal(data.waypoints.length,2);assert.equal(data.start,null);assert.equal(data.finish,null);assert.ok(!JSON.stringify(data).includes("onerror"));});
for(const xml of ['<gpx version="1.1"><trk>','<gpx version="1.1"/>','<gpx version="1.1"><trkpt lat="1" lon="2"/></gpx>','<gpx version="1.1"><rte><rtept lat="91" lon="0"/></rte></gpx>','<gpx version="1.1"><wpt lat="0" lon="-181"/></gpx>',...['NaN','Infinity','1e999',''].map(v=>`<gpx version="1.1"><wpt lat="${v}" lon="0"/></gpx>`),'<!DOCTYPE gpx [<!ENTITY x SYSTEM "https://untrusted.example/data">]><gpx version="1.1"><wpt lat="1" lon="2"/>&x;</gpx>','<gpx version="1.1" xmlns="https://untrusted.example/gpx"><wpt lat="1" lon="2"/></gpx>','<gpx version="1.1"><rte xmlns="http://foreign.example"><rtept lat="1" lon="2"/></rte></gpx>']){
 check("reject malformed XML, unsafe entities or coordinates "+checks,()=>{assert.throws(()=>parseGpx(Buffer.from(xml)),GpxError);assert.throws(()=>validateGpx(Buffer.from(xml)),(e:unknown)=>(e as {code:string}).code==="invalidGpx");});
}
check("invalid UTF-8 rejected",()=>assert.throws(()=>parseGpx(Buffer.from([0xff,0xfe,0xff])),GpxError));
check("byte size limit enforced before parsing",()=>assert.throws(()=>parseGpx(Buffer.alloc(MAX_FILE_BYTES+1)),GpxError));
check("nesting complexity limited",()=>assert.throws(()=>parseGpx(doc('<extensions>'+"<x>".repeat(65)+"</x>".repeat(65)+'</extensions><wpt lat="0" lon="0"/>')),GpxError));
check("empty-segment complexity limited",()=>assert.throws(()=>parseGpx(doc('<trk>'+"<trkseg/>".repeat(GPX_LIMITS.segments+1)+`<trkseg>${point(0,0)}</trkseg></trk>`)),GpxError));
check("total XML element count limited",()=>assert.throws(()=>parseGpx(doc('<extensions>'+"<x/>".repeat(GPX_LIMITS.elements)+'</extensions><wpt lat="0" lon="0"/>')),GpxError));
check("all points including waypoints count toward the input limit",()=>assert.throws(()=>parseGpx(doc('<wpt lat="1" lon="2"/>'.repeat(GPX_LIMITS.points+1))),GpxError));
check("large allowed track simplified for display only, endpoints and full bounds preserved",()=>{const bytes=doc('<trk><trkseg>'+Array.from({length:100000},(_,i)=>point(i===54321?80:43+i/1000000,77+i/1000000)).join('')+'</trkseg></trk>');const original=Buffer.from(bytes),full=parseGpx(bytes),shown=displayGpx(full);assert.equal(full.pointCount,100000);assert.equal(shown.simplified,true);assert.ok(shown.displayPointCount<=GPX_LIMITS.displayVertices);assert.equal(shown.bounds[1][0],80);assert.deepEqual(shown.start,full.segments[0][0]);assert.deepEqual(shown.finish,full.segments[0].at(-1));assert.deepEqual(bytes,original);assert.equal(full.segments[0].length,100000);});
check("waypoint drawing is bounded",()=>{const shown=displayGpx(parseGpx(doc('<wpt lat="1" lon="2"/>'.repeat(10000))));assert.ok(shown.displayPointCount<=GPX_LIMITS.displayWaypoints);assert.equal(shown.pointCount,10000);});
console.log(`GPX parser: ${checks} checks passed`);
