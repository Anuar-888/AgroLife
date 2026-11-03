// Small rendering helpers shared by every screen. No framework: strings in, HTML out.
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e = escape;

const paths = {
  // Every closed shape has rounded corners; open strokes use round caps and joins.
  leaf:'<path d="M20 4.2c0-.7-.5-1.2-1.2-1.2C8.6 2.7 3.4 7 4 13c.6 6.2 8.9 7.9 12.8 2.2 2.1-3 3.2-6.5 3.2-11Z"/><path d="m4 20 11-11"/>',
  home:'<path d="M4.4 10.2 10.6 5.3a2.2 2.2 0 0 1 2.8 0l6.2 4.9a2.4 2.4 0 0 1 .9 1.9v6.4a2.5 2.5 0 0 1-2.5 2.5h-3v-4.8a1.7 1.7 0 0 0-1.7-1.7h-2.6A1.7 1.7 0 0 0 9 16.2V21H6a2.5 2.5 0 0 1-2.5-2.5v-6.4a2.4 2.4 0 0 1 .9-1.9Z"/>',
  sprout:'<path d="M12 21v-8.5"/><path d="M12 14c-4.4.3-7.6-2.1-8-6.6-.1-.6.3-1 .9-1 4.4-.2 7 2.5 7.1 7.6Z"/><path d="M12 11.5c.1-4.6 2.5-7.5 7.1-7.4.6 0 1 .4.9 1-.4 4.4-3.4 6.6-8 6.4Z"/>',
  field:'<path d="M11 3.6a2 2 0 0 1 2 0l7.6 4.5a1 1 0 0 1 0 1.8L13 14.4a2 2 0 0 1-2 0L3.4 9.9a1 1 0 0 1 0-1.8Z"/><path d="m3.2 13.3 7.8 4.6a2 2 0 0 0 2 0l7.8-4.6M3.2 16.8l7.8 4.6a2 2 0 0 0 2 0l7.8-4.6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3.5"/><path d="M8 3v4m8-4v4M3 11h18"/>',
  spark:'<path d="M12.55 3.6c.75 3.85 3.7 6.8 7.55 7.55a.45.45 0 0 1 0 .9c-3.85.75-6.8 3.7-7.55 7.55a.55.55 0 0 1-1.1 0c-.75-3.85-3.7-6.8-7.55-7.55a.45.45 0 0 1 0-.9c3.85-.75 6.8-3.7 7.55-7.55a.55.55 0 0 1 1.1 0Z"/>',
  market:'<path d="M4.3 9h15.4a1.2 1.2 0 0 1 1.2 1.4l-1.5 8.9a2 2 0 0 1-2 1.7H6.6a2 2 0 0 1-2-1.7l-1.5-8.9A1.2 1.2 0 0 1 4.3 9Z"/><path d="m7.8 9 3.4-5.1a1 1 0 0 1 1.6 0L16.2 9M10 13v4m4-4v4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.2v-.7a7.5 7.5 0 0 1 15 0v.7"/>',
  phone:'<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  laptop:'<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2.5 19h19"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6"/><path d="m6 7 1 12.2A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.8L18 7"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
  logout:'<path d="M10 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10"/><path d="m15 8 4 4-4 4M9 12h10"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="m15 5-7 7 7 7"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  drop:'<path d="M11.2 3.1a1 1 0 0 1 1.6 0C15.6 7 19 10.9 19 15a7 7 0 0 1-14 0c0-4.1 3.4-8 6.2-11.9Z"/>',
  check:'<path d="m5 12.5 4.2 4.2L19.5 6.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v1.5m0 16v1.5M2.5 12H4m16 0h1.5M5.3 5.3l1 1m11.4 11.4 1 1M5.3 18.7l1-1M17.7 6.3l1-1"/>',
  snow:'<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/>',
  pin:'<path d="M19 9.5c0 5-5.2 9.9-6.4 11a.9.9 0 0 1-1.2 0C10.2 19.4 5 14.5 5 9.5a7 7 0 0 1 14 0Z"/><circle cx="12" cy="9.5" r="2.2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  edit:'<path d="M5 20a1 1 0 0 1-1-1v-3.2a1 1 0 0 1 .3-.7L14.4 5a2.1 2.1 0 0 1 3 0l1.6 1.6a2.1 2.1 0 0 1 0 3L8.9 19.7a1 1 0 0 1-.7.3H5Z"/><path d="m13 6.5 4.5 4.5"/>',
  archive:'<rect x="3" y="3.5" width="18" height="4.5" rx="1.6"/><path d="M4.5 8v10a2.5 2.5 0 0 0 2.5 2.5h10a2.5 2.5 0 0 0 2.5-2.5V8M10 12h4"/>',
  camera:'<path d="M4.5 7.5h2.6l1.5-2.2a1.5 1.5 0 0 1 1.2-.6h4.4a1.5 1.5 0 0 1 1.2.6l1.5 2.2h2.6A1.5 1.5 0 0 1 21 9v9.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5V9a1.5 1.5 0 0 1 1.5-1.5Z"/><circle cx="12" cy="13.5" r="3.5"/>',
  send:'<path d="M20.2 3.2a.9.9 0 0 1 1.1 1.1l-6.1 16a.9.9 0 0 1-1.7 0l-2.5-6.3-6.3-2.5a.9.9 0 0 1 0-1.7Z"/><path d="m10.9 13.1 6.4-6.4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5m0-9v.1"/>',
  alert:'<path d="M10.3 4.3a2 2 0 0 1 3.4 0l7.3 12.7a2 2 0 0 1-1.7 3H4.7a2 2 0 0 1-1.7-3Z"/><path d="M12 10v3.5m0 3v.1"/>',
  external:'<path d="M14 3.5h6.5V10M20.5 3.5 11 13"/><path d="M10 4.5H6.5A2.5 2.5 0 0 0 4 7v10.5A2.5 2.5 0 0 0 6.5 20H17a2.5 2.5 0 0 0 2.5-2.5V14"/>',
  more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  basket:'<path d="M4.3 10h15.4a1.2 1.2 0 0 1 1.2 1.4l-1.3 7.9a2 2 0 0 1-2 1.7H6.4a2 2 0 0 1-2-1.7l-1.3-7.9A1.2 1.2 0 0 1 4.3 10Z"/><path d="m8 10 3.2-4.8a1 1 0 0 1 1.6 0L16 10"/>',
  eye:'<path d="M2.6 11.4C4.5 7.8 8 5 12 5s7.5 2.8 9.4 6.4a1.3 1.3 0 0 1 0 1.2C19.5 16.2 16 19 12 19s-7.5-2.8-9.4-6.4a1.3 1.3 0 0 1 0-1.2Z"/><circle cx="12" cy="12" r="3"/>',
  expand:'<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>',
  shrink:'<path d="M4 14h6v6M20 10h-6V4M10 14l-6.5 6.5M14 10l6.5-6.5"/>',
  history:'<path d="M3.5 12a8.5 8.5 0 1 0 2.7-6.2L3.5 8.3M3.5 4v4.3h4.3"/><path d="M12 7.5V12l3 2"/>',
};
export const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.leaf}</svg>`;

export const num = value => new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2}).format(value || 0);
export const dateLabel = (value, full = false) => value ? new Date(value + 'T12:00:00').toLocaleDateString('ru-RU', {day: 'numeric', month: full ? 'long' : 'short', ...(full ? {year: 'numeric'} : {})}).replace(' г.', '') : '—';
export const diffDays = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 86400000);
export const plural = (n, one, few, many) => n % 100 >= 11 && n % 100 <= 14 ? many : n % 10 === 1 ? one : n % 10 >= 2 && n % 10 <= 4 ? few : many;
export const safeUrl = url => { try { const u = new URL(url); return u.protocol === 'https:' ? e(u.href) : '#'; } catch { return '#'; } };
export const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export const MONTHS_IN = ['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре'];
const SHORT = ['Я','Ф','М','А','М','И','И','А','С','О','Н','Д'];

// Work icons: one drawing per kind of work. `class="d"` parts get a soft fill, the rest is a 1.7px line.
// Calendar uses the server's metadata.work_type. Legacy kind is only a fallback.
// A legend is derived from actual events, never from every drawing in this library.
// Rounded leaves: the tip is a small arc, the base hides behind the stem. Strokes do not scale with the sprig.
const sprig = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path vector-effect="non-scaling-stroke" d="M0 0v-5.6"/><path class="d" vector-effect="non-scaling-stroke" d="M0-2c-2 0-3.2-1.1-3.2-2.8 0-.3.2-.5.5-.5 1.7 0 2.7 1.2 2.7 3.3Z"/><path class="d" vector-effect="non-scaling-stroke" d="M0-3c0-2 1.1-3.2 2.8-3.2.3 0 .5.2.5.5 0 1.7-1.2 2.7-3.3 2.7Z"/></g>`;
export const WORK = {
  planting:   {label:'Посадка', hint:'С этой даты считается весь план ухода.', color:'#1c7442', bg:'#e3f4e8',
    svg:`<path d="M3.5 20.5h17"/><path class="d" d="M6.6 20.5c1.4-2.3 3.2-3.4 5.4-3.4s4 1.1 5.4 3.4"/>${sprig(12, 17.1, 1.5)}`},
  seedling:   {label:'Рассада', hint:'Выращивание рассады до высадки в грунт.', color:'#3f8f2c', bg:'#e8f5e1',
    svg:`<rect x="6" y="12.6" width="12" height="2.8" rx="1.4"/><path class="d" d="M7.7 15.4h8.6l-1.1 4.6a1.3 1.3 0 0 1-1.3 1H10.1a1.3 1.3 0 0 1-1.3-1Z"/>${sprig(12, 12.6, 1.25)}`},
  observation:{label:'Осмотр', hint:'Посмотрите листья, почву и нет ли вредителей.', color:'#25775f', bg:'#e4f3ee',
    svg:`<circle class="d" cx="10.5" cy="10.5" r="6.5"/><path d="m15.4 15.4 5 5"/>${sprig(10.5, 14, .85)}`},
  stage:      {label:'Контроль развития', hint:'Сравните растение с ожидаемым этапом роста.', color:'#2b7590', bg:'#e4f1f6',
    svg:`<path d="M3.5 20.5h10"/>${sprig(8.5, 20.5, 1.4)}<path d="M18 20.5V4.5"/><path d="m15.8 6.7 2.2-2.2 2.2 2.2M18 10h1.6M18 14h1.6M18 18h1.6"/>`},
  water:      {label:'Полив', hint:'По расчёту из замеров почвы. Перед поливом проверьте влагу.', color:'#2f7fc4', bg:'#e3effa',
    svg:`<path class="d" d="M6.5 9.5H12a1.5 1.5 0 0 1 1.5 1.5v7.2a1.8 1.8 0 0 1-1.8 1.8H6.8A1.8 1.8 0 0 1 5 18.2V11a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M5 11.6H4.3a1.9 1.9 0 0 0 0 3.8H5M13.5 17.2l5.1-5.2M17.2 10.6l2.8 2.8M20.4 8.4v.6M22 10.8v.6M18.4 7.2v.6"/>`},
  nutrition:  {label:'Подкормка', hint:'Совет: только если растению не хватает питания.', color:'#6a8a12', bg:'#eef5d6',
    svg:`<path class="d" d="M11.2 3.1a1 1 0 0 1 1.6 0C15.6 7 18.5 10.4 18.5 14a6.5 6.5 0 0 1-13 0c0-3.6 2.9-7 5.7-10.9Z"/>${sprig(12, 18.2, .85)}`},
  fertilizer: {label:'Удобрение', hint:'Внесение удобрения по анализу почвы.', color:'#8a6a12', bg:'#f6efd8',
    svg:`<path class="d" d="M8.4 7.5h7.2a1.5 1.5 0 0 1 1.5 1.3l1.3 10a1.8 1.8 0 0 1-1.8 2.2H7.4a1.8 1.8 0 0 1-1.8-2.2l1.3-10a1.5 1.5 0 0 1 1.5-1.3Z"/><path d="m9 7.5-.6-2.3a.9.9 0 0 1 .9-1.2h5.4a.9.9 0 0 1 .9 1.2L15 7.5"/>${sprig(12, 18.4, .85)}`},
  harvest:    {label:'Сбор урожая', hint:'Проверьте спелость и соберите, когда урожай готов.', color:'#c06f0c', bg:'#fff0d9',
    svg:`<path d="M7.5 11a4.5 4.5 0 0 1 9 0"/><circle class="d" cx="9.6" cy="9.4" r="1.9"/><circle class="d" cx="13.6" cy="8.7" r="1.9"/><path class="d" d="M4.3 11h15.4a1.2 1.2 0 0 1 1.2 1.4l-1.2 6.9a2 2 0 0 1-2 1.7H6.3a2 2 0 0 1-2-1.7l-1.2-6.9A1.2 1.2 0 0 1 4.3 11Z"/><path d="m8.6 14.5.3 3M12 14.5v3m3.4-3-.3 3"/>`},
  care:       {label:'Уход', hint:'Общий уход за посадкой.', color:'#c4455b', bg:'#fdebef',
    svg:`<path class="d" d="M12 19.6a1.3 1.3 0 0 1-.8-.3C8.6 17.1 4.5 13.8 4.5 10A3.9 3.9 0 0 1 12 8.3 3.9 3.9 0 0 1 19.5 10c0 3.8-4.1 7.1-6.7 9.3a1.3 1.3 0 0 1-.8.3Z"/>${sprig(12, 16, .75)}`},
  pruning:    {label:'Обрезка', hint:'Уберите лишние побеги, сформируйте куст.', color:'#6b4fa6', bg:'#efeaf8',
    svg:`<circle class="d" cx="6.5" cy="17.5" r="2.8"/><circle class="d" cx="17.5" cy="17.5" r="2.8"/><path d="M8.6 15.6 16 4.5M15.4 15.6 8 4.5"/>`},
  weeding:    {label:'Прополка', hint:'Уберите сорняки рядом с растениями.', color:'#8a5a33', bg:'#f4ece3',
    svg:`<path d="M3.5 20.5h8"/>${sprig(6.8, 20.5, .9)}<path d="m10.8 13.2 6.4-6.4"/><rect class="d" x="15.4" y="3.6" width="5.4" height="3.6" rx="1.3" transform="rotate(45 18.1 5.4)"/>`},
  loosening:  {label:'Рыхление', hint:'Разрыхлите почву: корням нужен воздух и влага.', color:'#7a6544', bg:'#f2eee6',
    svg:`<path d="M12 2.8v5.8"/><rect class="d" x="4.5" y="8.6" width="15" height="2.6" rx="1.3"/><path d="M6 11.2v3.4M9 11.2v3.4M12 11.2v3.4M15 11.2v3.4M18 11.2v3.4M3.5 20.5h17"/>`},
  protection: {label:'Защита', hint:'Защита от вредителей и болезней.', color:'#b2432b', bg:'#fdecea',
    svg:`<path class="d" d="M11.3 3.3a2 2 0 0 1 1.4 0l5.6 2.2a1.2 1.2 0 0 1 .7 1.1v4.9c0 4.4-2.9 7.7-6.4 9.2a1.5 1.5 0 0 1-1.2 0C7.9 19.2 5 15.9 5 11.5V6.6a1.2 1.2 0 0 1 .7-1.1Z"/>${sprig(12, 16.2, .8)}`},
  dormancy:   {label:'Покой', hint:'Зимний покой: укрыть, без полива и подкормок.', color:'#4a6496', bg:'#e9eef8',
    svg:`<path d="M3.5 20.5h17"/><path class="d" d="M6.4 20.5c1.4-2 3.3-3 5.6-3s4.2 1 5.6 3"/><path d="M12 3.5v10M7.7 6l8.6 5M16.3 6l-8.6 5"/>`},
};
Object.assign(WORK, {
  sowing: {...WORK.planting, label:'Посев семян', hint:'Фактический посев: начало цикла культуры из семян.',
    svg:'<path d="M3 20h18M5 17h14M8 5l7 3-4 4-5-2Z"/><ellipse class="d" cx="12" cy="14" rx="1.3" ry=".8"/><ellipse class="d" cx="17" cy="14" rx="1.3" ry=".8"/>'},
  transplanting: {...WORK.seedling, label:'Высадка рассады', hint:'Перенос готовой рассады на участок, а не посев семян.'},
  watering: {...WORK.water, label:'Полив', hint:'Предварительный план или расчёт по замерам — основание указано в задаче. Перед поливом проверьте влагу.'},
  feeding: {...WORK.nutrition, label:'Оценка подкормки'},
  harvest: {...WORK.harvest, label:'Спелость и сбор', hint:'Проверить зрелость; собирать только созревший урожай.'},
  pruning: {...WORK.pruning, label:'Оценка обрезки', hint:'Проверить фазу и необходимость обрезки для этой культуры.'},
  dormancy: {...WORK.dormancy, label:'Покой · осмотр защиты', hint:'Осмотреть защиту в период покоя; это не полив и не подкормка.'},
  inspection: {...WORK.observation},
  moisture_check: {...WORK.observation, label:'Проверка влаги', hint:'Измерить влажность почвы. Это не команда полить.', color:'#2f7fc4', bg:'#e3effa'},
  soil_test: {...WORK.fertilizer, label:'Проверка питания почвы', hint:'Сверить анализ и потребности культуры. Внесение не назначено.',
    svg:'<path d="M9 3h6M10 3v7l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3M8 15h8"/><circle class="d" cx="11" cy="18" r="1"/>'},
  training: {...WORK.stage, label:'Опора и формировка', hint:'Проверить поддержку растений с учётом сорта.'},
  thinning: {...WORK.care, label:'Прореживание', hint:'По развитию и густоте всходов, не автоматически каждый месяц.'},
  hilling: {...WORK.weeding, label:'Окучивание', hint:'Проверить необходимость закрыть оголённые клубни.'},
  verification: {...WORK.observation, label:'Уточнение условий', hint:'Устранить противоречие сезона перед расчётом ухода.', color:'#b2432b', bg:'#fdecea'},
  // Planner 3.4
  soil_prep: {label:'Подготовка почвы', hint:'Подготовить грядку: убрать сорняки, разрыхлить, внести компост по необходимости.', color:'#7a5a33', bg:'#f3ece2',
    svg:'<path d="M3.5 20.5h17M12 3.5v7M10 3.5h4"/><path class="d" d="M9 10.5h6v3.4a3 3 0 0 1-6 0Z"/>'},
  mulching: {label:'Мульчирование', hint:'Слой мульчи сохраняет влагу и сдерживает сорняки.', color:'#8a6a3a', bg:'#f5efe2',
    svg:`<path d="M3.5 20.5h17"/><path class="d" d="M4.6 20.5c.6-1.5 1.9-2.3 3.4-2.3h8c1.5 0 2.8.8 3.4 2.3Z"/>${sprig(12, 18.2, 1.2)}`},
  winter_prep: {label:'Подготовка к зиме', hint:'Укрытие, защита от мороза и грызунов перед зимой.', color:'#4a6496', bg:'#e9eef8',
    svg:`<path d="M3.5 20.5h17"/><path class="d" d="M5.5 20.5a6.5 6.5 0 0 1 13 0Z"/>${sprig(12, 20.5, .9)}<path d="M19 3.5v4M17 5.5h4"/>`},
  spring_start: {label:'Весенний старт', hint:'Первые работы сезона: снять укрытие, осмотреть и привести посадку в порядок.', color:'#b86e0a', bg:'#fff3dc',
    svg:`<circle class="d" cx="17" cy="7" r="2.6"/><path d="M17 2.5v1.2M17 10.3v1.2M12.5 7h1.2M20.3 7h1.2M3.5 20.5h11"/>${sprig(8.5, 20.5, 1.3)}`},
  harvest_care: {label:'Уход при сборе и хранении', hint:'Собрать бережно, убрать остатки и подготовить урожай к хранению.', color:'#2b7590', bg:'#e4f1f6',
    svg:'<path class="d" d="M4.3 11h15.4a1.2 1.2 0 0 1 1.2 1.4l-1.2 6.9a2 2 0 0 1-2 1.7H6.3a2 2 0 0 1-2-1.7l-1.2-6.9A1.2 1.2 0 0 1 4.3 11Z"/><path d="M7.5 11a4.5 4.5 0 0 1 9 0M9 15.6l2 2 4-4.4"/>'},
});
const WORK_ALIASES = {water:'watering', nutrition:'feeding', observation:'inspection'};
export const workOf = value => {
  const key = typeof value === 'string' ? value : value?.metadata?.work_type || value?.kind;
  return WORK[WORK_ALIASES[key] || key] ? WORK_ALIASES[key] || key : 'care';
};
export const workTypes = events => [...new Set(events.map(workOf))];
export const taskTitle = t => t.display_title || t.title || WORK[workOf(t)].label;
export const kindLabel = kind => WORK[workOf(kind)].label;
export function workIcon(kind, cls = '') {
  const k = workOf(kind), w = WORK[k];
  return `<span class="work ${cls}" style="--wc:${w.color};--wb:${w.bg}" title="${e(w.label)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${w.svg}</svg></span>`;
}

