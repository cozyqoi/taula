import type { Locale } from "./dictionaries";
const ru = {
login:"Войти", register:"Регистрация", logout:"Выйти", account:"Личный кабинет", home:"На главную",
name:"Имя", email:"Электронная почта", password:"Пароль", confirm:"Повторите пароль",
loginTitle:"С возвращением в TAULA", registerTitle:"Начни свой путь с TAULA",
loginIntro:"Войдите, чтобы продолжить подготовку к новым маршрутам.", registerIntro:"Создайте аккаунт туриста. Новые вершины ещё впереди.",
passwordHint:"От 8 до 128 символов. Используйте уникальный пароль.",
submitLogin:"Войти в аккаунт", submitRegister:"Создать аккаунт", pending:"Подождите…",
haveAccount:"Уже есть аккаунт?", noAccount:"Первый раз здесь?", profile:"Мой профиль",
role:"Роль", joined:"Дата регистрации", Tourist:"Турист", Guide:"Гид", Admin:"Администратор",
admin:"Кабинет администратора", guide:"Кабинет гида", guideIntro:"Создавайте походы и управляйте заявками туристов в разделе «Мои походы».",
accountIntro:"Ваш профиль и доступные возможности TAULA.", adminIntro:"Управляйте доступом гидов. Показаны последние 100 пользователей.",
assign:"Назначить гидом", users:"Пользователи", saved:"Роль гида назначена.", registered:"Аккаунт создан. Добро пожаловать!",
makeTourist:"Сделать туристом", demoteConfirm:"Сделать этого гида туристом? Его публичный профиль будет скрыт, а будущие опубликованные походы станут черновиками. Данные и история сохранятся. При повторном назначении гидом публикации нужно восстановить вручную.",
touristSaved:"Назначена роль туриста. Профиль скрыт, будущие опубликованные походы переведены в черновики. Данные и история сохранены.", activeHikes:"Нельзя сделать гида туристом: есть предстоящие походы с активными заявками. Сначала администратор должен отменить эти походы в разделе «Все походы».", roleInvalid:"Не удалось изменить роль: пользователь не найден или его роль уже изменилась. Роль Admin менять нельзя. Обновите страницу.",
signedIn:"Вы вошли в аккаунт.", signedOut:"Вы вышли из аккаунта.", forbidden:"Для этого раздела или действия у вас нет доступа.",
invalid:"Проверьте имя, электронную почту и пароль.", mismatch:"Пароли не совпадают.",
credentials:"Неверная почта или пароль.", exists:"Не удалось создать аккаунт. Попробуйте войти или используйте другую почту.",
unavailable:"Сервис временно недоступен. Попробуйте позже.", limited:"Слишком много попыток. Подождите минуту.",
empty:"Пользователей пока нет.", logoutError:"Не удалось выйти. Попробуйте ещё раз.", loading:"Загрузка…", retry:"Повторить",
};
type AuthDictionary = { [K in keyof typeof ru]: string };
export const authDictionaries: Record<Locale, AuthDictionary> = {
ru,
kk: {
login:"Кіру", register:"Тіркелу", logout:"Шығу", account:"Жеке кабинет", home:"Басты бетке",
name:"Аты", email:"Электрондық пошта", password:"Құпиясөз", confirm:"Құпиясөзді қайталаңыз",
loginTitle:"TAULA-ға қайта қош келдіңіз", registerTitle:"Сапарыңызды TAULA-мен бастаңыз",
loginIntro:"Жаңа бағыттарға дайындықты жалғастыру үшін кіріңіз.", registerIntro:"Турист аккаунтын жасаңыз. Жаңа шыңдар алда.",
passwordHint:"8–128 таңба. Бірегей құпиясөз қолданыңыз.",
submitLogin:"Аккаунтқа кіру", submitRegister:"Аккаунт жасау", pending:"Күте тұрыңыз…",
haveAccount:"Аккаунтыңыз бар ма?", noAccount:"Алғаш рет келдіңіз бе?", profile:"Менің профилім",
role:"Рөл", joined:"Тіркелген күн", Tourist:"Турист", Guide:"Гид", Admin:"Әкімші",
admin:"Әкімші кабинеті", guide:"Гид кабинеті", guideIntro:"«Менің жорықтарым» бөлімінде жорықтар құрып, туристердің өтінімдерін басқарыңыз.",
accountIntro:"Сіздің профиліңіз және TAULA мүмкіндіктері.", adminIntro:"Гидтерге рұқсат беріңіз. Соңғы 100 пайдаланушы көрсетілген.",
assign:"Гид етіп тағайындау", users:"Пайдаланушылар", saved:"Гид рөлі тағайындалды.", registered:"Аккаунт жасалды. Қош келдіңіз!",
makeTourist:"Турист ету", demoteConfirm:"Бұл гидті турист етесіз бе? Оның ашық профилі жасырылады, ал алдағы жарияланған жорықтары жобаға ауыстырылады. Деректер мен тарих сақталады. Қайта гид болып тағайындалса, жарияланымдарды қолмен қалпына келтіру керек.",
touristSaved:"Турист рөлі тағайындалды. Профиль жасырылды, алдағы жарияланған жорықтар жобаға ауыстырылды. Деректер мен тарих сақталды.", activeHikes:"Гидті турист ету мүмкін емес: алдағы жорықтарға белсенді өтінімдер бар. Алдымен әкімші «Барлық жорықтар» бөлімінде осы жорықтардан бас тартуы керек.", roleInvalid:"Рөлді өзгерту мүмкін болмады: пайдаланушы табылмады немесе рөлі өзгерген. Admin рөлін өзгертуге болмайды. Бетті жаңартыңыз.",
signedIn:"Аккаунтқа кірдіңіз.", signedOut:"Аккаунттан шықтыңыз.", forbidden:"Бұл бөлімге немесе әрекетке рұқсатыңыз жоқ.",
invalid:"Атыңызды, поштаңызды және құпиясөзіңізді тексеріңіз.", mismatch:"Құпиясөздер сәйкес келмейді.",
credentials:"Пошта немесе құпиясөз қате.", exists:"Аккаунт жасалмады. Кіріп көріңіз немесе басқа поштаны қолданыңыз.",
unavailable:"Қызмет уақытша қолжетімсіз. Кейінірек қайталаңыз.", limited:"Тым көп әрекет. Бір минут күтіңіз.",
empty:"Пайдаланушылар әлі жоқ.", logoutError:"Шығу мүмкін болмады. Қайталап көріңіз.", loading:"Жүктелуде…", retry:"Қайталау",
},
en: {
login:"Log in", register:"Sign up", logout:"Log out", account:"My account", home:"Back home",
name:"Name", email:"Email address", password:"Password", confirm:"Confirm password",
loginTitle:"Welcome back to TAULA", registerTitle:"Start your journey with TAULA",
loginIntro:"Log in to keep preparing for your next trail.", registerIntro:"Create a tourist account. New summits are ahead.",
passwordHint:"8–128 characters. Use a unique password.",
submitLogin:"Log in to your account", submitRegister:"Create account", pending:"Please wait…",
haveAccount:"Already have an account?", noAccount:"New here?", profile:"My profile",
role:"Role", joined:"Joined", Tourist:"Tourist", Guide:"Guide", Admin:"Administrator",
admin:"Admin dashboard", guide:"Guide dashboard", guideIntro:"Create hikes and manage tourist requests in My hikes.",
accountIntro:"Your profile and available TAULA features.", adminIntro:"Manage guide access. Showing the latest 100 users.",
assign:"Make guide", users:"Users", saved:"Guide role assigned.", registered:"Account created. Welcome!",
makeTourist:"Make tourist", demoteConfirm:"Make this guide a tourist? Their public profile will be hidden and their published future hikes will become drafts. Data and history will be kept. If made a guide again, their profile and hikes must be published manually.",
touristSaved:"Tourist role assigned. The profile is hidden and published future hikes are now drafts. Data and history have been kept.", activeHikes:"Cannot make this guide a tourist: they have upcoming hikes with active requests. An administrator must first cancel these hikes in All hikes.", roleInvalid:"Could not change the role: the user was not found or their role has changed. The Admin role cannot be changed. Refresh the page.",
signedIn:"You are logged in.", signedOut:"You are logged out.", forbidden:"You do not have access to this section or action.",
invalid:"Check your name, email address and password.", mismatch:"Passwords do not match.",
credentials:"Incorrect email or password.", exists:"Could not create account. Try logging in or use a different email.",
unavailable:"Service temporarily unavailable. Please try again later.", limited:"Too many attempts. Please wait a minute.",
empty:"No users yet.", logoutError:"Could not log out. Please try again.", loading:"Loading…", retry:"Try again",
},
};
export function authError(code?: string, status?: number): keyof AuthDictionary {
if (status === 429) return "limited";
if (code === "INVALID_EMAIL_OR_PASSWORD") return "credentials";
if (code?.includes("ALREADY")) return "exists";
if (code?.includes("PASSWORD") || code?.includes("EMAIL") || code?.includes("VALIDATION") || code?.includes("NAME")) return "invalid";
return "unavailable";
}
