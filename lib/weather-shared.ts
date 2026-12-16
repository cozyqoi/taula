export const WEATHER_TIMEZONE="Asia/Almaty";
export const WEATHER_TTL=30*60*1000;
export type PeakWeatherSource={latitude:number;longitude:number;elevation:number|null};
export type WeatherPoint={time:number;temperature:number|null;apparent:number|null;wind:number|null;gusts:number|null;code:number|null;probability:number|null;precipitation:number|null};
export type WeatherCurrent=WeatherPoint&{interval:number|null};
export type WeatherDay={day:string;min:number|null;max:number|null;code:number|null;probability:number|null;precipitation:number|null;wind:number|null;gusts:number|null};
export type WeatherData={fetchedAt:number;servedAt:number;source:PeakWeatherSource;current:WeatherCurrent|null;hourly:WeatherPoint[];daily:WeatherDay[];partial:boolean};
export class WeatherError extends Error{constructor(public code:string,public status=503,public retryAfter=60){super(code);}}
export function validWeatherCoordinates(latitude:unknown,longitude:unknown):boolean{return typeof latitude==="number"&&Number.isFinite(latitude)&&Math.abs(latitude)<=90&&typeof longitude==="number"&&Number.isFinite(longitude)&&Math.abs(longitude)<=180;}
export function almatyDay(time:number){const parts=new Intl.DateTimeFormat("en-CA",{timeZone:WEATHER_TIMEZONE,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(time);return ["year","month","day"].map(type=>parts.find(p=>p.type===type)!.value).join("-");}
export function calendarDays(time:number,count=5){const today=almatyDay(time);return Array.from({length:count},(_,i)=>{const date=new Date(today+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+i);return date.toISOString().slice(0,10);});}
export const weatherCodes={0:"clear",1:"mainlyClear",2:"partlyCloudy",3:"overcast",45:"fog",48:"fog",51:"drizzle",53:"drizzle",55:"drizzle",56:"freezingDrizzle",57:"freezingDrizzle",61:"rain",63:"rain",65:"rain",66:"freezingRain",67:"freezingRain",71:"snow",73:"snow",75:"snow",77:"snow",80:"showers",81:"showers",82:"showers",85:"snowShowers",86:"snowShowers",95:"thunder",96:"thunderHail",99:"thunderHail"} as const;
export type WeatherCondition=typeof weatherCodes[keyof typeof weatherCodes];
export function weatherCondition(code:number|null):WeatherCondition|null{return code===null?null:weatherCodes[code as keyof typeof weatherCodes]??null;}