// The assistant's face: a farmer in a straw hat, drawn flat in the site palette.
export const farmer = (cls = '') => `<svg class="farmer ${cls}" viewBox="0 0 48 48" aria-hidden="true"><defs><clipPath id="farmer-clip"><circle cx="24" cy="24" r="24"/></clipPath></defs><g clip-path="url(#farmer-clip)"><circle cx="24" cy="24" r="24" fill="#1c7442"/><path d="M11 50c1.6-7.4 6.6-11 13-11s11.4 3.6 13 11" fill="#d9f27a"/><path d="M20.5 39.6 24 44l3.5-4.4" fill="none" stroke="#1c7442" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="28" r="9.2" fill="#f4d2a8"/><path d="M15.6 21.5c0-5.6 3.8-9.2 8.4-9.2s8.4 3.6 8.4 9.2" fill="#e8bf5a"/><path d="M9.5 22.6c4.3-2 9.2-3 14.5-3s10.2 1 14.5 3c-4.3 1.4-9.2 2-14.5 2s-10.2-.6-14.5-2Z" fill="#d49b2f"/><path d="M16 19.2h16" stroke="#1c7442" stroke-width="2.2"/><circle cx="20.4" cy="28.4" r="1.25" fill="#14261b"/><circle cx="27.6" cy="28.4" r="1.25" fill="#14261b"/><path d="M21 32.2c1.8 1.5 4.2 1.5 6 0" fill="none" stroke="#14261b" stroke-width="1.6" stroke-linecap="round"/><circle cx="17.6" cy="31.4" r="1.7" fill="#f2a98a" opacity=".7"/><circle cx="30.4" cy="31.4" r="1.7" fill="#f2a98a" opacity=".7"/></g></svg>`;

