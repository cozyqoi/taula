export const locales = ["kk", "ru", "en"] as const;
export type Locale = typeof locales[number];
type Dictionary = { nav: string[]; title: string; intro: string; cta: string; about: string; region: string; heading: string; description: string; features: {title:string;text:string}[]; future: string; photoAlt: string; photoSource: string; skip: string; language: string; eyebrow: string };
export const dictionaries: Record<Locale, Dictionary> = {
ru: {
nav: ["Маршруты", "Снаряжение", "Гиды"], title: "Твой путь в горы начинается здесь",
intro: "От первой тропы до новой вершины. TAULA поможет собрать всё для похода в горы Алматы в одном месте.",
cta: "Открыть возможности", about: "О проекте", region: "Алматы и окрестности",
heading: "Меньше подготовки. Больше открытий.",
description: "Мы создаём пространство для тех, кто хочет чаще бывать в горах. Здесь будет проще выбрать путь, подготовиться к выходу и найти опытного гида.",
features: [
{title:"Найди свой маршрут",text:"Планируем собрать маршруты с GPX-треками, описанием сложности и картой, чтобы было проще выбрать свой путь."},
{title:"Собери рюкзак",text:"В будущем здесь появится каталог снаряжения и аренда — от треккинговых палок до палаток."},
{title:"Доверься опыту",text:"Планируем добавить профили гидов и заявки на сопровождение для более уверенного знакомства с горами."}],
future:"Скоро",
photoAlt:"Заснеженные горные вершины и скалистые склоны под синим небом", photoSource:"Источник фото", skip:"К содержимому", language:"Язык интерфейса", eyebrow:"Ближе к природе. Ближе к себе."
},
kk: {
nav:["Бағыттар","Жабдықтар","Гидтер"], title:"Тауға сапарың осы жерден басталады",
intro:"Алғашқы соқпақтан жаңа шыңға дейін. TAULA Алматы тауларына жорыққа қажетті ақпаратты бір жерден табуға көмектеседі.",
cta:"Мүмкіндіктерді көру", about:"Жоба туралы", region:"Алматы және оның маңы",
heading:"Дайындық жеңіл. Жаңалық көп.",
description:"Біз тауға жиі барғысы келетіндерге арналған орта құрып жатырмыз. Мұнда бағыт таңдау, жорыққа дайындалу және тәжірибелі гид табу оңайырақ болады.",
features:[
{title:"Өз бағытыңды тап",text:"Өзіңе қолайлы жолды таңдау үшін GPX-тректері, күрделілік сипаттамасы және картасы бар бағыттарды жинауды жоспарлаймыз."},
{title:"Рюкзагыңды жина",text:"Болашақта мұнда треккинг таяқтарынан шатырларға дейінгі жабдықтар каталогы мен жалға алу мүмкіндігі пайда болады."},
{title:"Тәжірибеге сен",text:"Таумен сенімді танысу үшін гидтердің профильдері мен бірге шығуға өтінім беру мүмкіндігін қосуды жоспарлаймыз."}],
future:"Жақында",
photoAlt:"Көк аспан астындағы қарлы тау шыңдары мен жартасты беткейлер", photoSource:"Фото дереккөзі",skip:"Мазмұнға өту",language:"Интерфейс тілі",eyebrow:"Табиғатқа жақын. Өзіңе жақын."
},
en: {
nav:["Routes","Equipment","Guides"],title:"Your path to the mountains starts here",
intro:"From your first trail to a new summit. TAULA will bring everything you need for a trip to the Almaty mountains together.",
cta:"Explore the possibilities",about:"About the project",region:"Almaty and beyond",
heading:"Less planning. More discovery.",
description:"We are building a place for people who want to spend more time in the mountains. Choosing a trail, preparing for a trip and finding an experienced guide will be easier here.",
features:[
{title:"Find your trail",text:"We plan to bring together routes with GPX tracks, difficulty descriptions and maps to help you choose your next adventure."},
{title:"Pack your backpack",text:"A future equipment catalogue will offer rental options, from trekking poles to tents."},
{title:"Go with experience",text:"Guide profiles and trip requests are planned to help you explore the mountains with confidence."}],
future:"Coming soon",
photoAlt:"Snow-covered mountain peaks and rocky slopes beneath a blue sky", photoSource:"Photo source",skip:"Skip to content",language:"Interface language",eyebrow:"Closer to nature. Closer to yourself."
}
};
