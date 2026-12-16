import {connection} from "next/server";
import {db} from "@/lib/db";
import {peakWeather,weatherRequestLimit,peakWeatherRequestLimit} from "@/lib/weather";
import {validWeatherCoordinates,WeatherError} from "@/lib/weather-shared";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 await connection();const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 try{const limited=weatherRequestLimit();if(limited)throw new WeatherError("limited",429,limited);const{id}=await params;if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id))throw new WeatherError("missing",404);if(new URL(request.url).search)throw new WeatherError("invalid",400);
  const peak=await db.peak.findFirst({where:{id,status:"PUBLISHED"},select:{latitude:true,longitude:true,elevationM:true}});if(!peak)throw new WeatherError("missing",404);if(!validWeatherCoordinates(peak.latitude,peak.longitude))return Response.json({code:"coordinates"},{status:422,headers});const peakLimited=peakWeatherRequestLimit(id);if(peakLimited)throw new WeatherError("limited",429,peakLimited);
  const elevation=typeof peak.elevationM==="number"&&Number.isFinite(peak.elevationM)&&peak.elevationM>=-12000&&peak.elevationM<=100000?peak.elevationM:null;
  return Response.json(await peakWeather.get({latitude:peak.latitude!,longitude:peak.longitude!,elevation}),{headers});
 }catch(error){const failure=error instanceof WeatherError?error:new WeatherError("unavailable");return Response.json({code:failure.code},{status:failure.status,headers:{...headers,"Retry-After":String(failure.retryAfter)}});}
}