// Real photos for the 36 catalogue crops; anything unknown keeps its emoji on a tinted tile.
const PHOTOS = new Set(['tomato','cucumber','potato','carrot','beet','onion','garlic','pepper','chili','eggplant','cabbage','broccoli','cauliflower','zucchini','pumpkin','melon','watermelon','corn','bean','pea','radish','lettuce','spinach','arugula','dill','parsley','basil','strawberry','raspberry','currant','gooseberry','grape','apple','pear','plum','apricot']);
export function cropPhoto(crop, {cls = '', alt = '', eager = false} = {}) {
  if (!PHOTOS.has(crop.id)) return `<span class="crop-emoji ${cls}" aria-hidden="true">${e(crop.emoji || '🌱')}</span>`;
  return `<img class="crop-photo ${cls}" src="/AgroLife/assets/crops/${crop.id}.webp" alt="${e(alt)}" ${eager ? '' : 'loading="lazy"'} decoding="async">`;
}
export function cropIcon(crop, cls = '') {
  if (!PHOTOS.has(crop.id)) return `<span class="crop-icon ${cls}" aria-hidden="true"><span>${e(crop.emoji || '🌱')}</span></span>`;
  return `<span class="crop-icon ${cls}" aria-hidden="true"><img src="/AgroLife/assets/crops/${crop.id}-icon.webp" alt="" loading="lazy" decoding="async"></span>`;
}

// Twelve months in one line: planting (green), growing (light), harvest (amber), current month outlined.
export function seasonStrip({planting = [], growing = [], harvest = []}, currentMonth, cls = '') {
  const names = list => list.map(m => MONTHS[m - 1].toLowerCase()).join(', ');
  return `<div class="season-strip ${cls}" role="img" aria-label="Посадка: ${names(planting) || 'нет окна'}. Сбор: ${names(harvest) || 'не указан'}.">${SHORT.map((label, i) => {
    const m = i + 1, state = planting.includes(m) ? 'plant' : harvest.includes(m) ? 'harvest' : growing.includes(m) ? 'grow' : '';
    return `<span class="month ${state} ${m === currentMonth ? 'now' : ''}"><i></i><b>${label}</b></span>`;
  }).join('')}</div>`;
}
