/* DMB Timer v2.0 - Stage 1 Core Data & Modules */
window.RF_BRANCHES = [
  {id:"none", group:"Общее", name:"Без уточнения", icon:"⭐", motto:"Дембель неизбежен", color:"", holiday:""},
  // Сухопутные войска
  {id:"moto", group:"Сухопутные войска", name:"Мотострелковые войска", icon:"🪖", motto:"Вперёд и только вперёд!", color:"#8fb339", holiday:"10-01"},
  {id:"tank", group:"Сухопутные войска", name:"Танковые войска", icon:"🛡️", motto:"Броня крепка и танки наши быстры!", color:"#a89f54", holiday:"09-14"},
  {id:"art", group:"Сухопутные войска", name:"Ракетные войска и артиллерия", icon:"💥", motto:"Бог войны", color:"#e06c3a", holiday:"11-19"},
  {id:"pvo_sv", group:"Сухопутные войска", name:"Войска ПВО СВ", icon:"🎯", motto:"Чистое небо над головой", color:"#6ab0de", holiday:"12-26"},
  {id:"eng", group:"Сухопутные войска", name:"Инженерные войска", icon:"⚒️", motto:"Без нас никто!", color:"#b89c61", holiday:"01-21"},
  {id:"rhbz", group:"Сухопутные войска", name:"Войска РХБЗ", icon:"☣️", motto:"Защита и стойкость", color:"#b3d43f", holiday:"11-13"},
  {id:"svyaz", group:"Сухопутные войска", name:"Войска связи", icon:"📡", motto:"Связь — нерв армии", color:"#4db8ff", holiday:"10-20"},
  {id:"zdv", group:"Сухопутные войска", name:"Железнодорожные войска", icon:"🚂", motto:"Путь открыт всегда", color:"#9ca3af", holiday:"08-06"},
  {id:"auto", group:"Сухопутные войска", name:"Автомобильные войска", icon:"🚛", motto:"Колёса победы", color:"#c7a052", holiday:"05-29"},
  // ВКС
  {id:"vvs", group:"ВКС", name:"Военно-воздушные силы (Авиация)", icon:"✈️", motto:"Выше только звёзды!", color:"#38bdf8", holiday:"08-12"},
  {id:"zrv", group:"ВКС", name:"Зенитные ракетные войска ВКС", icon:"🚀", motto:"Сами не летаем и другим не даём", color:"#60a5fa", holiday:"04-14"},
  {id:"rtv", group:"ВКС", name:"Радиотехнические войска ВКС", icon:"📶", motto:"Видим всё, что в небе", color:"#34d399", holiday:"12-15"},
  {id:"space", group:"ВКС", name:"Космические войска", icon:"🛰️", motto:"На страже орбиты", color:"#818cf8", holiday:"10-04"},
  // ВМФ
  {id:"navy_surf", group:"ВМФ", name:"Надводные силы ВМФ", icon:"⚓", motto:"Семь футов под килем!", color:"#3b82f6", holiday:"07-26"},
  {id:"navy_sub", group:"ВМФ", name:"Подводные силы ВМФ", icon:"🌊", motto:"Сила из глубины", color:"#1d4ed8", holiday:"03-19"},
  {id:"marines", group:"ВМФ", name:"Морская пехота", icon:"🔱", motto:"Там, где мы — там победа!", color:"#ef4444", holiday:"11-27"},
  {id:"navy_coast", group:"ВМФ", name:"Береговые войска ВМФ", icon:"🧭", motto:"Берег под надёжной защитой", color:"#0284c7", holiday:"11-19"},
  {id:"navy_air", group:"ВМФ", name:"Морская авиация ВМФ", icon:"🦅", motto:"Над волнами и облаками", color:"#0ea5e9", holiday:"07-17"},
  // Отдельные рода войск
  {id:"vdv", group:"Отдельные рода войск", name:"Воздушно-десантные войска (ВДВ)", icon:"🪂", motto:"Никто, кроме нас!", color:"#38bdf8", holiday:"08-02"},
  {id:"rvsn", group:"Отдельные рода войск", name:"РВСН", icon:"☢️", motto:"После нас — тишина", color:"#f97316", holiday:"12-17"},
  {id:"sso", group:"Отдельные рода войск", name:"Силы специальных операций (ССО)", icon:"🗡️", motto:"Вежливость и точность", color:"#a3e635", holiday:"02-27"},
  // Ведомства
  {id:"border", group:"Ведомства", name:"Пограничные войска ФСБ", icon:"🟩", motto:"Граница на замке!", color:"#22c55e", holiday:"05-28"},
  {id:"rosgvard", group:"Ведомства", name:"Росгвардия", icon:"🦅", motto:"Всегда на страже", color:"#b91c1c", holiday:"03-27"},
  {id:"mchs", group:"Ведомства", name:"МЧС России (ССЦ)", icon:"🚒", motto:"Предотвращение. Спасение. Помощь.", color:"#fb923c", holiday:"12-27"},
  {id:"fso", group:"Ведомства", name:"Президентский полк / ФСО", icon:"🏛️", motto:"Честь и верность", color:"#eab308", holiday:"05-07"}
];

window.AVATARS = {
  helmet: `<svg width="40" height="40" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4"><path d="M12 36c0-13 9-22 20-22s20 9 20 22H12z"/><path d="M8 36h48M22 36v10c0 4 4 6 10 6s10-2 10-6V36"/></svg>`,
  beret: `<svg width="40" height="40" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4"><path d="M10 34c4-14 20-20 38-14 6 2 8 10 2 14H10z"/><path d="M14 34v6h34v-6"/><circle cx="24" cy="26" r="3" fill="currentColor"/></svg>`,
  cap: `<svg width="40" height="40" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4"><ellipse cx="32" cy="26" rx="22" ry="10"/><path d="M16 32v10h32V32"/><path d="M44 42l8 12M48 42l6 10"/></svg>`,
  cat: `<svg width="40" height="40" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4"><path d="M16 26l4-12 10 8h4l10-8 4 12v14c0 8-7 12-16 12s-16-4-16-12V26z"/><circle cx="25" cy="34" r="2" fill="currentColor"/><circle cx="39" cy="34" r="2" fill="currentColor"/><path d="M29 40l3 2 3-2"/></svg>`
};

window.NIGHT_THOUGHTS = [
  "Ещё один день позади. Завтра ты проснёшься ближе к дому.",
  "Тишина в казарме — лучшее время подумать о том, что сделаешь первым делом на гражданке.",
  "Спи крепко, боец. Во сне таймер тикает быстрее.",
  "Каждый отбой приближает твой главный приказ.",
  "Завтра будет новый день и новые проценты в копилку ДМБ."
];
