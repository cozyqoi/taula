// Synthetic API responses for isolated tests only. Never imported by the app.
export function weatherFixture(now=Date.now()) {
 const first=Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Almaty',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)+'T00:00:00+05:00')/1000;
 const units={time:'unixtime',temperature_2m:'°C',apparent_temperature:'°C',wind_speed_10m:'m/s',wind_gusts_10m:'m/s',weather_code:'wmo code',precipitation_probability:'%',precipitation:'mm'};
 const current={time:Math.floor(now/900000)*900,interval:900,temperature_2m:-12,apparent_temperature:-18,wind_speed_10m:0,wind_gusts_10m:4,weather_code:71,precipitation_probability:0,precipitation:0};
 /** @type {Record<string, (number|null)[]>} */
 const hourly={time:Array.from({length:144},(_,i)=>first+i*3600)};
 for(const key of Object.keys(units).filter(k=>k!=='time'))hourly[key]=Array(144).fill(current[key]);
 const daily={time:Array.from({length:6},(_,i)=>first+i*86400),temperature_2m_min:Array(6).fill(-20),temperature_2m_max:Array(6).fill(-3),weather_code:Array(6).fill(71),precipitation_probability_max:Array(6).fill(0),precipitation_sum:Array(6).fill(0),wind_speed_10m_max:Array(6).fill(4),wind_gusts_10m_max:Array(6).fill(8)};
 return {timezone:'Asia/Almaty',current,current_units:{...units,interval:'seconds'},hourly,hourly_units:units,daily,daily_units:{time:'unixtime',temperature_2m_min:'°C',temperature_2m_max:'°C',weather_code:'wmo code',precipitation_probability_max:'%',precipitation_sum:'mm',wind_speed_10m_max:'m/s',wind_gusts_10m_max:'m/s'}};
}
