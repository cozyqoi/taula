import "server-only";
import {createWeatherService,fixedWindow} from "./weather-provider";
const globalWeather=globalThis as unknown as {taulaWeather?:ReturnType<typeof createWeatherService>;taulaWeatherLimit?:ReturnType<typeof fixedWindow>};
export const peakWeather=globalWeather.taulaWeather??=createWeatherService();
export const weatherRequestLimit=globalWeather.taulaWeatherLimit??=fixedWindow(120,60000,Date.now);
const peaks=new Map<string,ReturnType<typeof fixedWindow>>();
export function peakWeatherRequestLimit(id:string){let limit=peaks.get(id);if(!limit){if(peaks.size>=1024)peaks.delete(peaks.keys().next().value!);limit=fixedWindow(30,60000,Date.now);peaks.set(id,limit);}return limit();}
