import "dotenv/config";
import { access } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { validateCatalog } from "../lib/catalog-validation";
import type { Kind } from "../lib/catalog-shared";
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL})});
const district={districtKk:"Алматы, Іле Алатауы",districtRu:"Алматы, Заилийский Алатау",districtEn:"Almaty, Ile Alatau"};
const photo=(name:string,file:string)=>({url:`/images/${file}.jpg`,source:`https://commons.wikimedia.org/wiki/File:${name}.jpg`,attribution:"Nikita Mikhailovskiy / Wikimedia Commons",license:"CC BY-SA 4.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/"});
const furmanovPhoto=photo("Furmanov_peak_with_view_on_Talgar_peak","furmanov");
const kokPhoto=photo("Kok_Jailau_midway_viewpoint","kok-zhailau");
// Stable IDs retain the records created by the first catalogue import, even after slug edits.
const seedIds:Record<string,string>={"furmanov":"cmx08wb1x000038ve4q18otkc","big-almaty-peak":"cmx08wb26000138vewpipgd0o","furmanov-hike":"cmx08wb2c000238vejzf3q3ew","kok-zhailau-hike":"cmx08wb2j000338vef1bfq9jn","big-almaty-peak-hike":"cmx08wb2n000438vemh9blz8r"};
async function insert(kind:Kind,raw:Record<string,unknown>){
  const value=validateCatalog({...district,...raw},kind);
  const id=seedIds[value.data.slug];if(!id)throw new Error("Seed record needs a stable ID");
  // Empty update is intentional: reruns preserve all edits, statuses, IDs and timestamps.
  const row=value.kind==="peaks"?await db.peak.upsert({where:{id},create:{id,...value.data},update:{}}):await db.route.upsert({where:{id},create:{id,...value.data},update:{}});
  console.log(`${kind}: ${row.slug} (${row.status})`);return row;
}
try{
  await access("public/images/furmanov.jpg");await access("public/images/kok-zhailau.jpg");
  const peak=await insert("peaks",{slug:"furmanov",status:"PUBLISHED",nameKk:"Фурманов шыңы",nameRu:"Пик Фурманова",nameEn:"Furmanov Peak",
    descriptionKk:"Алматы маңындағы Іле Алатауының шыңы. Бұл жерден тау жоталары көрінеді.",descriptionRu:"Вершина Заилийского Алатау в окрестностях Алматы с панорамой горных хребтов.",descriptionEn:"An Ile Alatau summit near Almaty, overlooking the surrounding mountain ridges.",
    photos:[furmanovPhoto],informationSource:"https://visitalmaty.kz/activity/pik-furmanova/"});
  const big=await insert("peaks",{slug:"big-almaty-peak",status:"DRAFT",nameKk:"Үлкен Алматы шыңы",nameRu:"Большой Алматинский пик",nameEn:"Big Almaty Peak",
    descriptionKk:"Алматы маңындағы Іле Алатауының шыңы. Жариялау үшін лицензиясы тексерілген фото қажет.",descriptionRu:"Вершина Заилийского Алатау над Алматы. Для публикации нужна фотография с проверенными правами использования.",descriptionEn:"An Ile Alatau summit above Almaty. A photograph with verified usage rights is needed for publication.",photos:[],informationSource:"https://visitalmaty.kz/activity/bolshoj-almatinskij-pik/"});
  await insert("routes",{slug:"furmanov-hike",status:"PUBLISHED",peakId:peak.id,nameKk:"Фурманов шыңына жорық",nameRu:"Поход на пик Фурманова",nameEn:"Furmanov Peak hike",
    descriptionKk:"Медеуден Қимасар шатқалы, тау әткеншектері және Энтузиастар алаңы арқылы Фурманов шыңына көтеріліп, сол жолмен қайту. Жол орман мен ашық жотадан өтеді. Нақты координаттар мен жүру өлшемдері әлі расталмаған.",descriptionRu:"От Медеу через ущелье Кимасар, горные качели и Поляну Энтузиастов к пику Фурманова; возвращение по тому же пути. Тропа проходит через лес и открытый хребет. Точные координаты и измерения прохождения пока не подтверждены.",descriptionEn:"From Medeu through Kimasar Gorge, the mountain swings and Enthusiasts Meadow to Furmanov Peak, returning along the same path. The trail crosses forest and an open ridge. Exact coordinates and journey measurements remain unverified.",
    routeType:"OUT_AND_BACK",photos:[furmanovPhoto],informationSource:"https://kudaidem.kz/pohody/pokhod-na-pik-furmanova"});
  await insert("routes",{slug:"kok-zhailau-hike",status:"PUBLISHED",peakId:null,nameKk:"Көк Жайлауға жорық",nameRu:"Поход на Кок-Жайляу",nameEn:"Kok Zhailau hike",
    descriptionKk:"Ақбұлақ (Просвещенец) аялдамасынан орман соқпағымен Көк Жайлау үстіртіне көтерілу; Батарейка сарқырамасына барып, сол жолмен бастапқы аялдамаға қайту. Нақты координаттар мен өлшемдер әлі расталмаған.",descriptionRu:"От остановки Ақбұлақ (Просвещенец) по лесной тропе к плато Кок-Жайляу, с выходом к водопаду Батарейка и возвращением тем же путём к исходной остановке. Точные координаты и измерения пока не подтверждены.",descriptionEn:"From the Akbulak (Prosveshchenets) bus stop along a forest trail to Kok Zhailau, visiting Batareyka waterfall and returning along the same path to the starting stop. Exact coordinates and measurements remain unverified.",routeType:"OUT_AND_BACK",photos:[kokPhoto],informationSource:"https://kudaidem.kz/pohody/pokhod-na-kok-zhaylau-i-vodopad-batareyka"});
  await insert("routes",{slug:"big-almaty-peak-hike",status:"DRAFT",peakId:big.id,nameKk:"Үлкен Алматы шыңына көтерілу",nameRu:"Подъём на Большой Алматинский пик",nameEn:"Big Almaty Peak ascent",
    descriptionKk:"Үлкен Алматы шыңына көтерілу. Нақты бағыт сипаттамасы мен лицензиясы расталған фото қажет.",descriptionRu:"Восхождение на Большой Алматинский пик. Требуются проверенное описание конкретного пути и фотография с подтверждённой лицензией.",descriptionEn:"An ascent of Big Almaty Peak. A verified description of the specific itinerary and a licensed photograph are still required.",photos:[],informationSource:"https://visitalmaty.kz/activity/bolshoj-almatinskij-pik/"});
}finally{await db.$disconnect();}
