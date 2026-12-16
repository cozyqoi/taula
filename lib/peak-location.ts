export type PeakPoint=[number,number];
// An overview viewport, never a default value for the form or database.
export const ALMATY_MOUNTAINS_OVERVIEW:PeakPoint=[43.08,77.08];
export function peakPoint(latitude:unknown,longitude:unknown):PeakPoint|null {
 const coordinate=(value:unknown,limit:number)=>{
  if(typeof value!=="number"&&typeof value!=="string")return null;
  if(typeof value==="string"&&!/^[-+]?\d+(\.\d+)?$/.test(value))return null;
  const n=Number(value);return Number.isFinite(n)&&Math.abs(n)<=limit?n:null;
 };
 const lat=coordinate(latitude,90),lon=coordinate(longitude,180);
 return lat===null||lon===null?null:[lat,lon];
}
export function coordinatesFromMap(latitude:number,longitude:number):PeakPoint|null {
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude))return null;
 // Leaflet permits world wrapping. Store the equivalent longitude in range.
 const lon=((longitude+180)%360+360)%360-180;
 return peakPoint(Number(latitude.toFixed(6)),Number(lon.toFixed(6)));
}
