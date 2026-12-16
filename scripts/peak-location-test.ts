import assert from "node:assert/strict";
import {peakPoint,coordinatesFromMap} from "../lib/peak-location";
import {validateCatalog,CatalogError} from "../lib/catalog-validation";
assert.deepEqual(peakPoint(0,0),[0,0]);assert.deepEqual(peakPoint("-43.25","+77.1"),[-43.25,77.1]);
for(const pair of [["",""],["43",null],[null,77],["-","77"],["43.","77"],["  ","77"],[NaN,77],[91,77],[43,181],["1e1","77"]])assert.equal(peakPoint(...pair as [unknown,unknown]),null);
assert.deepEqual(coordinatesFromMap(43.12345678,437.12345678),[43.123457,77.123457]);
assert.equal(coordinatesFromMap(Infinity,77),null);
const common={slug:"synthetic-coordinate-test",status:"DRAFT",...Object.fromEntries(["name","description","district"].flatMap(k=>["Kk","Ru","En"].map(l=>[k+l,"SYNTHETIC TEST"])))};
function validatePeak(input:unknown){const result=validateCatalog(input,"peaks");assert.equal(result.kind,"peaks");if(result.kind!=="peaks")throw new Error("Expected a peak");return result.data;}
assert.equal(validatePeak(common).latitude,null);
assert.equal(validatePeak({...common,latitude:0,longitude:0}).latitude,0);
for(const pair of [[43,null],[null,77],[91,77],[43,-181],["-",77],[NaN,77]])assert.throws(()=>validateCatalog({...common,latitude:pair[0],longitude:pair[1]},"peaks"),CatalogError);
assert.equal(validatePeak({...common,latitude:43,longitude:77,elevationM:3200}).elevationM,3200);
console.log("Peak location: parsing, paired/ranged server validation, zero, wrapping and independent elevation passed");
