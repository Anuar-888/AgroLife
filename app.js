import {escape as e, icon, num, dateLabel, diffDays, plural, safeUrl, MONTHS, MONTHS_IN, kindLabel, workIcon, workOf, workTypes, taskTitle, WORK, farmer, cropPhoto, cropIcon, seasonStrip} from './ui.js';

// Backend 3.2: provisional plans, phase observations and weather revisions.
// The server owns every date: planting windows, previews, plans and harvest windows are only displayed here.
const $ = s => document.querySelector(s);
const app = $('#app');
const modal = $('#modal');
const S = {catalog:[], crops:{}, regions:{}, fields:[], tasks:[], recommendations:[], user:null, today:new Date().toLocaleDateString('en-CA'),
  options:{}, authMode:'login', plantFilter:'now', group:'Все', search:'', month:'', selectedDay:'', calendarField:'', calendarMode:'month', calendarWork:'', calendar:null, agendaLimit:80, events:[], messages:[],
  listings:[], chatField:'', chatWide:(() => { try { return localStorage.getItem('agrolife-chat-wide') === '1'; } catch { return false; } })(), chatOpen:false, chatLoaded:false, chatDraft:'', image:null, imageName:'', marketCategory:'produce', marketKind:'all', marketSearch:'', renderId:0};

let toastTimer;
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 4500); }
async function api(path, data, method = 'POST', timeout = 0) {
  const options = {method: data === undefined ? 'GET' : method, credentials: 'same-origin'}, stop = timeout ? new AbortController() : null;
  if (stop) options.signal = stop.signal;
  const timer = stop && setTimeout(() => stop.abort(), timeout);
  if (data !== undefined) Object.assign(options, {headers: {'Content-Type': 'application/json', 'X-Agrolife': '1'}, body: JSON.stringify(data)});
  let response;
  try { response = await fetch('/api' + path, options); }
  catch {
    const late = stop?.signal.aborted, error = new Error(late ? 'Сервер не ответил вовремя.' : navigator.onLine ? 'Сервер не отвечает. Попробуйте ещё раз.' : 'Нет подключения к интернету.');
    error.status = 0; error.code = late ? 'timeout' : 'network'; throw error;
  } finally { clearTimeout(timer); }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(body.error || 'Не удалось выполнить запрос'); error.status = response.status; error.body = body; throw error; }
  return body;
}
async function refresh() {
  const data = await api('/state');
  Object.assign(S, data);
  if (!S.month) S.month = S.today.slice(0, 7);
  if (!S.selectedDay) S.selectedDay = S.today;
  if (data.ai_enabled && !data.recommendations_cached) {
    try { const result = await api('/recommendations', {}); S.recommendations = result.recommendations; S.recommendations_mode = result.mode; } catch { S.recommendations_mode = 'reference'; }
  }
}

// ---------- Season: everything here comes from /api/planting-options ----------
const thisYear = () => Number(S.today.slice(0, 4));
const thisMonth = () => Number(S.today.slice(5, 7));
async function loadSeason() {
  const years = [thisYear(), thisYear() + 1].filter(y => !S.options[y]);
  const loaded = await Promise.all(years.map(y => api('/planting-options?year=' + y)));
  years.forEach((y, i) => { S.options[y] = Object.fromEntries(loaded[i].options.map(o => [o.crop_id, o])); });
}
const range = ([a, b] = []) => a ? Array.from({length: ((b - a + 12) % 12) + 1}, (_, i) => ((a - 1 + i) % 12) + 1) : [];
function seasonOf(id) {
  const now = S.options[thisYear()]?.[id], next = S.options[thisYear() + 1]?.[id];
  const windows = [...(now?.windows || []), ...(next?.windows || [])];
  const today = now?.today_assessment || {};
  return {
    canPlant: !!today.can_plant, issues: today.issues || [],
    current: today.can_plant ? windows.find(w => w.start <= S.today && w.end >= S.today) : null,
    next: windows.find(w => w.start > S.today) || null,
    months: {planting: now?.conditions?.planting_months || [], growing: now?.conditions?.growing_months || [], harvest: range(S.crops[id]?.harvest_months)},
  };
}
const plantableNow = () => S.catalog.filter(c => seasonOf(c.id).canPlant);
const maturity = c => c.years ? `${c.years.join('–')} ${plural(c.years[1], 'год', 'года', 'лет')} до плодоношения` : `${c.days.join('–')} дней до урожая`;
const capital = text => text ? text[0].toUpperCase() + text.slice(1) : '';
const when = d => d && d.slice(0, 4) !== S.today.slice(0, 4) ? dateLabel(d, true) : dateLabel(d);
const short = d => d && d.slice(0, 4) !== S.today.slice(0, 4) ? `${dateLabel(d)} ${d.slice(0, 4)}` : dateLabel(d);
const KIND_WORDS = {observation:['осмотр','осмотра','осмотров'], stage:['осмотр','осмотра','осмотров'], harvest:['проверка спелости','проверки спелости','проверок спелости'], nutrition:['совет по питанию','совета по питанию','советов по питанию'], water:['полив','полива','поливов'], planting:['посадка','посадки','посадок']};
const kindCount = (kind, n) => `${n} ${plural(n, ...(KIND_WORDS[kind] || ['дело','дела','дел']))}`;

// ---------- Field state: never compute harvest as date + days (contract §1) ----------
function fieldState(f) {
  const p = f.plan;
  if (!p.forecast_available || p.status === 'needs_review' || f.plan_requires_review) return {key:'review', label:'План требует проверки', tone:'warn', progress:null};
  const start = p.first_harvest_window?.start || p.harvest_start, end = p.first_harvest_window?.end || p.harvest_end;
  if (S.today < f.planting_date) return {key:'planned', label:`Посадка ${dateLabel(f.planting_date)}`, tone:'info', progress:0};
  if (start && S.today < start) {
    const total = Math.max(1, diffDays(start, f.planting_date)), left = diffDays(start, S.today);
    const label = p.first_bearing && left > 300 ? `Плодоношение ~${p.first_bearing.earliest_year}–${p.first_bearing.latest_year}` : `До урожая ~${left} ${plural(left, 'день', 'дня', 'дней')}`;
    return {key:'growing', label, tone:'green', progress: Math.max(0.03, Math.min(1, diffDays(S.today, f.planting_date) / total))};
  }
  if (end && S.today <= end) return {key:'harvest', label:'Время проверять урожай', tone:'sun', progress:1};
  if (p.plan_end && S.today <= p.plan_end) return {key:'late', label:'Уход продолжается', tone:'sun', progress:1};
  return {key:'done', label:'Сезон завершён', tone:'muted', progress:1};
}
const activeFields = () => S.fields.filter(f => !f.archived);
// Tariff rule: one planting opens one season of 12 months from the planting date (shown only; not yet enforced by the server).
const cropOf = f => S.crops[f.crop_id] || f.plan.crop_snapshot;

// ---------- Building blocks ----------
const button = (label, action, ic = 'plus', cls = 'primary', attrs = '') => `<button class="btn ${cls}" data-action="${action}" ${attrs}>${icon(ic)}<span>${label}</span></button>`;
const chip = (label, tone = '') => `<span class="chip ${tone}">${label}</span>`;
const heading = (title, text = '', action = '') => `<header class="page-head"><div><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}</div>${action}</header>`;
const empty = (title, text, action = '') => `<div class="empty">${icon('sprout')}<h3>${title}</h3><p>${text}</p>${action}</div>`;
const note = (html, tone = '') => `<div class="note ${tone}">${icon(tone === 'warn' ? 'alert' : 'info')}<div>${html}</div></div>`;
const field = (name, label, value = '', attrs = '', hint = '') => `<label class="input"><span>${label}</span><input name="${name}" value="${e(value)}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const formError = () => '<div class="form-error" role="alert" tabindex="-1" hidden></div>';
const legend = () => `<div class="season-legend"><span><i class="plant"></i>Посадка</span><span><i class="grow"></i>Рост</span><span><i class="harvest"></i>Сбор</span></div>`;
function seasonChip(id) {
  const s = seasonOf(id);
  if (s.canPlant) return chip(`${icon('check')}Можно сейчас${s.current ? ' · до ' + dateLabel(s.current.end) : ''}`, 'go');
  if (s.next) return chip(`${icon('clock')}Посадка с ${short(s.next.start)}`, 'wait');
  return chip('Нет окна в ваших условиях', 'muted');
}

function cropCard(c) {
  const s = seasonOf(c.id);
  return `<article class="crop-card ${s.canPlant ? 'can' : ''}">
    <button class="crop-cover" data-action="crop-detail" data-id="${c.id}" aria-label="Подробнее: ${e(c.name)}">${cropPhoto(c, {alt: c.name})}${seasonChip(c.id)}</button>
    <div class="crop-body"><div class="crop-title"><h3><button data-action="crop-detail" data-id="${c.id}">${e(c.name)}</button></h3><span>${e(c.group)}</span></div>
    <p class="crop-meta">${e(capital(c.basis_label))} · ${maturity(c)}</p>${seasonStrip(s.months, thisMonth(), 'compact')}
    ${s.canPlant ? `<p class="crop-window go">${icon('check')}Окно открыто до ${short(s.current?.end)}</p>${button('Посадить', 'plant', 'plus', 'primary block', `data-crop="${c.id}"`)}`
      : s.next ? `<p class="crop-window">${icon('calendar')}Окно: ${dateLabel(s.next.start)} – ${short(s.next.end)}</p>${button('Запланировать', 'plant', 'calendar', 'ghost block', `data-crop="${c.id}"`)}`
      : `<p class="crop-window">${icon('info')}В ваших условиях окна нет</p>${button('Подробнее', 'crop-detail', 'info', 'ghost block', `data-id="${c.id}"`)}`}</div></article>`;
}
function fieldCard(f) {
  const c = cropOf(f), st = fieldState(f);
  return `<a class="field-card" href="#field/${f.id}"><div class="field-cover">${cropPhoto(c, {alt: c.name})}${chip(st.label, st.tone)}</div>
    <div class="field-body"><div class="field-title">${cropIcon(c)}<div><h3>${e(f.name)}</h3><span>${e(c.name)} · ${num(f.area)} м²</span></div></div>
    ${st.progress === null ? `<p class="field-warn">${icon('alert')}Даты урожая не рассчитаны — откройте посадку</p>` : `<div class="track"><span style="width:${Math.round(st.progress * 100)}%"></span></div>`}
    <div class="field-dates"><span>${icon('leaf')}${dateLabel(f.planting_date)}</span><span>${icon('basket')}${f.plan.forecast_available && f.plan.harvest_start ? dateLabel(f.plan.harvest_start) + ' – ' + when(f.plan.harvest_end) : 'нужна проверка'}</span></div></div></a>`;
}
function taskRow(t) {
  const late = t.status === 'planned' && t.date < S.today, c = S.crops[t.crop_id];
  return `<button class="task ${t.status !== 'planned' ? 'closed' : ''} ${late ? 'late' : ''}" data-action="event-detail" data-id="${t.id}">
    ${workIcon(t, t.status === 'done' ? 'is-done' : '')}
    <span class="task-text"><strong>${e(taskTitle(t))}</strong><small>${c ? cropIcon(c, 'tiny') : ''}${e(t.field_name || '')}${t.optional ? ' · по желанию' : ''}</small></span>
    <span class="task-date">${t.status === 'done' ? 'Готово' : t.status === 'skipped' ? 'Пропущено' : late ? 'Просрочено' : t.date === S.today ? 'Сегодня' : dateLabel(t.date)}</span></button>`;
}

// ---------- Auth: one simple card ----------
// Guests open straight onto sign-in; #register opens registration.
function guestView() {
  const page = location.hash.slice(1);
  if (['forgot', 'delete-request', ...LINK_PAGES].includes(page)) { linkView(page); return; }
  S.authMode = page === 'register' ? 'register' : 'login';
  authView();
}
function authView() {
  const register = S.authMode === 'register';
  app.innerHTML = `<main class="auth"><div class="auth-card">
    <span class="logo">${icon('leaf')}<span>Agrolife</span></span>
    <h1>${register ? 'Создайте аккаунт' : 'С возвращением'}</h1>
    <p class="lead">${register ? 'Город и условия нужны, чтобы рассчитать сезон именно для вашего участка.' : 'Войдите, чтобы открыть свой сезон и посадки.'}</p>
    <div class="tabs" role="tablist"><a role="tab" aria-selected="${!register}" href="#login" class="${!register ? 'on' : ''}">Вход</a><a role="tab" aria-selected="${register}" href="#register" class="${register ? 'on' : ''}">Регистрация</a></div>
    <form id="auth-form" class="form">${formError()}
      ${register ? `${field('name', 'Как вас зовут', '', 'required maxlength="60" autocomplete="given-name"')}
      <div class="grid-2">${field('location', 'Город', '', 'maxlength="120" placeholder="Например, Алматы"', 'Сезон определится по городу')}
      <label class="input"><span>Где выращиваете</span><select name="environment"><option value="open">Открытый грунт</option><option value="greenhouse">Теплица</option></select></label></div>
      <label class="input"><span>Регион, если города нет в списке</span><select name="region">${Object.entries(S.regions).map(([id, r]) => `<option value="${id}" ${id === 'southeast' ? 'selected' : ''}>${e(r.name)}</option>`).join('')}</select></label>` : ''}
      ${field('email', 'Электронная почта', '', 'type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"')}
      ${field('password', 'Пароль', '', `type="password" required minlength="10" maxlength="256" autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="Не менее 10 символов"`)}
      ${register ? '' : '<a class="link forgot" href="#forgot">Забыли пароль?</a>'}
      <button class="btn primary large" type="submit">${register ? 'Создать аккаунт' : 'Войти'}${icon('arrow')}</button></form>
    <div class="or"><span>или</span></div>${button('Посмотреть пример хозяйства', 'demo', 'eye', 'ghost large block')}
    <p class="fine">${icon('lock')}Данные хранятся в вашем аккаунте. Пример открывает отдельные демо-данные. <a class="link" href="/AgroLife/privacy.html">Конфиденциальность</a></p></div></main>`;
}

// ---------- Shell ----------
const NAV = [['overview', 'Мой сезон', 'sun', 'Сезон'], ['plant', 'Посадить', 'sprout'], ['fields', 'Мои посадки', 'field', 'Посадки'], ['calendar', 'Календарь', 'calendar'], ['market', 'Рынок', 'market']];
const ALIASES = {home: 'overview', forgot: 'overview', 'delete-request': 'overview', catalog: 'plant', 'my-crops': 'fields', today: 'overview', login: 'overview', register: 'overview'};
function route() { const r = location.hash.slice(1) || 'overview'; const [page, id] = r.split('/AgroLife/'); return {page: ALIASES[page] || page, id}; }
const TITLES = {overview:'Мой сезон', plant:'Посадить', fields:'Мои посадки', field:'Посадка', calendar:'Календарь', market:'Рынок', account:'Аккаунт', subscription:'Подписка'};
// Phone tab bar: the calendar, the heart of the plan, sits in the middle with a green outline.
const TABS = ['overview', 'plant', 'calendar', 'fields', 'market'];
function shell() {
  const p = S.user.profile, {page} = route(), active = page === 'field' ? 'fields' : page;
  const link = ([id, label, ic, shortLabel], compact, cls = '') => `<a href="#${id}" class="${cls} ${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${compact && shortLabel || label}</span></a>`;
  app.innerHTML = `<div class="shell"><header class="top"><div class="top-inner">
    <a class="logo" href="#overview">${icon('leaf')}<span>Agrolife</span></a>
    <nav class="nav" aria-label="Разделы">${NAV.map(item => link(item)).join('')}</nav>
    <a class="sub-pill ${active === 'subscription' ? 'on' : ''}" href="#subscription">${icon('spark')}<span>Подписка</span></a>
    <details class="more user-menu"><summary class="avatar" aria-label="Аккаунт: ${e(p.name)}">${e(p.name[0].toUpperCase())}</summary><div class="more-menu"><div class="menu-who"><strong>${e(p.name)}</strong><small>${p.demo ? 'Демо-аккаунт' : e(S.user.email)}</small></div><a href="#account" class="${active === 'account' ? 'on' : ''}">${icon('user')}<span>Аккаунт и условия</span></a><a href="#subscription" class="${active === 'subscription' ? 'on' : ''}">${icon('spark')}<span>Подписка</span></a>${installItem()}<button data-action="logout">${icon('logout')}<span>Выйти</span></button></div></details></div></header>
    ${p.demo ? `<div class="demo-bar">${icon('eye')}<span>Демо-хозяйство: данные для примера</span><button data-action="create-real">Создать аккаунт ${icon('arrow')}</button></div>` : ''}
    <main id="content" class="content" tabindex="-1"></main>
    <nav class="tabbar" aria-label="Разделы">${TABS.map(id => link(NAV.find(item => item[0] === id), true, id === 'calendar' ? 'tab-heart' : '')).join('')}</nav></div>`;
}

// ---------- Screens ----------
function overview() {
  const p = S.user.profile, m = thisMonth(), now = plantableNow(), fields = activeFields();
  const later = S.catalog.map(c => ({c, s: seasonOf(c.id)})).filter(x => !x.s.canPlant && x.s.next).sort((a, b) => a.s.next.start.localeCompare(b.s.next.start));
  const firstNext = later[0]?.s.next.start, nextGroup = later.filter(x => x.s.next.start === firstNext).map(x => x.c);
  const counts = Array.from({length: 12}, (_, i) => S.catalog.filter(c => seasonOf(c.id).months.planting.includes(i + 1)).length), peak = Math.max(1, ...counts);
  const tasks = S.tasks.filter(t => t.status === 'planned').slice(0, 5);
  const place = p.location || S.regions[p.region]?.name || 'ваш регион';
  return `<section class="season-hero">
    <div class="season-copy"><span class="kicker">${icon('sun')}Мой сезон · ${e(place)} · ${p.environment === 'greenhouse' ? 'теплица' : 'открытый грунт'}</span>
      <h1>${now.length ? `В ${MONTHS_IN[m - 1]} можно посадить ${now.length} ${plural(now.length, 'культуру', 'культуры', 'культур')}` : `В ${MONTHS_IN[m - 1]} посадок нет — время планировать`}</h1>
      <p>${now.length ? `Сроки проверены для ваших условий.${nextGroup.length ? ` Следующее окно откроется ${dateLabel(firstNext, true)}: ${e(nextGroup.slice(0, 3).map(c => c.name.toLowerCase()).join(', '))}${nextGroup.length > 3 ? ' и другие' : ''}.` : ''}` : nextGroup.length ? `Ближайшее окно откроется ${dateLabel(firstNext, true)}: ${e(nextGroup.slice(0, 4).map(c => c.name.toLowerCase()).join(', '))}.` : 'Проверьте город и условия в аккаунте.'}</p>
      <div class="hero-actions">${button(now.length ? 'Выбрать, что посадить' : 'Смотреть культуры', 'go-plant', 'sprout', 'light')}<a class="link light" href="#account">Изменить условия ${icon('arrow')}</a></div></div>
    <div class="season-chart" role="img" aria-label="Сколько культур можно сажать в каждом месяце">${counts.map((n, i) => `<span class="${i + 1 === m ? 'now' : ''}"><i style="height:${Math.round(n / peak * 100)}%"></i><b data-s="${MONTHS[i][0]}">${MONTHS[i].slice(0, 3)}</b></span>`).join('')}<small>Окна посадки по месяцам</small></div></section>
  ${subscriptionLive() ? '' : `<a class="sub-banner" href="#subscription">${icon('spark')}<span><strong>Подписка Agrolife</strong><small>Асыл, анализ фото, погода и сколько угодно посадок</small></span>${icon('chevron')}</a>`}
  <div class="two-col"><section class="section"><div class="block-head"><h2>Мои посадки <span class="count">${fields.length}</span></h2>${fields.length ? `<a class="link" href="#fields">Все ${icon('arrow')}</a>` : ''}</div>
    ${fields.length ? `<div class="field-grid">${fields.slice(0, 4).map(fieldCard).join('')}</div>` : empty('Пока нет посадок', 'Выберите культуру — мы проверим сезон и составим план до урожая.', button('Посадить первую культуру', 'go-plant', 'sprout'))}</section>
  <aside class="section"><div class="block-head"><h2>Ближайшие дела</h2><a class="link" href="#calendar">Календарь ${icon('arrow')}</a></div>
    <div class="card tasks">${tasks.length ? tasks.map(taskRow).join('') : `<div class="quiet">${icon('check')}<p>На ближайшие две недели дел нет. Новая посадка добавит план ухода.</p></div>`}</div>
    <button class="ask" data-action="chat-open">${farmer()}<span><strong>Спросить Асыл</strong><small>${S.ai_enabled ? 'Учитывает ваши посадки и фото' : 'Справочные ответы по вашим культурам'}</small></span>${icon('chevron')}</button></aside></div>
  ${howItWorks()}`;
}
// The care plan in five steps, told with the same icons the calendar uses.
function howItWorks() {
  const steps = [['planting', 'Вы выбираете культуру и дату — сервер проверяет сезон'], ['observation', 'Осмотры по графику: листья, почва, вредители'], ['water', 'Предварительные даты полива, уточнение по погоде и замерам'], ['nutrition', 'Подкормка — только когда она нужна'], ['harvest', 'Окно сбора: когда проверять спелость']];
  return `<section class="section how"><div class="block-head"><h2>Как устроен план ухода</h2><button class="link" data-action="work-legend">Все значки ${icon('arrow')}</button></div>
    <ol class="how-steps">${steps.map(([k, text], i) => `<li style="--i:${i}">${workIcon(k, 'lg')}<strong>${WORK[k].label}</strong><small>${text}</small></li>`).join('')}</ol></section>`;
}
function workLegend() {
  const current = route(), fieldId = current.page === 'field' ? current.id : S.calendarField;
  const events = S.events.filter(t => (!fieldId || t.field_id === fieldId) && (current.page !== 'calendar' || !S.calendarWork || workOf(t) === S.calendarWork));
  openModal('Значки в расписании', `<p>Каждое дело в календаре отмечено своим значком. Проверка влаги — ещё не полив. Окно сбора уточняется по спелости, подкормка — совет по необходимости.</p>
    <div class="legend-grid">${workTypes(events).map(k => `<div class="legend-item">${workIcon(k, 'lg')}<div><strong>${WORK[k].label}</strong><small>${WORK[k].hint}</small></div></div>`).join('') || '<p>В выбранном расписании пока нет работ с датами.</p>'}</div>`, 'wide');
}
function plantView() {
  const now = plantableNow(), groups = ['Все', ...new Set(S.catalog.map(c => c.group))];
  const list = S.catalog.filter(c => (S.plantFilter === 'all' || seasonOf(c.id).canPlant) && (S.group === 'Все' || c.group === S.group) && (c.name + ' ' + c.description).toLowerCase().includes(S.search.toLowerCase()));
  return `${heading('Что посадить', `Сезон рассчитан для ваших условий: ${e(S.user.profile.location || S.regions[S.user.profile.region]?.name || '')}, ${S.user.profile.environment === 'greenhouse' ? 'теплица' : 'открытый грунт'}.`)}
  <div class="toolbar"><div class="segmented"><button data-action="plant-filter" data-value="now" class="${S.plantFilter === 'now' ? 'on' : ''}">Можно сейчас <b>${now.length}</b></button><button data-action="plant-filter" data-value="all" class="${S.plantFilter === 'all' ? 'on' : ''}">Все культуры <b>${S.catalog.length}</b></button></div>
  <label class="search">${icon('search')}<input id="plant-search" value="${e(S.search)}" placeholder="Томат, клубника, укроп…" aria-label="Найти культуру"></label></div>
  <div class="chips">${groups.map(g => `<button data-action="plant-group" data-value="${e(g)}" class="${S.group === g ? 'on' : ''}">${e(g)}</button>`).join('')}</div>
  <div id="plant-results">${list.length ? `<div class="crop-grid">${list.map(cropCard).join('')}</div>` : empty(S.plantFilter === 'now' ? 'Сейчас в этой группе нечего сажать' : 'Ничего не найдено', S.plantFilter === 'now' ? 'Откройте «Все культуры», чтобы увидеть ближайшие окна посадки.' : 'Попробуйте другое название.', S.plantFilter === 'now' ? button('Все культуры', 'plant-filter', 'arrow', 'ghost', 'data-value="all"') : '')}</div>
  ${legend()}${note('Окна посадки — консервативные месячные ориентиры для региона, не прогноз заморозков. Перед посадкой проверьте погоду и сорт.')}`;
}
function fieldsView() {
  const fields = activeFields(), archived = S.fields.length - fields.length;
  return `${heading('Мои посадки', fields.length ? `${fields.length} ${plural(fields.length, 'посадка', 'посадки', 'посадок')} · ${num(fields.reduce((n, f) => n + f.area, 0))} м²` : 'Здесь появятся ваши посадки с планом до урожая.', button('Новая посадка', 'go-plant'))}
  ${fields.length ? `<div class="field-grid wide">${fields.map(fieldCard).join('')}</div>` : empty('Пока нет посадок', 'Начните с культуры, которую можно посадить сейчас.', button('Выбрать культуру', 'go-plant', 'sprout'))}
  ${archived ? `<p class="center"><a class="link" href="#account">${icon('archive')} В архиве: ${archived} — восстановить в аккаунте</a></p>` : ''}`;
}
function timeline(f) {
  const p = f.plan, end = p.plan_end || p.harvest_end;
  if (!p.forecast_available || !end) return '';
  const span = Math.max(1, diffDays(end, f.planting_date)), pos = d => Math.max(0, Math.min(100, diffDays(d, f.planting_date) / span * 100));
  const windows = (p.harvest_windows || []).filter(w => w.start && w.end);
  return `<div class="timeline"><div class="tl-bar">${windows.map(w => `<span class="tl-harvest" style="left:${pos(w.start)}%;width:${Math.max(2, pos(w.end) - pos(w.start))}%"></span>`).join('')}${S.today >= f.planting_date && S.today <= end ? `<span class="tl-now ${pos(S.today) < 12 ? 'start' : pos(S.today) > 88 ? 'end' : ''}" style="left:${pos(S.today)}%"><b>Сегодня</b></span>` : ''}</div>
    <div class="tl-ends"><span>${icon('leaf')}${dateLabel(f.planting_date, true)}<small>${e(p.seasonality?.basis_label || cropOf(f).basis_label)}</small></span><span>${dateLabel(end, true)}<small>горизонт плана</small></span></div></div>`;
}
function irrigationCard(f) {
  const cycle = S.calendar?.fields?.find(c => c.field_id === f.id);
  const p = f.plan, run = cycle ? cycle.irrigation_run : f.irrigation_run, water = cycle?.water_scheduling;
  let message, action = '';
  if (water) {
    message = water.message;
    if (water.can_calculate && !f.archived) action = button(run ? 'Пересчитать' : 'Рассчитать полив', 'irrigation', 'drop', 'ghost block', `data-id="${f.id}"`);
  }
  else if (!p.forecast_available) message = 'Сначала нужен действующий сезонный план. Сохранённая история ухода остаётся доступной.';
  else if (p.profile_snapshot?.environment === 'greenhouse') message = 'Для теплицы нужна отдельная модель микроклимата: наружная погода для расчёта не подходит.';
  else if (S.today < f.planting_date || S.today > p.plan_end) message = 'Расчёт доступен во время цикла выращивания, по свежим замерам почвы.';
  else {
    message = !run ? (p.irrigation?.status === 'provisional' ? 'Предварительные поливы уже в календаре. Замеры почвы нужны для уточнения и расчёта объёма воды.' : 'Расчёт пока не сохранён: нужны замеры влажности почвы и прогноз погоды.')
      : run.weather_invalidated ? 'Погода изменилась: прежние нормы воды отменены. Обновите замеры для нового расчёта.'
      : run.valid_until < S.today ? 'Срок сохранённого сценария истёк. Нужны свежие замеры и пересчёт.'
      : `Сценарий сохранён до ${dateLabel(run.valid_until, true)}. ${run.event_count ? 'Расчётные поливы — в календаре.' : 'В этом сценарии поливов нет.'} Проверяйте влагу; при изменении условий пересчитайте.`;
    if (!f.archived) action = button(run ? 'Пересчитать' : 'Рассчитать полив', 'irrigation', 'drop', 'ghost block', `data-id="${f.id}"`);
  }
  const weather = cycle?.weather_update || f.weather_update;
  return `<section class="card water">${icon('drop')}<h3>План полива</h3><p>${e(message)}</p>${weather ? `<p class="fine">${e(weatherSummary(weather))}</p>` : ''}${action}</section>`;
}
function weatherSummary(weather) {
  return weather.valid_until < S.today
    ? 'Сохранённый прогноз погоды истёк. Даты остаются предварительными до обновления.'
    : `Ближайшие даты уточнены по прогнозу до ${dateLabel(weather.valid_until, true)}. Погода по центру города, не замер на участке.`;
}
function planKinds(events) {
  const counts = {};
  events.forEach(t => { const k = workOf(t); counts[k] = (counts[k] || 0) + 1; });
  const items = Object.entries(counts);
  return items.length ? `<div class="work-row">${items.map(([k, n]) => `<span title="${e(WORK[k].hint)}">${workIcon(k)}<b>${n}</b>${WORK[k].label.toLowerCase()}</span>`).join('')}<button class="link" data-action="work-legend">Что это? ${icon('info')}</button></div>` : '';
}
function fieldView(f, events) {
  const c = cropOf(f), p = f.plan, st = fieldState(f);
  const upcoming = events.filter(t => t.status === 'planned' && t.date >= S.today).slice(0, 6), past = events.filter(t => t.status !== 'planned' || t.date < S.today).slice(-10).reverse();
  const harvestText = p.first_bearing ? `Первое плодоношение ориентировочно ${p.first_bearing.earliest_year}–${p.first_bearing.latest_year}` : c.years ? 'Плодоношение — по сезонам' : 'Окно первого сбора';
  return `<a class="back" href="#fields">${icon('back')}Мои посадки</a>
  <section class="field-hero">${cropPhoto(c, {alt: c.name, eager: true})}<div class="field-hero-copy">${chip(st.label, st.tone)}<h1>${e(f.name)}</h1><p>${e(c.name)} · ${num(f.area)} м²${f.archived ? ' · в архиве' : ''}</p></div>
    <div class="field-hero-actions">${button('Название и заметки', 'edit-field', 'edit', 'glass', `data-id="${f.id}"`)}</div></section>
  ${st.key === 'review' ? `<section class="card review">${icon('alert')}<div><h2>План требует проверки</h2><p>Для этой даты и условий сервер не может построить сезонный прогноз, поэтому даты урожая не показываются. Сохранённая дата посадки: ${dateLabel(f.planting_date, true)}.</p>${(p.seasonality?.issues || []).map(i => `<p class="issue">${e(i.message)}</p>`).join('')}<p>Выполненные задачи сохранены. Чтобы получить план, создайте новую посадку в подходящее окно, а эту можно перенести в архив.</p></div></section>` : ''}
  <div class="field-layout"><div>
    <section class="card plan"><div class="card-head"><h2>От посадки до урожая</h2>${chip('Справочный план', 'muted')}</div>${timeline(f)}${planKinds(events)}
      ${p.forecast_available && p.harvest_start ? `<div class="harvest-box">${icon('basket')}<div><small>${harvestText}</small><strong>${dateLabel(p.harvest_start, true)} — ${dateLabel(p.harvest_end, true)}</strong>${(p.harvest_windows || []).length > 1 ? `<small>Следующие сезоны: ${p.harvest_windows.slice(1, 4).map(w => dateLabel(w.start) + '–' + dateLabel(w.end)).join(', ')}</small>` : ''}</div></div>` : ''}
      <ul class="milestones">${(p.milestones || []).map(m => `<li class="${m.date <= S.today ? 'past' : ''}"><span>${icon(m.date <= S.today ? 'check' : 'clock')}</span><div><strong>${e(m.title)}</strong><small>${dateLabel(m.date, true)}${m.window_end ? ' — ' + dateLabel(m.window_end, true) : ''}${m.precision === 'fact' ? ' · факт' : ' · ориентир'}</small></div></li>`).join('')}</ul>
      <p class="fine">Даты — справочный план для региона, не прогноз урожая. День окончания сбора неизвестен${p.plan_end ? `; уход в календаре до ${dateLabel(p.plan_end, true)}` : ''}.</p></section>
    <section class="card"><div class="card-head"><h2>Ближайшие дела</h2><button class="link" data-action="field-calendar" data-id="${f.id}">В календаре ${icon('arrow')}</button></div>${upcoming.length ? upcoming.map(taskRow).join('') : `<div class="quiet">${icon('check')}<p>Предстоящих дел нет.</p></div>`}</section>
    ${past.length ? `<details class="card fold"><summary>История ухода <span class="count">${past.length}</span></summary>${past.map(taskRow).join('')}</details>` : ''}
  </div><aside>
    <section class="card facts"><div>${icon('calendar')}<small>План ухода</small><strong>${p.plan_end ? 'до ' + dateLabel(p.plan_end, true) : 'нужно уточнить'}</strong><span>${p.first_harvest_in_plan === false ? 'Первый урожай ожидается позже текущего плана ухода' : 'Расчётный горизонт дел, не гарантия последнего сбора'}</span></div><div>${icon('lock')}<small>Дата посадки</small><strong>${dateLabel(f.planting_date, true)}</strong><span>${e(capital(p.seasonality?.basis_label || c.basis_label))}</span></div><div>${icon('lock')}<small>Площадь</small><strong>${num(f.area)} м²</strong><span>${f.area >= 10000 ? num(f.area / 10000) + ' га' : num(f.area / 100) + ' сот.'}</span></div><div>${icon('pin')}<small>Условия при посадке</small><strong>${e(p.profile_snapshot?.location || S.regions[p.profile_snapshot?.region]?.name || '—')}</strong><span>${p.profile_snapshot?.environment === 'greenhouse' ? 'Теплица' : 'Открытый грунт'}</span></div></section>
    ${irrigationCard(f)}
    <section class="card care"><h3>${icon('eye')}Уход</h3><p>${e(c.care?.growth ? c.care.growth : typeof c.care === 'string' ? c.care : '')}</p><h3>${icon('sprout')}Питание</h3><p>${e(c.nutrition || '')} Подкормка — совет, не обязательная процедура.</p>${c.care?.harvest_signs ? `<h3>${icon('basket')}Признаки урожая</h3><p>${e(c.care.harvest_signs)}</p>` : ''}
      <div class="row-links"><button class="link" data-action="crop-detail" data-id="${c.id}">О культуре ${icon('arrow')}</button><button class="link" data-action="field-chat" data-id="${f.id}">Спросить Асыл ${icon('arrow')}</button></div></section>
    <section class="card notes"><h3>Заметки</h3><p class="pre">${e(f.notes || 'Запишите сорт и наблюдения — кнопка «Название и заметки».')}</p></section>
    ${f.plan_revision_id ? `<button class="link" data-action="plan-history" data-id="${f.id}">${icon('history')} История версий плана</button>` : ''}
  </aside></div>
  <p class="fine method">${e(p.assumptions || '')} ${p.forecast_quality === 'reference_plan_not_locally_validated' ? 'План не откалиброван местными опытами.' : ''} <a href="${safeUrl(c.source)}" target="_blank" rel="noopener noreferrer">Источник ${icon('external')}</a></p>`;
}
const CALENDAR_REASONS = {
  before_planting:'Этот месяц раньше посадки.', cycle_finished:'В этом месяце цикл уже завершён.',
  dormancy:'Период покоя: поливы и подкормки не назначены.', season_needs_review:'Нужно уточнить условия посадки — прогноз сбора пока недоступен.',
  no_tasks_in_selected_month:'На этот месяц работ с датами пока нет.',
};
// Calendar: one toolbar line, the month grid with the chosen day, and each planting folded into one quiet row.
function calendarContext() {
  const cycles = (S.calendar?.fields || []).filter(f => !S.calendarField || f.field_id === S.calendarField);
  return cycles.map(c => {
    const f = S.fields.find(x => x.id === c.field_id), crop = S.crops[f?.crop_id], water = c.water_scheduling;
    const windows = c.observed_harvest_windows?.length ? c.observed_harvest_windows : c.harvest_windows || [];
    const pending = c.pending_phase_rules || [];
    // One format for both ends: «30 июн. — 19 сент. 2026»; the start gets its own year only across a new year.
    const period = c.end ? `${dateLabel(c.start)}${c.start.slice(0, 4) !== c.end.slice(0, 4) ? ' ' + c.start.slice(0, 4) : ''} — ${dateLabel(c.end)} ${c.end.slice(0, 4)}` : `${dateLabel(c.start)} — нужна проверка сезона`;
    return `<details class="cycle-row" ${S.calendarField ? 'open' : ''}><summary>${crop ? cropIcon(crop) : workIcon('planting')}<span class="cycle-name"><strong>${e(c.field_name)}</strong><small><span>${period}</span>${windows.length ? `<span>сбор ${dateLabel(windows[0].start)} – ${dateLabel(windows[0].end)}</span>` : ''}</small></span>${c.status === 'needs_review' ? chip('Проверка', 'warn') : ''}${icon('down', 'cycle-caret')}</summary>
      <div class="cycle-body">
        ${c.status === 'needs_review' ? (c.issues || []).map(i => `<p class="fine">${e(i.message)}</p>`).join('') : ''}
        ${water ? `<div class="cycle-item">${workIcon('watering', 'xs')}<p>${e(water.message)}${water.valid_until ? ` Срок сценария: ${dateLabel(water.valid_until, true)}.` : ''}${c.weather_update ? ` ${e(weatherSummary(c.weather_update))}` : ''}</p>${water.can_calculate ? button(['needs_measurements', 'provisional'].includes(water.status) ? 'Рассчитать' : 'Пересчитать', 'irrigation', 'drop', 'ghost small', `data-id="${c.field_id}"`) : ''}</div>` : ''}
        ${pending.length ? `<div class="cycle-item">${workIcon('inspection', 'xs')}<p>${pending.length} ${plural(pending.length, 'работа уточнится', 'работы уточнятся', 'работ уточнятся')} после отметки фазы растения: ${e([...new Set(pending.map(r => r.phase_label))].slice(0, 3).join(', '))}.</p>${c.can_record_phase ? button('Отметить фазу', 'observe-phase', 'eye', 'ghost small', `data-id="${c.field_id}"`) : ''}</div>` : c.can_record_phase && f ? `<div class="cycle-item">${workIcon('inspection', 'xs')}<p>Записывайте, что видите на грядке, — план уточнится.</p>${button('Наблюдение', 'observe-phase', 'eye', 'ghost small', `data-id="${c.field_id}"`)}</div>` : ''}
        <div class="cycle-links"><button class="link" data-action="calendar-jump" data-date="${c.start}">К дате посадки ${icon('arrow')}</button><a class="link" href="#field/${c.field_id}">Открыть посадку ${icon('arrow')}</a></div>
      </div></details>`;
  }).join('');
}
function datedAgenda(events) {
  const visible = events.slice(0, S.agendaLimit), groups = new Map();
  visible.forEach(t => { if (!groups.has(t.date)) groups.set(t.date, []); groups.get(t.date).push(t); });
  return `<section class="card dated-agenda">${[...groups].map(([day, tasks]) => `<section class="agenda-day"><h3>${dateLabel(day, true)}</h3>${tasks.map(taskRow).join('')}</section>`).join('') || `<div class="quiet">${icon('sprout')}<p>Работ с датами пока нет.</p></div>`}
    ${events.length > visible.length ? `<button class="btn ghost block" data-action="calendar-more">Показать ещё · ${events.length - visible.length}</button>` : ''}</section>`;
}
const DAY_RANK = {work: 5, needs_review: 4, monitoring: 3, dormancy: 2, outside_plan: 1, before_planting: 0};
// Identical advice for several plantings is shown once, with the plantings listed.
function dayGuidance(notes) {
  if (!notes?.length) return `<div class="quiet">${icon('check')}<p>В этот день дел нет.</p></div>`;
  const groups = new Map();
  notes.forEach(d => { const key = d.status + '|' + d.guidance; if (!groups.has(key)) groups.set(key, {...d, names: []}); groups.get(key).names.push(d.field_name); });
  return `<div class="day-notes">${[...groups.values()].map(g => `<div class="day-note st-${g.status}"><strong>${e(g.label)}</strong>${notes.length > 1 ? `<small>${e(g.names.join(', '))}</small>` : ''}<p>${e(g.guidance)}</p></div>`).join('')}</div>`;
}
function calendarView() {
  const [year, month] = S.month.split('-').map(Number), first = new Date(year, month - 1, 1), offset = (first.getDay() + 6) % 7, length = new Date(year, month, 0).getDate();
  const baseEvents = S.events.filter(t => !S.calendarField || t.field_id === S.calendarField);
  const cycles = (S.calendar?.fields || []).filter(f => !S.calendarField || f.field_id === S.calendarField);
  const reviewCount = cycles.filter(f => f.status === 'needs_review').length;
  const types = workTypes(baseEvents), events = baseEvents.filter(t => !S.calendarWork || workOf(t) === S.calendarWork), selected = events.filter(t => t.date === S.selectedDay);
  if (!activeFields().length) return `${heading('Календарь', 'Здесь появятся дела по вашим посадкам.')}${empty('Пока нет посадок', 'Выберите культуру — её план появится в календаре.', button('Выбрать культуру', 'go-plant', 'sprout'))}`;
  // Day states from the server (3.4) also explain days without work: dormancy, monitoring, outside the plan.
  const dayState = {}, dayNotes = {};
  cycles.forEach(c => (c.days || []).forEach(d => {
    (dayNotes[d.date] ||= []).push({...d, field_name: c.field_name});
    if (!dayState[d.date] || DAY_RANK[d.status] > DAY_RANK[dayState[d.date].status]) dayState[d.date] = d;
  }));
  let cells = '';
  for (let i = 0; i < Math.ceil((offset + length) / 7) * 7; i++) {
    const day = i - offset + 1;
    if (day < 1 || day > length) { cells += '<span class="cal-blank"></span>'; continue; }
    const key = `${S.month}-${String(day).padStart(2, '0')}`, daily = events.filter(t => t.date === key), kinds = workTypes(daily);
    cells += `<button class="cal-day ${key === S.today ? 'today' : ''} ${key === S.selectedDay ? 'on' : ''} ${daily.length ? 'busy' : ''} ${dayState[key] ? 'st-' + dayState[key].status : ''}" data-action="calendar-day" data-date="${key}" aria-pressed="${key === S.selectedDay}" aria-label="${dateLabel(key, true)}: ${daily.length} ${plural(daily.length, 'дело', 'дела', 'дел')}${kinds.length ? ', ' + kinds.map(kindLabel).join(', ') : ''}${dayState[key] && !daily.length ? ', ' + e(dayState[key].label) : ''}"><b>${day}</b><span class="dots">${(kinds.length > 6 ? kinds.slice(0, 5) : kinds).map(k => workIcon(k, 'mini')).join('')}${kinds.length > 6 ? `<span class="more-dot">+${kinds.length - 5}</span>` : ''}</span></button>`;  // up to six kinds of work, the sixth slot says «+N» when there are more
  }
  const reasons = S.calendarMode === 'month' && !events.some(t => t.date.startsWith(S.month)) ? [...new Set(cycles.map(c => CALENDAR_REASONS[c.empty_reason]).filter(Boolean))] : [];
  return `${heading('Календарь', 'Что сделать и когда — по каждой посадке.')}
    <div class="cal-toolbar"><div class="segmented"><button data-action="calendar-mode" data-mode="month" aria-pressed="${S.calendarMode === 'month'}" class="${S.calendarMode === 'month' ? 'on' : ''}">Месяц</button><button data-action="calendar-mode" data-mode="cycle" aria-pressed="${S.calendarMode === 'cycle'}" class="${S.calendarMode === 'cycle' ? 'on' : ''}">Весь цикл</button></div>
      <select id="calendar-field" aria-label="Посадка"><option value="">Все посадки</option>${activeFields().map(f => `<option value="${f.id}" ${S.calendarField === f.id ? 'selected' : ''}>${e(f.name)}</option>`).join('')}</select>
      ${types.length > 1 ? `<select id="calendar-work" aria-label="Вид работы"><option value="">Все работы</option>${types.map(k => `<option value="${k}" ${S.calendarWork === k ? 'selected' : ''}>${e(kindLabel(k))}</option>`).join('')}</select>` : ''}</div>
    ${reviewCount ? note(`${reviewCount} ${plural(reviewCount, 'посадка требует', 'посадки требуют', 'посадок требуют')} проверки сезона — сбор и поливы для них не рассчитаны. Подробности — в строке посадки ниже.`, 'warn') : ''}
    ${S.calendarMode === 'month' ? `<div class="cal-layout"><section class="card cal"><div class="cal-head"><button class="icon-btn" data-action="prev-month" aria-label="Предыдущий месяц">${icon('back')}</button><h2>${MONTHS[month - 1]} ${year}</h2><button class="icon-btn" data-action="next-month" aria-label="Следующий месяц">${icon('chevron')}</button>${S.month !== S.today.slice(0, 7) || S.selectedDay !== S.today ? `<button class="btn ghost small" data-action="calendar-today">Сегодня</button>` : ''}</div>
      <div class="cal-week">${['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(d => `<span>${d}</span>`).join('')}</div><div class="cal-grid">${cells}</div>
      ${reasons.length ? `<p class="cal-empty">${icon('info')}${e(reasons.join(' '))} <button class="link" data-action="calendar-mode" data-mode="cycle">Весь цикл</button></p>` : ''}
      <div class="kinds">${workTypes(events).slice(0, 5).map(k => `<span>${workIcon(k, 'xs')}${kindLabel(k)}</span>`).join('')}<button class="link" data-action="work-legend">Все значки</button></div></section>
      <aside class="card agenda"><small class="kicker dark">${S.selectedDay === S.today ? 'Сегодня' : 'Выбранный день'}</small><h2>${dateLabel(S.selectedDay, true)}</h2>${selected.length ? selected.map(taskRow).join('') : dayGuidance(dayNotes[S.selectedDay])}</aside></div>` : datedAgenda(events)}
    <section class="section cycles"><div class="block-head"><h2>Посадки</h2></div>${calendarContext()}</section>`;
}
// ---------- Assistant: a farmer button in the bottom-right corner opens the chat ----------
// Messages are DOM nodes filled with textContent: nothing the model or a user wrote is parsed as HTML.
// Light markdown in answers (**bold**, # headings, - and 1. lists) becomes formatting, paragraphs stay.
function answerNode(text) {
  const root = document.createElement('div'); root.className = 'msg-text'; let list = null;
  const inline = (parent, line) => line.split(/(\*\*[^*]+\*\*)/).forEach(part => {
    if (/^\*\*[^*]+\*\*$/.test(part)) { const b = document.createElement('b'); b.textContent = part.slice(2, -2); parent.append(b); }
    else if (part) parent.append(part);
  });
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim(), item = line.match(/^(?:[-*•–]|(\d+)[.)])\s+(.+)$/);
    if (item) {
      const tag = item[1] ? 'OL' : 'UL';
      if (list?.tagName !== tag) { list = document.createElement(tag); root.append(list); }
      const li = document.createElement('li'); inline(li, item[2]); list.append(li); continue;
    }
    list = null;
    if (!line || /^[-*_]{3,}$/.test(line)) continue;
    const head = line.match(/^#{1,6}\s+(.+)$/), p = document.createElement('p');
    if (head) { const b = document.createElement('b'); b.textContent = head[1].replace(/\*\*/g, ''); p.append(b); } else inline(p, line);
    root.append(p);
  }
  return root;
}
function messageNode(m, previous) {
  const box = document.createElement('div'), ai = m.role === 'assistant' && m.mode === 'ai';
  box.className = `msg ${m.role}${m.role === 'assistant' && !ai ? ' reference' : ''}`;
  if (m.image) { const img = document.createElement('img'); img.src = m.image; img.alt = 'Фото растения'; box.append(img); }
  if (m.role === 'assistant') box.append(answerNode(m.content));
  else { const p = document.createElement('p'); p.textContent = m.content; box.append(p); }
  const meta = document.createElement('small'), time = new Date(m.created_at).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
  meta.textContent = m.role === 'user' ? `Вы · ${time}` : ai ? `Асыл · ИИ · ${time}` : `Справочная подсказка — не ответ ИИ${previous?.image ? ' · фото не анализировалось' : ''} · ${time}`;
  box.append(meta);
  return box;
}
const chatHello = () => `<div class="chat-hello">${farmer('hello')}<h3>Здравствуйте! Я Асыл</h3><p>Спросите о поливе, подкормке или сроках сбора. Можно прислать фото растения.</p><div class="prompts">${['Когда ждать урожай?', 'Нужна ли подкормка?', 'Что посадить осенью?'].map(t => `<button data-action="chat-prompt" data-text="${e(t)}">${e(t)}</button>`).join('')}</div></div>`;
// Only the message list is redrawn while the chat is open: rebuilding the composer would drop
// the focus, and a phone closes its keyboard and does not reopen it without a new tap.
function updateMessages() {
  const box = $('#chat-messages'); if (!box) return;
  if (!S.chatLoaded) box.innerHTML = '<div class="chat-hello"><p class="fine">Загружаем переписку…</p></div>';
  else if (!S.messages.length) box.innerHTML = chatHello();
  else box.replaceChildren(...S.messages.map((m, i) => messageNode(m, S.messages[i - 1])));
  box.scrollTop = box.scrollHeight;
}
function renderChat() {
  const root = $('#assistant-root'); if (!root) return;
  if (!S.user) { root.innerHTML = ''; return; }
  const fields = activeFields();
  root.innerHTML = `<section class="chat-panel ${S.chatWide ? 'wide' : ''}" role="dialog" aria-label="Асыл — помощник" ${S.chatOpen ? '' : 'hidden'}>
    <header class="chat-top">${farmer()}<div><strong>Асыл</strong><small>${S.ai_enabled ? 'ИИ · знает ваши посадки' : 'Справочный режим · ИИ пока не подключён'}</small></div><button class="icon-btn chat-size" data-action="chat-wide" aria-label="${S.chatWide ? 'Уменьшить окно' : 'Развернуть чат'}" title="${S.chatWide ? 'Уменьшить окно' : 'Развернуть чат'}">${icon(S.chatWide ? 'shrink' : 'expand')}</button><button class="icon-btn" data-action="chat-close" aria-label="Свернуть чат">${icon('close')}</button></header>
    <label class="chat-about">${icon('field')}<select id="chat-field" aria-label="О какой посадке вопрос"><option value="">Вопрос без привязки к посадке</option>${fields.map(f => `<option value="${f.id}" ${f.id === S.chatField ? 'selected' : ''}>${e(f.name)} · ${e(cropOf(f).name)}</option>`).join('')}</select></label>
    <div class="messages" id="chat-messages"></div>
    <form id="chat-form" class="composer">${formError()}<div id="image-preview"></div><div class="composer-row"><label class="icon-btn" title="Прикрепить фото">${icon('camera')}<span class="sr">Прикрепить фото</span><input id="chat-image" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>
      <textarea name="message" id="chat-message" rows="1" maxlength="5000" placeholder="Ваш вопрос или фото…" aria-label="Сообщение">${e(S.chatDraft)}</textarea><button type="submit" class="send" aria-label="Отправить">${icon('send')}</button></div>
      <p class="fine">Совет по фото — предположение, не диагноз. Асыл не меняет ваши данные.</p></form></section>
  <button class="chat-fab" data-action="chat-toggle" aria-expanded="${S.chatOpen}" aria-label="${S.chatOpen ? 'Свернуть чат с Асыл' : 'Спросить Асыл'}" ${S.chatOpen ? 'hidden' : ''}>${farmer()}<span class="chat-fab-tip">Спросить Асыл</span></button>`;
  updateMessages(); if (S.chatOpen) showImagePreview();
}
async function openChat(fieldId) {
  if (fieldId !== undefined) S.chatField = fieldId;
  S.chatOpen = true; renderChat(); chatSheet(true);
  $('#chat-message')?.focus();  // still inside the tap, so the phone shows its keyboard
  if (!S.chatLoaded) { S.messages = (await api('/messages')).messages; S.chatLoaded = true; updateMessages(); }
}
function clearComposer() {
  S.image = null; S.imageName = ''; S.chatDraft = '';
  const input = $('#chat-message'); if (input) { input.value = ''; input.style.height = 'auto'; }
  showImagePreview();
}
function closeChat() { S.chatOpen = false; chatSheet(false); renderChat(); $('.chat-fab')?.focus(); }
// Phones: the chat is a fixed full-screen sheet. The page underneath is locked, the sheet follows
// the visible area above the keyboard (iOS does not resize the page for it), and Back closes it.
const onPhone = () => matchMedia('(max-width:820px)').matches;
let sheetScroll = 0;
function chatSheet(open) {
  const root = document.documentElement, locked = root.classList.contains('chat-open');
  if (open && onPhone() && !locked) {
    sheetScroll = window.scrollY;
    if (!history.state?.chat) history.pushState({chat: true}, '');  // before locking, so the page entry keeps its scroll position
    root.classList.add('chat-open'); document.body.style.top = -sheetScroll + 'px'; fitSheet();
  } else if (!open && locked) {
    root.classList.remove('chat-open'); document.body.style.top = ''; window.scrollTo(0, sheetScroll);
    if (history.state?.chat) history.back();
  }
}
function fitSheet() {
  const vv = window.visualViewport, root = document.documentElement;
  if (!vv || !root.classList.contains('chat-open')) return;
  root.style.setProperty('--sheet-top', vv.offsetTop + 'px'); root.style.setProperty('--sheet-height', vv.height + 'px');
  const box = $('#chat-messages'); if (box && document.activeElement?.id === 'chat-message') box.scrollTop = box.scrollHeight;
}
window.visualViewport?.addEventListener('resize', fitSheet);
window.visualViewport?.addEventListener('scroll', fitSheet);
window.addEventListener('popstate', () => { if (S.chatOpen && !history.state?.chat) { S.chatOpen = false; chatSheet(false); renderChat(); } });
function marketView() {
  const items = S.listings.filter(l => l.kind === 'sell' && l.category === S.marketCategory && (S.marketKind === 'mine' ? l.mine : l.status === 'active') && (l.title + ' ' + l.location).toLowerCase().includes(S.marketSearch.toLowerCase()));
  return `${heading('Рынок', 'Предложения продавцов: урожай и удобрения. Связь — напрямую с продавцом.', button('Продать', 'add-listing'))}
  <div class="toolbar"><div class="segmented">${[['produce', 'Урожай'], ['fertilizer', 'Удобрения']].map(([k, t]) => `<button data-action="market-category" data-value="${k}" class="${S.marketCategory === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <div class="segmented">${[['all', 'Все'], ['mine', 'Мои']].map(([k, t]) => `<button data-action="market-kind" data-value="${k}" class="${S.marketKind === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <label class="search">${icon('search')}<input id="market-search" value="${e(S.marketSearch)}" placeholder="Название или город" aria-label="Поиск объявлений"></label></div>
  <div id="market-results">${items.length ? `<div class="list-grid">${items.map(l => `<article class="card listing"><div class="listing-top">${chip('Продаётся', 'go')}${l.demo ? chip('Демо', 'wait') : ''}${l.status === 'closed' ? chip('Закрыто', 'muted') : ''}</div><h3>${e(l.title)}</h3><p>${e(l.description)}</p><strong class="price">${l.price ? num(l.price) + ' ₸' : 'По договорённости'}${l.price ? `<small> / ${e(l.unit)}</small>` : ''}</strong><div class="listing-facts"><span>${icon('pin')}${e(l.location)}</span><span>${num(l.quantity)} ${e(l.unit)}</span></div>${button(l.mine ? 'Моё объявление' : 'Связаться', 'listing-detail', 'arrow', 'ghost block', `data-id="${l.id}"`)}</article>`).join('')}</div>` : empty(S.marketKind === 'mine' ? 'У вас пока нет объявлений' : 'Предложений пока нет', 'Выставьте свой урожай или удобрения на продажу.', button('Продать', 'add-listing'))}</div>
  ${note('Оплата и доставка на сайте не подключены. Договаривайтесь с продавцом напрямую.')}`;
}
function profileInputs(p) {
  const months = p.active_months || [];
  return `<div class="grid-2">${field('name', 'Имя', p.name || '', 'required maxlength="60"')}
    <label class="input"><span>Где выращиваете</span><select name="environment" id="profile-env"><option value="open" ${p.environment !== 'greenhouse' ? 'selected' : ''}>Открытый грунт</option><option value="greenhouse" ${p.environment === 'greenhouse' ? 'selected' : ''}>Теплица</option></select></label></div>
  <div class="city"><label class="input"><span>Город</span><div class="input-row"><input name="location" id="city-input" value="${e(p.location || '')}" maxlength="120" placeholder="Например, Алматы" autocomplete="off"><button type="button" class="btn ghost" data-action="city-search">${icon('search')}Найти</button></div><small id="city-status">${p.location_status === 'city_centre' && p.geography ? `Выбран: ${e(p.geography.name)}, ${e(p.geography.admin1 || '')} — сезон по координатам центра города` : 'Город уточняет сезон. Если его нет в справочнике, выберите регион ниже.'}</small></label>
    <input type="hidden" name="location_id" value="${p.location_status === 'city_centre' && p.location_id ? p.location_id : ''}"><div id="city-results"></div></div>
  <label class="input"><span>Регион (если город не найден)</span><select name="region">${Object.entries(S.regions).map(([id, r]) => `<option value="${id}" ${id === p.region ? 'selected' : ''}>${e(r.name)}</option>`).join('')}</select></label>
  <fieldset class="greenhouse" ${p.environment === 'greenhouse' ? '' : 'hidden'}><legend>Теплица</legend><label class="check"><input type="checkbox" name="greenhouse_heated" ${p.greenhouse_heated ? 'checked' : ''}><span>Есть отопление</span></label><label class="check"><input type="checkbox" name="greenhouse_lighting" ${p.greenhouse_lighting ? 'checked' : ''}><span>Есть досветка</span></label><small>Зимний расчёт однолетников возможен только при отоплении и досветке. Отмечайте только то, что действительно есть.</small></fieldset>
  <details class="fold"><summary>Почва, опыт и месяцы выращивания</summary><div class="grid-2"><label class="input"><span>Почва</span><select name="soil">${[['loam', 'Суглинок / средняя'], ['sand', 'Песчаная / лёгкая'], ['clay', 'Глинистая / тяжёлая']].map(([v, t]) => `<option value="${v}" ${p.soil === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="input"><span>Опыт</span><select name="experience"><option value="beginner" ${p.experience !== 'experienced' ? 'selected' : ''}>Только начинаю</option><option value="experienced" ${p.experience === 'experienced' ? 'selected' : ''}>Уже выращиваю</option></select></label></div>
    <div class="months">${MONTHS.map((n, i) => `<label><input type="checkbox" name="active_month" value="${i + 1}" ${months.includes(i + 1) ? 'checked' : ''}><span>${n.slice(0, 3)}</span></label>`).join('')}</div>
    <label class="input"><span>О себе и планах</span><textarea name="activity" rows="2" maxlength="1200" placeholder="Например: выращиваю овощи для семьи">${e(p.activity || '')}</textarea></label></details>`;
}
function accountView() {
  const p = S.user.profile, archived = S.fields.filter(f => f.archived);
  return `${heading('Аккаунт', 'Условия выращивания определяют сезон для новых посадок. Старые планы не пересчитываются.')}
  <div class="account-layout"><form class="card form" id="profile-form">${formError()}${profileInputs(p)}<button class="btn primary" type="submit">${icon('check')}Сохранить</button></form>
  <aside><section class="card me"><span class="avatar big">${e(p.name[0].toUpperCase())}</span><h2>${e(p.name)}</h2><p>${p.demo ? 'Демо-аккаунт' : e(S.user.email)}</p>${p.demo ? '' : `<p class="verify">${S.user.email_verified ? chip(icon('check') + 'Email подтверждён', 'green') : `${chip('Email не подтверждён', 'warn')}<button class="link" data-action="verify-email-request">Подтвердить</button>`}</p>`}${button('Выйти', 'logout', 'logout', 'ghost block')}</section>
    ${p.demo ? '' : `<section class="card sub-card"><h3>Подписка</h3><p>${subscriptionLine()}</p><a class="btn ghost block" href="#subscription">${icon('spark')}Управлять подпиской</a></section>`}
    ${p.demo ? '' : `<form class="card form" id="password-form"><h3>Пароль</h3>${formError()}<input type="email" name="username" value="${e(S.user.email)}" autocomplete="username" hidden>
      ${field('current_password', 'Текущий пароль', '', 'type="password" required minlength="10" maxlength="256" autocomplete="current-password"')}
      ${field('new_password', 'Новый пароль', '', 'type="password" required minlength="10" maxlength="256" autocomplete="new-password" placeholder="Не менее 10 символов"')}
      ${field('repeat_password', 'Повторите новый пароль', '', 'type="password" required minlength="10" maxlength="256" autocomplete="new-password"')}
      <button class="btn ghost block" type="submit">${icon('lock')}Сменить пароль</button></form>
    <section class="card devices"><h3>Устройства</h3><div id="sessions-list"><p class="fine">Загружаем…</p></div>${button('Выйти на всех устройствах', 'revoke-all', 'logout', 'ghost block')}</section>`}
    <section class="card"><h3>Архив посадок <span class="count">${archived.length}</span></h3>${archived.length ? archived.map(f => `<div class="archived">${cropIcon(cropOf(f))}<div><strong>${e(f.name)}</strong><small>${num(f.area)} м² · ${dateLabel(f.planting_date, true)}</small></div><button class="btn ghost small" data-action="restore-field" data-id="${f.id}">Вернуть</button></div>`).join('') : '<p class="fine">Архив пуст.</p>'}</section>
    ${p.demo ? '' : `<section class="card delete-zone"><h3>Удаление аккаунта</h3><p class="fine">Навсегда удаляет профиль, посадки, календарь, переписку с Асылом и объявления.</p>${button('Удалить аккаунт', 'delete-account', 'trash', 'ghost block danger')}</section>`}
    <p class="account-links"><a class="link" href="/AgroLife/privacy.html">Конфиденциальность</a><button class="link" data-action="photo-credits">Авторы фотографий культур</button></p></aside></div>`;
}

// Account deletion (DELETE /api/account): only after explicit consent; the device forgets the account only once the server confirms.
function deleteAccountModal() {
  openModal('Удалить аккаунт?', `<p class="lead">Восстановить аккаунт будет нельзя. Вместе с ним удалятся:</p>${deleteList()}
    <label class="check delete-check"><input type="checkbox" id="delete-confirm"><span>Я понимаю, что данные удалятся без возможности восстановления</span></label>
    ${formError()}
    <div class="modal-actions"><button type="button" class="btn ghost" data-action="close-modal">Отмена</button><button type="button" class="btn destroy" data-action="confirm-delete-account" disabled>${icon('trash')}<span>Удалить навсегда</span></button></div>`);
}
function deleteList() {
  return `<ul class="delete-list"><li>${icon('user')}<span>профиль, email и пароль — вход пропадёт на всех устройствах</span></li><li>${icon('field')}<span>все посадки, включая архив, планы ухода и календарь</span></li><li>${icon('camera')}<span>переписка с Асылом и отправленные фотографии</span></li><li>${icon('market')}<span>ваши объявления на рынке</span></li></ul>
    <p class="fine">Резервные копии сервера и данные, которые ИИ-помощник уже обработал раньше, этим действием сразу не удаляются.</p>`;
}
async function deleteAccount(target) {
  const box = modal.querySelector('.form-error'), label = target.querySelector('span'), controls = modal.querySelectorAll('#delete-confirm, [data-action=close-modal]');
  S.deleting = true; target.disabled = true; controls.forEach(node => node.disabled = true); label.textContent = 'Удаляем…'; box.hidden = true;
  try { await api('/account', {confirm: true}, 'DELETE'); }
  catch (error) {
    S.deleting = false; label.textContent = 'Удалить навсегда'; controls.forEach(node => node.disabled = false); target.disabled = !$('#delete-confirm')?.checked;
    const message = error.status === 401 ? 'Сессия завершилась. Войдите снова и повторите удаление.' : 'Аккаунт не удалён. ' + error.message;
    if (modal.open) { box.textContent = message; box.hidden = false; box.focus(); } else toast(message);
    return;
  }
  S.deleting = false; modal.close();
  await forgetDevice();
  signedOut('#login');
  toast('Аккаунт и его данные удалены.');
}
// Nothing of a deleted account stays on the device: the app's keys in localStorage and its caches.
async function forgetDevice() {
  S.chatWide = false;
  try { Object.keys(localStorage).filter(key => key.startsWith('agrolife-')).forEach(key => localStorage.removeItem(key)); } catch {}
  try { await Promise.all((await caches.keys()).filter(key => key.startsWith('agrolife-')).map(key => caches.delete(key))); } catch {}
}
function forgetSession() {
  document.documentElement.classList.remove('chat-open'); document.body.style.top = '';
  Object.assign(S, {user: null, fields: [], tasks: [], events: [], recommendations: [], listings: [], messages: [], image: null, chatField: '', chatOpen: false, chatLoaded: false, chatDraft: '', calendarField: '', calendar:null, calendarMode:'month', calendarWork:'', options: {}, shellFor: null});
  renderChat();
}
function signedOut(hash) {
  forgetSession(); history.replaceState(null, '', hash); guestView(); window.scrollTo({top: 0, behavior: 'instant'});
}

// ---------- Account lifecycle: links from emails, password, devices ----------
// Links: #reset-password?token=…, #verify-email?token=…, #delete-account?token=…
// The token leaves the address bar at once and stays only in memory until it is used.
const LINK_PAGES = ['reset-password', 'verify-email', 'delete-account'];
function takeLinkToken() {
  const match = location.hash.match(/^#(reset-password|verify-email|delete-account)\?(.*)$/);
  if (!match) return;
  S.link = {kind: match[1], token: new URLSearchParams(match[2]).get('token') || ''};
  history.replaceState(null, '', '#' + match[1]);
}
const linkToken = kind => S.link?.kind === kind && S.link.token ? S.link.token : '';
function authCard(title, lead, body) {
  S.shellFor = null; $('#assistant-root').innerHTML = '';
  app.innerHTML = `<main class="auth"><div class="auth-card"><span class="logo">${icon('leaf')}<span>Agrolife</span></span><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}${body}</div></main>`;
  window.scrollTo({top: 0, behavior: 'instant'});
}
const backLink = (label = 'Ко входу') => S.user ? `<a class="btn ghost large block" href="#account">Вернуться в аккаунт</a>` : `<a class="btn ghost large block" href="#login">${label}</a>`;
const emailField = () => field('email', 'Электронная почта', '', 'type="email" required autocomplete="email" maxlength="254" placeholder="you@example.com"');
// 202 only means the request was accepted: never promise that the email has arrived.
const sentNote = email => note(`Если аккаунт с адресом <b>${e(email)}</b> есть, на него будет отправлена ссылка. Письмо может прийти не сразу — проверьте и папку «Спам».`);
function mailError(error, what) {
  if (error.status === 503) return `Отправка писем пока не подключена, поэтому ${what} сейчас недоступно.`;
  if (error.status === 429) return 'Слишком много запросов. Подождите и попробуйте позже.';
  if (error.status === 400) return 'Ссылка недействительна: она истекла, уже использована или относится к другому действию.';
  return error.message;
}
function linkView(page) {
  ({forgot: forgotView, 'delete-request': deleteRequestView, 'reset-password': resetView, 'verify-email': verifyView, 'delete-account': deleteLinkView})[page]();
}
function forgotView(sentTo = '') {
  authCard('Восстановление пароля', 'Укажите email аккаунта — пришлём ссылку для нового пароля. Она действует 30 минут.', sentTo ? sentNote(sentTo) + backLink()
    : `<form id="forgot-form" class="form">${formError()}${emailField()}<button class="btn primary large" type="submit">Отправить ссылку${icon('arrow')}</button></form><div class="or"><span>или</span></div>${backLink()}`);
}
function deleteRequestView(sentTo = '') {
  authCard('Удаление без входа', 'Укажите email аккаунта — пришлём ссылку для удаления. Она действует 30 минут.', sentTo ? sentNote(sentTo) + backLink()
    : `<form id="delete-request-form" class="form">${formError()}${emailField()}<button class="btn primary large" type="submit">Отправить ссылку${icon('arrow')}</button></form><div class="or"><span>или</span></div>${backLink('Войти и удалить в аккаунте')}`);
}
function resetView(done = false) {
  if (done) return authCard('Пароль изменён', 'Все устройства вышли из аккаунта. Войдите с новым паролем.', `<a class="btn primary large block" href="#login">Войти${icon('arrow')}</a>`);
  if (!linkToken('reset-password')) return authCard('Ссылка не найдена', 'Откройте ссылку из письма ещё раз или запросите новую.', `<a class="btn primary large block" href="${S.user ? '#account' : '#forgot'}">${S.user ? 'Вернуться в аккаунт' : 'Запросить новую ссылку'}</a>`);
  authCard('Новый пароль', 'Придумайте пароль не короче 10 символов и введите его дважды.', `<form id="reset-form" class="form">${formError()}
    ${field('new_password', 'Новый пароль', '', 'type="password" required minlength="10" maxlength="256" autocomplete="new-password"')}
    ${field('repeat_password', 'Повторите пароль', '', 'type="password" required minlength="10" maxlength="256" autocomplete="new-password"')}
    <button class="btn primary large" type="submit">${icon('check')}Сохранить пароль</button></form>`);
}
function verifyView(done = false) {
  if (done) return authCard('Email подтверждён', S.user ? 'Спасибо, адрес подтверждён.' : 'Спасибо, адрес подтверждён. Теперь войдите в аккаунт.', S.user ? `<a class="btn primary large block" href="#overview">Открыть Agrolife</a>` : `<a class="btn primary large block" href="#login">Войти${icon('arrow')}</a>`);
  if (!linkToken('verify-email')) return authCard('Ссылка не найдена', 'Откройте ссылку из письма ещё раз. Новое письмо можно отправить в разделе «Аккаунт».', backLink());
  authCard('Подтверждение email', 'Нажмите кнопку, чтобы подтвердить адрес электронной почты.', `${formError()}${button('Подтвердить email', 'verify-email-confirm', 'check', 'primary large block')}`);
}
function deleteLinkView(done = false) {
  if (done) return authCard('Аккаунт удалён', 'Профиль, посадки, календарь, переписка и объявления удалены.', `<a class="btn primary large block" href="#login">На экран входа</a>`);
  if (!linkToken('delete-account')) return authCard('Ссылка не найдена', 'Ссылка на удаление действует 30 минут. Запросите новую.', `<a class="btn primary large block" href="#delete-request">Запросить новую ссылку</a>${backLink()}`);
  authCard('Удалить аккаунт?', 'Восстановить аккаунт будет нельзя. Вместе с ним удалятся:', `${deleteList()}
    <label class="check delete-check"><input type="checkbox" id="link-delete-confirm"><span>Я понимаю, что данные удалятся без возможности восстановления</span></label>${formError()}
    <div class="modal-actions"><a class="btn ghost" href="${S.user ? '#account' : '#login'}">Отмена</a><button type="button" class="btn destroy" data-action="link-delete-confirm" disabled>${icon('trash')}<span>Удалить навсегда</span></button></div>`);
}
async function confirmVerification(target) {
  const box = $('.auth-card .form-error'); target.disabled = true; box.hidden = true;
  try { await api('/auth/email-verification/confirm', {token: linkToken('verify-email')}); }
  catch (error) { if (error.status === 400) S.link = null; box.textContent = mailError(error, 'подтверждение email'); box.hidden = false; target.disabled = error.status === 400; return; }
  S.link = null;
  if (S.user) { try { await refresh(); } catch {} }
  verifyView(true);
}
async function confirmLinkDeletion(target) {
  const box = $('.auth-card .form-error'), label = target.querySelector('span'), check = $('#link-delete-confirm');
  target.disabled = true; check.disabled = true; label.textContent = 'Удаляем…'; box.hidden = true;
  try { await api('/auth/account-deletion/confirm', {token: linkToken('delete-account'), confirm: true}); }
  catch (error) {
    if (error.status === 400) S.link = null;
    label.textContent = 'Удалить навсегда'; check.disabled = false; target.disabled = error.status === 400 || !check.checked;
    box.textContent = 'Аккаунт не удалён. ' + mailError(error, 'удаление по ссылке'); box.hidden = false; return;
  }
  S.link = null; await forgetDevice(); forgetSession(); deleteLinkView(true);
}
async function requestVerification(target) {
  target.disabled = true;
  try { await api('/auth/email-verification/request', {email: S.user.email}); toast(`Запрос принят: письмо со ссылкой будет отправлено на ${S.user.email}. Ссылка действует 24 часа.`); }
  catch (error) { toast(mailError(error, 'подтверждение email')); }
  finally { target.disabled = false; }
}
async function loadSessions() {
  const box = $('#sessions-list'); if (!box) return;
  const when = s => s ? new Date(s * 1000).toLocaleString('ru-RU', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '—';
  try {
    const {sessions} = await api('/sessions');
    box.innerHTML = sessions.map(s => `<div class="session">${icon(/iPhone|iPad|Android/.test(s.device) ? 'phone' : 'laptop')}<div><strong>${e(s.device)}${s.current ? ' ' + chip('это устройство', 'green') : ''}</strong><small>Вход ${when(s.created_at)} · активность ${when(s.last_seen_at)}</small></div></div>`).join('') || '<p class="fine">Активных входов нет.</p>';
  } catch (error) { box.innerHTML = `<p class="fine">${e(error.message)}</p>`; }
}
function revokeAllModal() {
  openModal('Выйти на всех устройствах?', `<p class="lead">Вход закроется везде, в том числе на этом устройстве. Чтобы продолжить, войдите снова с паролем.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-action="close-modal">Отмена</button><button type="button" class="btn primary" data-action="confirm-revoke-all">${icon('logout')}<span>Выйти везде</span></button></div>`);
}
async function revokeAll(target) {
  target.disabled = true;
  try { await api('/sessions/revoke-all', {}); }
  catch (error) { target.disabled = false; toast(error.status === 429 ? 'Слишком много попыток. Подождите 15 минут.' : error.message); return; }
  modal.close(); signedOut('#login'); toast('Вы вышли на всех устройствах.');
}

// ---------- Subscription (account-level, schema 3) ----------
// The server owns prices, status and access; the page only shows them and sends explicit requests.
const PLAN_LABEL = {monthly: 'Месяц', yearly: 'Год'};
const subscriptionLive = () => ['active', 'trialing', 'past_due', 'canceled'].includes(S.user?.subscription?.status);
const SUB_STATUS = {trialing: 'Пробный период', active: 'Активна', past_due: 'Оплата не прошла', canceled: 'Продление отключено', expired: 'Закончилась', refunded: 'Оформлен возврат'};
const FEATURES = {unlimited_fields: 'Сколько угодно посадок', asyl: 'Асыл — ответы с учётом ваших посадок', photo_analysis: 'Анализ фото растений', weather: 'Погода и прогноз для участка', irrigation_recalculation: 'Пересчёт полива по замерам и погоде'};
const tenge = minor => minor === null || minor === undefined ? '' : (minor / 100).toLocaleString('ru-RU', {maximumFractionDigits: 0}) + ' ₸';
const lastDay = iso => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - 1); return dateLabel(d.toLocaleDateString('en-CA'), true); };  // periods are [start, end)
function subscriptionLine(sub = S.user.subscription) {
  if (!sub) return S.user.entitlements?.enforced ? 'Не оформлена. Бесплатно: календарь, история и одна активная посадка.' : 'Не оформлена. Оплата пока не включена — все функции доступны.';
  const label = `${PLAN_LABEL[sub.plan] || sub.plan} · ${SUB_STATUS[sub.status] || sub.status}`;
  if (sub.status === 'past_due' && sub.grace_until) return `${label}. Доступ сохранится по ${lastDay(sub.grace_until)}.`;
  if (['active', 'trialing', 'canceled'].includes(sub.status)) return `${label}. Доступ по ${lastDay(sub.current_period_end)}${sub.cancel_at_period_end || sub.status === 'canceled' ? ', дальше без продления' : sub.renewal_mode === 'manual' ? ', продление вручную' : ''}.`;
  return `${label}. Календарь и история остаются доступными.`;
}
function subscriptionView() {
  const {plans: P, subscription: sub, usage} = S.billing, demo = S.user.profile.demo;
  const monthly = P.plans.find(x => x.plan === 'monthly')?.amount_minor, live = sub && ['active', 'trialing', 'past_due', 'canceled'].includes(sub.status);
  const why = demo ? 'В демо-хозяйстве подписку оформить нельзя' : !P.enabled ? 'Оплата пока не подключена' : '';
  const plan = x => {
    const yearlySaving = x.plan === 'yearly' && monthly && x.amount_minor ? Math.round(100 - x.amount_minor / (monthly * 12) * 100) : 0;
    return `<div class="plan ${sub?.plan === x.plan && live ? 'current' : ''}"><div class="plan-head"><h3>${PLAN_LABEL[x.plan] || x.plan}</h3>${yearlySaving > 0 ? chip('выгода ' + yearlySaving + '%', 'green') : ''}</div>
      <strong class="price">${x.amount_minor === null ? 'Цена уточняется' : tenge(x.amount_minor)}</strong><small>${x.amount_minor === null ? '' : x.plan === 'yearly' ? `за год · ${tenge(Math.round(x.amount_minor / 12 / 100) * 100)} в месяц` : 'в месяц'}</small>
      <ul><li>${icon('check')}Асыл: ${x.message_limit} сообщений в месяц</li><li>${icon('check')}Анализ фото: ${x.photo_limit} в месяц</li></ul>
      ${sub?.plan === x.plan && live ? chip('Ваш тариф', 'green') : `<button class="btn primary block" data-action="subscribe" data-plan="${x.plan}" ${why || x.amount_minor === null ? 'disabled' : ''}>${icon('spark')}Оформить</button>`}</div>`;
  };
  const used = (n, limit) => `<div class="usage-bar"><span style="width:${limit ? Math.min(100, Math.round(n / limit * 100)) : 0}%"></span></div>`;
  return `${heading('Подписка', 'Подписка открывает Асыла, анализ фото, погоду и сколько угодно посадок. Календарь, история и отметки дел остаются бесплатными.')}
    <div class="sub-layout"><div>
      <section class="card sub-now"><h2>Сейчас</h2><p>${subscriptionLine(sub)}</p>
        ${live && sub.status !== 'past_due' ? (sub.cancel_at_period_end || sub.status === 'canceled' ? button('Возобновить продление', 'subscription-resume', 'history', 'ghost') : button('Отключить продление', 'subscription-cancel', 'close', 'ghost')) : ''}
        ${usage?.enforced && !usage.message_limit && !usage.photo_limit ? `<p class="fine">Без подписки Асыл и анализ фото недоступны.</p>` : usage?.enforced ? `<div class="usage"><p>Сообщения Асылу: <b>${usage.messages_used} из ${usage.message_limit}</b></p>${used(usage.messages_used, usage.message_limit)}<p>Анализ фото: <b>${usage.photos_used} из ${usage.photo_limit}</b></p>${used(usage.photos_used, usage.photo_limit)}<p class="fine">Лимиты обновятся ${dateLabel(String(usage.reset_at).slice(0, 10), true)}.</p></div>` : `<p class="fine">Лимиты сейчас не действуют.</p>`}
      </section>
      <section class="card"><h3>В подписку входит</h3><ul class="features">${(P.premium_features || []).map(k => `<li>${icon('check')}${e(FEATURES[k] || k)}</li>`).join('')}</ul>
        <p class="fine">Без подписки: календарь, история, отметки дел и ${P.free_field_limit ?? 1} ${plural(P.free_field_limit ?? 1, 'активная посадка', 'активные посадки', 'активных посадок')}.</p></section>
    </div><div>
      <div class="plans">${P.plans.map(plan).join('')}</div>
      ${why ? note(why + '.') : ''}${P.prices_provisional ? `<p class="fine">Цены предварительные и могут измениться до запуска оплаты.</p>` : ''}
      ${P.provider === 'test' && S.pendingOrder?.status === 'pending' ? `<section class="card dev-pay"><h3>Тестовая оплата · только для разработки</h3><p class="fine">Заказ ${e(PLAN_LABEL[S.pendingOrder.plan] || '')} на ${tenge(S.pendingOrder.amount_minor)}. Деньги не списываются; в выпуске этого блока нет.</p>
        <div class="dev-actions">${[['success', 'Оплата прошла'], ['decline', 'Отказ'], ['renewal_failed', 'Продление не прошло'], ['refund', 'Возврат']].map(([o, l]) => `<button class="btn ghost small" data-action="dev-payment" data-outcome="${o}">${l}</button>`).join('')}</div></section>` : ''}
    </div></div>`;
}
const randomKey = prefix => prefix + '-' + [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
function billingError(error) {
  return {503: 'Оплата пока не подключена.', 403: 'В демо-хозяйстве оформить подписку нельзя.', 409: error.message || 'Уже есть незавершённый заказ.'}[error.status] || error.message;
}
async function subscribe(target) {
  const plan = target.dataset.plan;
  S.payKeys ||= {}; S.payKeys[plan] ||= randomKey('sub');  // a retry after a lost answer reuses the same key
  target.disabled = true;
  try {
    const result = await api('/billing/subscriptions', {plan, idempotency_key: S.payKeys[plan]});
    delete S.payKeys[plan]; S.pendingOrder = result.order;
    await refresh(); await render(); toast(result.order.status === 'paid' ? 'Подписка оформлена.' : 'Заказ создан и ждёт оплаты.');
  } catch (error) { if (error.status) delete S.payKeys[plan]; target.disabled = false; toast(billingError(error)); }
}
async function devPayment(target) {
  target.disabled = true;
  try {
    const result = await api('/billing/test/events', {order_id: S.pendingOrder.id, event_id: randomKey('dev'), outcome: target.dataset.outcome});
    S.pendingOrder = result.order; await refresh(); await render(); toast('Тестовое событие принято.');
  } catch (error) { target.disabled = false; toast(billingError(error)); }
}
// 402 and 429 from paid features lead to the subscription page instead of a bare error.
function paywall(error) {
  const code = error.body?.code, feature = FEATURES[error.body?.feature];
  if (code === 'subscription_required') openModal('Нужна подписка', `<p class="lead">${e(feature || 'Эта функция')} — в подписке Agrolife.</p><p class="fine">Календарь, история и отметки дел остаются бесплатными.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-action="close-modal">Позже</button><button type="button" class="btn primary" data-action="open-subscription">${icon('spark')}Открыть подписку</button></div>`);
  else if (code === 'ai_limit_exceeded') openModal('Лимит на месяц исчерпан', `<p class="lead">${error.body.feature === 'photo_analysis' ? 'Анализы фото' : 'Сообщения Асылу'} в этом месяце закончились. Лимит обновится ${dateLabel(String(error.body.reset_at).slice(0, 10), true)}.</p>
    <div class="modal-actions"><button type="button" class="btn ghost" data-action="close-modal">Понятно</button><button type="button" class="btn primary" data-action="open-subscription">Подробнее</button></div>`);
  else return false;
  return true;
}

// ---------- Modals ----------
function openModal(title, body, cls = '') {
  modal.className = cls;
  modal.innerHTML = `<div class="modal-head"><h2 id="modal-title">${title}</h2><button class="icon-btn" data-action="close-modal" aria-label="Закрыть">${icon('close')}</button></div><div class="modal-body">${body}</div>`;
  if (!modal.open) modal.showModal();
}
function cropDetail(c) {
  const s = seasonOf(c.id), wins = [...(S.options[thisYear()]?.[c.id]?.windows || []), ...(S.options[thisYear() + 1]?.[c.id]?.windows || [])].filter(w => w.end >= S.today);
  openModal(e(c.name), `<div class="detail-cover">${cropPhoto(c, {alt: c.name, eager: true})}${seasonChip(c.id)}</div>
    <p class="lead">${e(c.description)}</p>
    <div class="detail-facts"><div><small>До урожая</small><strong>${c.years ? c.years.join('–') + ' ' + plural(c.years[1], 'год', 'года', 'лет') : c.days.join('–') + ' дней'}</strong></div><div><small>Отсчёт от</small><strong>${e(c.basis_label)}</strong></div><div><small>Схема</small><strong>${c.spacing[0]} × ${c.spacing[1]} см</strong></div></div>
    <h3>Сезон в ваших условиях</h3>${seasonStrip(s.months, thisMonth())}${legend()}
    <p>${wins.length ? 'Окна посадки: ' + wins.slice(0, 3).map(w => `${dateLabel(w.start, true)} — ${dateLabel(w.end, true)}`).join('; ') : 'В выбранных условиях окна посадки нет.'}</p>
    ${!s.canPlant && s.issues.length ? note(s.issues.map(i => e(i.message)).join('<br>'), 'warn') : ''}
    <h3>${icon('drop')} Вода</h3><p>${e(c.water)}</p><h3>${icon('sprout')} Питание</h3><p>${e(c.nutrition)} Решение о внесении — по анализу почвы.</p>
    <p class="fine">Карточка проверена ${dateLabel(c.reviewed, true)}. <a href="${safeUrl(c.source)}" target="_blank" rel="noopener noreferrer">Первоисточник ${icon('external')}</a></p>
    ${s.canPlant || s.next ? button(s.canPlant ? 'Посадить' : 'Запланировать посадку', 'plant', s.canPlant ? 'plus' : 'calendar', 'primary block', `data-crop="${c.id}"`) : ''}`, 'wide');
}
// Planting: the server previews the full plan; HTTP 422 explains why a date does not fit the season (contract §5).
let previewTimer, previewSeq = 0;
function plantModal(id) {
  const c = S.crops[id] || S.catalog[0], s = seasonOf(c.id), date = s.canPlant ? S.today : s.next?.start || S.today;
  openModal('Новая посадка', `<form id="plant-form" class="form">${formError()}
    <div class="plant-crop">${cropIcon(c, 'big')}<label class="input"><span>Культура</span><select name="crop_id" id="plant-crop">${S.catalog.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${e(x.name)}${seasonOf(x.id).canPlant ? ' · можно сейчас' : ''}</option>`).join('')}</select></label></div>
    <div class="grid-2">${field('planting_date', capital(c.basis_label), date, 'type="date" required min="2000-01-01" max="2090-12-31" id="plant-date"')}${field('area', 'Площадь, м²', '', 'type="number" required min="0.1" max="100000000" step="any" placeholder="Например, 20" id="plant-area"')}</div>
    ${field('name', 'Название', c.name + ' · участок', 'required maxlength="80" id="plant-name"')}
    <details class="fold"><summary>Сорт и заметки</summary><label class="input"><textarea name="notes" maxlength="3000" rows="2" placeholder="Например, сорт и особенности участка"></textarea></label></details>
    <div id="plant-preview" class="preview" aria-live="polite"></div>
    <div class="season-pass">${icon('lock')}<div><strong>Дата, культура и площадь не меняются</strong><p>План и календарь строятся от них. Ошиблись — перенесите посадку в архив и создайте новую.</p>${S.user.entitlements?.enforced && S.user.entitlements.field_limit !== null ? `<small>Без подписки — ${S.user.entitlements.field_limit} ${plural(S.user.entitlements.field_limit, 'активная посадка', 'активные посадки', 'активных посадок')}.</small>` : ''}</div></div>
    <button type="submit" class="btn primary large block" id="plant-submit" disabled>${icon('sprout')}Начать сезон</button></form>`);
  schedulePreview();
}
function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(runPreview, 250); }
async function runPreview() {
  const form = $('#plant-form'); if (!form) return;
  const box = $('#plant-preview'), submit = $('#plant-submit'), data = Object.fromEntries(new FormData(form)), seq = ++previewSeq;
  box.innerHTML = `<div class="preview-wait">${icon('clock')}Проверяем сезон…</div>`; submit.disabled = true;
  try {
    const {plan} = await api('/fields/preview', {crop_id: data.crop_id, planting_date: data.planting_date, area: Number(data.area) > 0 ? Number(data.area) : 10, name: data.name || 'Предпросмотр'});
    if (seq !== previewSeq) return;
    const counts = {}; (plan.events || []).forEach(ev => { const k = ev.kind === 'stage' ? 'observation' : ev.kind; counts[k] = (counts[k] || 0) + 1; });
    box.className = 'preview ok';
    box.innerHTML = `<div class="preview-title">${icon('check')}Сезон подходит</div><div class="preview-grid">
      <div><small>${plan.first_bearing ? 'Первое плодоношение' : 'Первый сбор'}</small><strong>${plan.first_bearing ? `~${plan.first_bearing.earliest_year}–${plan.first_bearing.latest_year}` : `${when(plan.harvest_start)} — ${when(plan.harvest_end)}`}</strong></div>
      <div><small>План ухода до</small><strong>${dateLabel(plan.plan_end, true)}</strong></div>
      <div><small>В календаре</small><span class="preview-kinds">${Object.entries(counts).filter(([k]) => k !== 'planting').map(([k, n]) => `<span title="${e(kindCount(k, n))}">${workIcon(k, 'xs')}${n}</span>`).join('') || '—'}</span></div></div>
      ${plan.warnings?.length ? `<details class="fold small"><summary>Оговорки (${plan.warnings.length})</summary>${plan.warnings.map(w => `<p>${e(w)}</p>`).join('')}</details>` : ''}`;
    submit.disabled = !(Number(data.area) > 0);
  } catch (error) {
    if (seq !== previewSeq) return;
    const b = error.body || {};
    box.className = 'preview bad';
    const issues = b.seasonality?.issues || [];
    box.innerHTML = `<div class="preview-title">${icon('alert')}${issues.length ? 'Эта дата не подходит для сезона' : e(b.error || error.message)}</div>${issues.map(i => `<p>${e(i.message)}</p>`).join('')}
      ${b.suggested_window ? `<div class="suggest"><span>Подходящее окно: <b>${dateLabel(b.suggested_window.start, true)} — ${dateLabel(b.suggested_window.end, true)}</b></span><button type="button" class="btn ghost small" data-action="use-window" data-date="${b.suggested_window.start}">Выбрать ${dateLabel(b.suggested_window.start)}</button></div>` : ''}`;
  }
}
function editField(f) {
  openModal('Название и заметки', `<form id="edit-field-form" data-id="${f.id}" class="form">${formError()}${field('name', 'Название', f.name, 'required maxlength="80"')}
    <div class="locked">${icon('lock')}${e(cropOf(f).name)} · ${dateLabel(f.planting_date, true)} · ${num(f.area)} м²</div>
    <label class="input"><span>Сорт и заметки</span><textarea name="notes" rows="4" maxlength="3000">${e(f.notes)}</textarea></label>
    <button type="submit" class="btn primary">${icon('check')}Сохранить</button>
    <div class="danger"><p><strong>Ошиблись в дате или площади?</strong> Перенесите посадку в архив и создайте новую. История сохранится.</p><button type="button" class="btn ghost" data-action="archive-field" data-id="${f.id}">${icon('archive')}В архив</button></div></form>`);
}
// Instructions 3.4: steps, reason, when the task can be skipped and an amount only when the server gives one.
function howTo(m) {
  const steps = m.instructions || [], skip = m.skip_if || [];
  return `${steps.length ? `<div class="howto"><h4>Что сделать</h4><ol>${steps.map(x => `<li>${e(x)}</li>`).join('')}</ol></div>` : ''}
    ${m.amount ? `<p class="amount">${icon('drop')}<span>${amountLabel(m.amount)}</span></p>` : ''}
    ${m.why ? `<p class="why"><b>Зачем.</b> ${e(m.why)}</p>` : ''}
    ${skip.length ? `<div class="skip"><b>Можно пропустить, если</b><ul>${skip.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>` : ''}`;
}
function amountLabel(a) {
  const unit = {l: 'л', kg: 'кг', g: 'г'}[a.unit] || e(a.unit || ''), scope = {field: ' на весь участок', plant: ' на растение', m2: ' на м²'}[a.scope] || '';
  return `${num(a.value)} ${unit}${scope}${a.conditional ? ' — ориентир: сначала проверьте влагу' : ''}`;
}
function sourcesLine(m) {
  const urls = [...new Set([...(m.sources || []), ...(m.source_urls || [])])].filter(u => safeUrl(u) !== '#').slice(0, 3);
  return urls.length ? `<p class="fine sources">Источники: ${urls.map(u => `<a href="${safeUrl(u)}" target="_blank" rel="noopener noreferrer">${e(new URL(u).hostname.replace(/^www\./, ''))}</a>`).join(', ')}</p>` : '';
}
function eventDetail(t) {
  const f = S.fields.find(x => x.id === t.field_id), m = t.metadata || {}, fixed = ['planting', 'stage', 'harvest'].includes(t.kind) || m.schedule_basis === 'water_balance_forecast' || ['observed_phase_rule', 'published_planting_offset'].includes(m.schedule_basis);
  openModal(kindLabel(t), `<div class="event-head">${workIcon(t, 'lg')}<div><h3>${e(taskTitle(t))}</h3><p>${e(t.field_name || f?.name || '')} · ${dateLabel(t.date, true)}</p></div></div>
    <p>${e(t.note)}</p>${m.window_start && m.window_end ? `<p class="fine">Окно проверки: ${dateLabel(m.window_start, true)} — ${dateLabel(m.window_end, true)}</p>` : ''}${m.trigger_condition ? note('Нужно, если есть основание: ' + e(m.trigger_condition[0].toLowerCase() + m.trigger_condition.slice(1))) : ''}
    ${howTo(m)}
    ${t.kind === 'harvest' ? note('Это проверка спелости. Выполнение проверки не означает, что весь урожай уже собран.') : ''}${t.optional ? note('Необязательное дело: можно пропустить.') : ''}
    ${m.target_phase && f?.plan?.status === 'ready' ? button('Записать наблюдаемую фазу', 'observe-phase', 'eye', 'ghost block', `data-id="${f.id}" data-phase="${e(m.target_phase)}"`) : ''}
    <form id="event-form" data-id="${t.id}" class="form">${formError()}${fixed ? `<div class="locked">${icon('lock')}${t.kind === 'water' ? 'Дата полива из расчёта: для переноса пересчитайте полив' : 'Дата связана с посадкой или наблюдением'} · ${dateLabel(t.date, true)}</div><input type="hidden" name="date" value="${t.date}">` : field('date', 'Перенести на дату', t.date, `type="date" required min="${f?.planting_date || ''}" max="${f?.plan?.plan_end || f?.plan?.review_end || ''}"`)}
    <div class="status-pick">${[['planned', 'В плане'], ['done', 'Выполнено'], ['skipped', 'Не требуется']].map(([v, l]) => `<label><input type="radio" name="status" value="${v}" ${t.status === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <button type="submit" class="btn primary block">${icon('check')}Сохранить</button></form>
    <p class="fine">Исходная дата: ${dateLabel(t.original_date, true)}. Изменения записываются в историю.</p>${sourcesLine(m)}`);
}
async function observationModal(f, requestedPhase = '') {
  const result = await api(`/fields/${f.id}/observations`);
  const phases = result.phases || [], recorded = result.observations || [];
  const labels = Object.fromEntries(phases.map(p => [p.code, p.label]));
  openModal('Наблюдения · ' + e(cropOf(f).name), `<p>Отметьте фазу, которую действительно видите. Календарь уточнит даты связанных работ. Дата посадки и площадь не меняются.</p>
    ${result.writable && phases.length ? `<form id="observation-form" data-id="${f.id}" class="form">${formError()}
    <label class="input"><span>Фаза растения</span><select name="phase">${phases.map(p => `<option value="${e(p.code)}" ${p.code === requestedPhase ? 'selected' : ''}>${e(p.label)}</option>`).join('')}</select></label>
    ${field('observed_on', 'Когда вы это заметили', S.today, `type="date" required min="${f.planting_date}" max="${S.today}"`)}
    <label class="input"><span>Заметка — необязательно</span><textarea name="note" maxlength="2000" rows="2"></textarea></label>
    <label class="check"><input type="checkbox" required><span>Это фактическое наблюдение. Проверил(а) дату и фазу.</span></label>
    <p class="fine">Первая отметка фазы за год сохраняется в истории. Исправление записи пока не предусмотрено.</p>
    <button class="btn primary block" type="submit">${icon('check')}Сохранить и уточнить календарь</button></form>` : note('Для этой посадки сейчас нет доступных фаз или требуется проверка сезона.')}
    ${recorded.length ? `<h3>Записанные наблюдения</h3><ul class="plain">${recorded.slice(-10).reverse().map(r => `<li>${dateLabel(r.observed_on, true)} · ${e(labels[r.phase] || r.phase)}${r.note ? ' — ' + e(r.note) : ''}</li>`).join('')}</ul>` : ''}`, 'wide');
}
// Irrigation needs real soil measurements; nothing is pre-filled with invented soil values (API 3.0).
function irrigationModal(f) {
  openModal('Полив по замерам', `<form id="irrigation-form" data-id="${f.id}" class="form">${formError()}
    <p>Расчёт водного баланса на 7 дней: замеры почвы + прогноз погоды по городу. Доли вводите от 0 до 1 (например 0,30, а не 30).</p>
    <div class="grid-2">${field('field_capacity', 'Наименьшая влагоёмкость (НВ), м³/м³', '', 'type="number" step="0.001" min="0.01" max="0.7" required')}${field('wilting_point', 'Влажность завядания, м³/м³', '', 'type="number" step="0.001" min="0" max="0.6" required')}
    ${field('moisture', 'Влажность сейчас, м³/м³', '', 'type="number" step="0.001" min="0" max="0.8" required')}${field('root_depth_m', 'Глубина корней сейчас, м', '', 'type="number" step="0.01" min="0.05" max="3" required', 'Текущая, а не взрослого растения')}
    ${field('efficiency', 'КПД полива (0–1)', '', 'type="number" step="0.01" min="0.1" max="1" required')}${field('rain_infiltration', 'Доля впитавшегося дождя (0–1)', '', 'type="number" step="0.01" min="0" max="1" required')}</div>
    <label class="input"><span>Стадия, которую вы видите</span><select name="stage" id="irr-stage"><option value="initial">Начальная</option><option value="development">Развитие</option><option value="mid">Середина сезона</option><option value="late">Поздняя</option></select></label>
    <div class="grid-3 irr-coef" hidden>${field('kc', 'Kc', '', 'type="number" step="0.01" min="0.1" max="2"')}${field('depletion_fraction', 'Доля p', '', 'type="number" step="0.01" min="0.1" max="0.8"')}${field('coefficient_source', 'Источник коэффициентов', '', 'maxlength="300"')}</div>
    <label class="check"><input type="checkbox" name="no_shallow_groundwater" required><span>Грунтовые воды не близко к корням</span></label><label class="check"><input type="checkbox" name="no_salinity" required><span>Почва не засолена</span></label>
    <div id="irrigation-result"></div><div class="row-btns"><button type="submit" class="btn ghost" data-mode="preview">${icon('eye')}Рассчитать</button><button type="submit" class="btn primary" data-mode="plan" disabled id="irrigation-save">${icon('check')}Сохранить поливы в календарь</button></div></form>`, 'wide');
  syncIrrigationForm($('#irrigation-form'));
}
function syncIrrigationForm(form) {
  const f = S.fields.find(x => x.id === form.dataset.id), c = cropOf(f);
  const needed = c.cycle === 'perennial' || !c.water_profile?.kc || form.elements.stage.value === 'development';
  form.querySelector('.irr-coef').hidden = !needed;
  form.querySelectorAll('.irr-coef input').forEach(input => { input.required = needed; input.disabled = !needed; });
  form.querySelector('#irrigation-save').disabled = true;
  form.querySelector('#irrigation-result').innerHTML = '';
}
function addListing() {
  openModal('Продать', `<form id="listing-form" class="form">${formError()}<label class="input"><span>Категория</span><select name="category"><option value="produce" ${S.marketCategory === 'produce' ? 'selected' : ''}>Урожай</option><option value="fertilizer" ${S.marketCategory === 'fertilizer' ? 'selected' : ''}>Удобрения</option></select></label>
    ${field('title', 'Название', '', 'required maxlength="100" placeholder="Например, томаты свежего сбора"')}<label class="input"><span>Описание</span><textarea name="description" maxlength="2000" rows="3"></textarea></label>
    <div class="grid-2">${field('price', 'Цена за единицу, ₸', 0, 'type="number" min="0" step="any" required', '0 — по договорённости')}${field('unit', 'Единица', 'кг', 'required maxlength="30"')}${field('quantity', 'Количество', '', 'type="number" min="0.001" step="any" required')}${field('location', 'Город', S.user.profile.location || '', 'required maxlength="100"')}</div>
    ${field('contact', 'Контакт', '', 'required maxlength="160" placeholder="Телефон или мессенджер"', 'Будет виден другим пользователям')}<label class="check"><input type="checkbox" required><span>Разрешаю показать эти сведения</span></label><button type="submit" class="btn primary block">${icon('market')}Опубликовать</button></form>`);
}
function listingDetail(l) {
  openModal(e(l.title), `<p class="pre">${e(l.description || 'Описание не добавлено.')}</p><strong class="price">${l.price ? num(l.price) + ' ₸ / ' + e(l.unit) : 'По договорённости'}</strong><p>${num(l.quantity)} ${e(l.unit)} · ${e(l.location)}</p>
    <div class="card contact"><small class="kicker dark">Продавец</small><h3>${e(l.owner_name)}</h3><p>${e(l.contact)}</p></div>${l.mine ? button(l.status === 'active' ? 'Закрыть объявление' : 'Открыть снова', 'toggle-listing', 'check', 'ghost block', `data-id="${l.id}"`) : ''}<p class="fine">Оплата на сайте не подключена — договаривайтесь напрямую.</p>`);
}
async function planHistory(id) {
  const data = await api(`/fields/${id}/plan-history`);
  openModal('Версии плана', `${note('Исходный план сохранён без изменений. Пересчёт создаёт новую версию; старые подсказки отменены, выполненные дела остались.')}
    <ul class="milestones"><li><span>${icon('history')}</span><div><strong>Исходный план · версия ${e(data.original_plan?.version || '')}</strong><small>${data.original_plan?.harvest_start ? 'Сбор ' + dateLabel(data.original_plan.harvest_start) + ' — ' + dateLabel(data.original_plan.harvest_end) : 'без сезонного прогноза'} · отменён</small></div></li>
    ${(data.revisions || []).map(r => `<li><span>${icon('check')}</span><div><strong>Пересчёт ${r.created_at ? new Date(r.created_at).toLocaleDateString('ru-RU') : ''}</strong><small>${e(r.reason || r.plan?.status || '')}</small></div></li>`).join('')}</ul>`);
}
function showImagePreview() { const box = $('#image-preview'); if (box) box.innerHTML = S.image ? `<div class="image-chip"><img src="${S.image}" alt="Фото для отправки"><span>${e(S.imageName)}</span><button type="button" class="icon-btn" data-action="remove-image" aria-label="Убрать фото">${icon('close')}</button></div>` : ''; }
function getProfile(form) {
  const values = new FormData(form), data = Object.fromEntries(values);
  data.active_months = values.getAll('active_month').map(Number); delete data.active_month;
  if (!data.active_months.length) delete data.active_months;
  data.greenhouse_heated = !!form.querySelector('[name="greenhouse_heated"]')?.checked; data.greenhouse_lighting = !!form.querySelector('[name="greenhouse_lighting"]')?.checked;
  data.location_mode = 'auto';
  if (data.location_id) data.location_id = Number(data.location_id); else delete data.location_id;
  return data;
}
function showFormError(form, error) {
  const box = form.querySelector('.form-error');
  if (!box) return toast(error.message);
  box.textContent = error.message; box.hidden = false;
  if (form.id === 'chat-form') $('#chat-message')?.focus(); else box.focus();  // in the chat the keyboard stays open; role=alert still announces the error
}

// ---------- Render ----------
async function render() {
  if (!S.user) { guestView(); renderChat(); return; }
  if (LINK_PAGES.includes(location.hash.slice(1))) { linkView(location.hash.slice(1)); return; }
  if (route().page === 'assistant') { history.replaceState(null, '', '#overview'); setTimeout(() => openChat()); }  // old links open the chat
  const id = ++S.renderId, {page, id: param} = route();
  if (!$('.chat-fab') && !$('.chat-panel:not([hidden])')) renderChat();
  if (!$('.shell') || S.shellFor !== page) { shell(); S.shellFor = page; }
  const content = $('#content');
  content.classList.add('loading');
  try {
    let html;
    if (['overview', 'plant'].includes(page) || page === 'field') await loadSeason();
    if (page === 'field') { const f = S.fields.find(x => x.id === param); if (!f) throw new Error('Посадка не найдена'); const result = await api('/events?field=' + param); if (id !== S.renderId) return; S.events = result.events; S.calendar = result.calendar; html = fieldView(f, result.events); }
    else if (page === 'calendar') {
      const query = new URLSearchParams();
      if (S.calendarMode === 'month') query.set('month', S.month);
      if (S.calendarField) query.set('field', S.calendarField);
      const result = await api('/calendar?' + query.toString());
      if (id !== S.renderId) return;
      S.events = result.events; S.calendar = result.calendar;
      if (!workTypes(S.events).includes(S.calendarWork)) S.calendarWork = '';
      html = calendarView();
    }
    else if (page === 'market') { S.listings = (await api('/listings')).listings; html = marketView(); }
    else if (page === 'subscription') { const [plans, current] = await Promise.all([api('/billing/plans'), api('/billing/subscription')]); if (id !== S.renderId) return; S.billing = {plans, ...current}; html = subscriptionView(); }
    else html = ({overview, plant: plantView, fields: fieldsView, account: accountView}[page] || overview)();
    if (id !== S.renderId) return;
    content.innerHTML = html; content.classList.remove('loading'); if (page === 'account' && !S.user.profile.demo) loadSessions(); content.classList.add('enter'); requestAnimationFrame(() => content.classList.remove('enter'));
    document.title = (TITLES[page] || 'Мой сезон') + ' · Agrolife';
    if (S.lastRoute !== location.hash) { window.scrollTo({top: 0, behavior: 'instant'}); S.lastRoute = location.hash; }
  } catch (error) {
    if (id !== S.renderId) return;
    content.classList.remove('loading');
    content.innerHTML = empty('Не удалось загрузить раздел', e(error.message), button('Повторить', 'retry', 'history', 'ghost'));
  }
}
const rerender = () => { $('#content').innerHTML = ({plant: plantView, calendar: calendarView, market: marketView}[route().page] || overview)(); };

// ---------- Events ----------
document.addEventListener('submit', async event => {
  const form = event.target;
  if (!['auth-form', 'forgot-form', 'delete-request-form', 'reset-form', 'password-form', 'profile-form', 'plant-form', 'edit-field-form', 'event-form', 'listing-form', 'chat-form', 'irrigation-form', 'observation-form'].includes(form.id)) return;
  event.preventDefault();
  const submit = event.submitter || form.querySelector('[type="submit"]'), data = Object.fromEntries(new FormData(form)), errorBox = form.querySelector('.form-error');
  if (submit?.disabled) return;
  if (submit) submit.disabled = true;
  if (errorBox) errorBox.hidden = true;
  try {
    if (form.id === 'auth-form') {
      const register = S.authMode === 'register';
      await api(register ? '/register' : '/login', register ? {...data, location_mode: 'auto'} : data);
      await refresh(); location.hash = 'overview'; await render();
    } else if (form.id === 'forgot-form' || form.id === 'delete-request-form') {
      const forgot = form.id === 'forgot-form';
      try { await api(forgot ? '/auth/password-reset/request' : '/auth/account-deletion/request', {email: data.email}); }
      catch (error) { throw new Error(mailError(error, forgot ? 'восстановление пароля' : 'удаление по ссылке')); }
      (forgot ? forgotView : deleteRequestView)(data.email);
    } else if (form.id === 'reset-form') {
      if (data.new_password !== data.repeat_password) throw new Error('Пароли не совпадают.');
      try { await api('/auth/password-reset/confirm', {token: linkToken('reset-password'), new_password: data.new_password}); }
      catch (error) { if (error.status === 400) S.link = null; throw new Error(mailError(error, 'восстановление пароля') + (error.status === 400 ? ' Запросите новую ссылку на экране входа.' : '')); }
      S.link = null; if (S.user) forgetSession(); resetView(true);
    } else if (form.id === 'password-form') {
      if (data.new_password !== data.repeat_password) throw new Error('Новые пароли не совпадают.');
      try { await api('/account/password', {current_password: data.current_password, new_password: data.new_password}); }
      catch (error) { throw new Error(error.status === 401 ? 'Неверный текущий пароль или вход истёк.' : error.status === 429 ? 'Слишком много попыток. Подождите 15 минут.' : error.message); }
      form.reset(); toast('Пароль изменён. На других устройствах нужно войти заново.'); loadSessions();
    } else if (form.id === 'profile-form') {
      await api('/profile', getProfile(form), 'PATCH'); S.options = {}; await refresh(); await render(); toast('Сохранено. Сезон для новых посадок пересчитан.');
    } else if (form.id === 'plant-form') {
      const result = await api('/fields', {crop_id: data.crop_id, planting_date: data.planting_date, area: Number(data.area), name: data.name, notes: data.notes || ''});
      modal.close(); await refresh(); location.hash = 'field/' + result.field_id; toast('Посадка сохранена. План и календарь готовы.');
    } else if (form.id === 'edit-field-form') {
      await api('/fields/' + form.dataset.id, data, 'PATCH'); modal.close(); await refresh(); await render(); toast('Сохранено.');
    } else if (form.id === 'event-form') {
      await api('/events/' + form.dataset.id, data, 'PATCH'); modal.close(); await refresh(); await render(); toast('Календарь обновлён.');
    } else if (form.id === 'observation-form') {
      const result = await api(`/fields/${form.dataset.id}/observations`, data);
      modal.close(); await refresh(); await render();
      if (result.warnings?.length) openModal('Наблюдение сохранено', `${note('Часть работ не назначена: правило выходит за допустимый сезон.', 'warn')}<ul>${result.warnings.map(w => `<li>${e(w.message)}</li>`).join('')}</ul>`);
      else toast(result.replayed ? 'Это наблюдение уже сохранено.' : `Наблюдение сохранено. Связанных задач: ${result.events.length}.`);
    } else if (form.id === 'listing-form') {
      await api('/listings', data); modal.close(); await render(); toast('Объявление опубликовано.');
    } else if (form.id === 'chat-form') {
      const text = (data.message || '').trim(), box = $('#chat-messages');
      if (!text && !S.image) throw new Error('Напишите сообщение или добавьте фото.');
      // After a lost answer the server may already have it: re-read the history before sending again.
      if (S.chatUnsure) {
        S.chatUnsure = false;
        try { S.messages = (await api('/messages')).messages; S.chatLoaded = true; updateMessages(); } catch {}
        const lastUser = S.messages.findLast(m => m.role === 'user');
        if (lastUser?.content === text && S.messages.at(-1)?.role === 'assistant') { clearComposer(); $('#chat-message')?.focus(); toast('Ответ на этот вопрос уже пришёл — он в переписке.'); return; }
      }
      const pending = document.createElement('div'); pending.className = 'msg assistant pending'; pending.innerHTML = '<p>Асыл думает…</p>';
      box.append(pending); box.scrollTop = box.scrollHeight;
      try {
        await api('/chat', {message: text, image: S.image, field_id: S.chatField || null}, 'POST', 35000);
        S.messages = (await api('/messages')).messages; S.chatLoaded = true;
        clearComposer(); updateMessages();
      } catch (error) {
        if (error.status) throw error;  // server answers (402, 429, 422…) keep their own text and code
        S.chatUnsure = true;            // the answer may still have been saved; never resend on our own
        throw new Error(error.code === 'timeout' ? 'Асыл не ответил за 35 секунд. Черновик сохранён. Ответ мог сохраниться — при следующей отправке мы сначала проверим переписку.'
          : navigator.onLine ? 'Связь прервалась. Черновик и фото сохранены — отправьте ещё раз.' : 'Нет подключения. Черновик и фото сохранены.');
      } finally { pending.remove(); $('#chat-message')?.focus(); }
    } else if (form.id === 'irrigation-form') {
      const mode = submit?.dataset.mode || 'preview', inputs = {};
      ['field_capacity', 'wilting_point', 'moisture', 'root_depth_m', 'efficiency', 'rain_infiltration', 'kc', 'depletion_fraction'].forEach(k => { if (data[k] !== undefined && data[k] !== '') inputs[k] = Number(data[k]); });
      Object.assign(inputs, {stage: data.stage, measured_on: S.today, no_shallow_groundwater: !!data.no_shallow_groundwater, no_salinity: !!data.no_salinity});
      if (data.coefficient_source) inputs.coefficient_source = data.coefficient_source;
      const r = await api(`/fields/${form.dataset.id}/irrigation-${mode === 'plan' ? 'plan' : 'preview'}`, {inputs});
      if (mode === 'plan') { modal.close(); await refresh(); await render(); toast('Поливы добавлены в календарь. Перед каждым проверьте влагу.'); return; }
      $('#irrigation-result').innerHTML = `<div class="preview ok"><div class="preview-title">${icon('drop')}Сценарий до ${dateLabel(r.valid_until, true)}</div>${r.events.length ? `<ul class="plain">${r.events.map(ev => `<li><b>${dateLabel(ev.date, true)}</b> — ${num(ev.metadata?.budget?.gross_liters)} л (${num(ev.metadata?.budget?.net_irrigation_mm)} мм)</li>`).join('')}</ul>` : '<p>За 7 дней полив по расчёту не требуется. Это сценарий, а не гарантия: проверяйте почву.</p>'}${r.warnings.map(w => `<p class="fine">${e(w)}</p>`).join('')}</div>`;
      $('#irrigation-save').disabled = false;
    }
  } catch (error) { if (!paywall(error)) showFormError(form, error); }
  finally { if (submit && form.id !== 'plant-form') submit.disabled = false; else if (submit && form.id === 'plant-form') schedulePreview(); }
});

document.addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!event.target.closest('.more')) document.querySelector('.more[open]')?.removeAttribute('open');
  if (!target) return;
  const action = target.dataset.action, id = target.dataset.id;
  try {
    if (action === 'photo-credits') openModal('Авторы фото', `<p>Фотографии культур — с Wikimedia Commons под свободными лицензиями. Полный список авторов, лицензий и ссылок — в файле <code>assets/crops/CREDITS.md</code>.</p>`);
    else if (action === 'demo') { target.disabled = true; await api('/demo', {}); await refresh(); location.hash = 'overview'; await render(); }
    else if (action === 'logout' || action === 'create-real') { await api('/logout', {}); signedOut(action === 'create-real' ? '#register' : '#login'); }
    else if (action === 'delete-account') deleteAccountModal();
    else if (action === 'verify-email-request') await requestVerification(target);
    else if (action === 'verify-email-confirm') await confirmVerification(target);
    else if (action === 'link-delete-confirm') await confirmLinkDeletion(target);
    else if (action === 'revoke-all') revokeAllModal();
    else if (action === 'subscribe') await subscribe(target);
    else if (action === 'open-subscription') { modal.close(); if (S.chatOpen) closeChat(); if (location.hash === '#subscription') await render(); else location.hash = 'subscription'; }
    else if (action === 'subscription-cancel' || action === 'subscription-resume') { target.disabled = true; await api('/billing/subscription/' + (action === 'subscription-cancel' ? 'cancel' : 'resume'), {}); await refresh(); await render(); toast(action === 'subscription-cancel' ? 'Продление отключено. Доступ сохранится до конца оплаченного периода.' : 'Продление снова включено.'); }
    else if (action === 'dev-payment') await devPayment(target);
    else if (action === 'confirm-revoke-all') await revokeAll(target);
    else if (action === 'confirm-delete-account') await deleteAccount(target);
    else if (action === 'retry') await render();
    else if (action === 'reload-app') location.reload();
    else if (action === 'install-app') await installApp();
    else if (action === 'close-modal') modal.close();
    else if (action === 'go-plant') { S.plantFilter = plantableNow().length ? 'now' : 'all'; location.hash = 'plant'; }
    else if (action === 'plant') plantModal(target.dataset.crop);
    else if (action === 'use-window') { $('#plant-date').value = target.dataset.date; schedulePreview(); }
    else if (action === 'crop-detail') cropDetail(S.crops[id]);
    else if (action === 'plant-filter') { S.plantFilter = target.dataset.value; rerender(); }
    else if (action === 'plant-group') { S.group = target.dataset.value; rerender(); }
    else if (action === 'edit-field') editField(S.fields.find(f => f.id === id));
    else if (action === 'archive-field') { await api('/fields/' + id, {}, 'DELETE'); modal.close(); await refresh(); location.hash = 'fields'; toast('Посадка в архиве. Вернуть можно в аккаунте.'); }
    else if (action === 'restore-field') { await api('/fields/' + id, {archived: false}, 'PATCH'); await refresh(); await render(); toast('Посадка восстановлена.'); }
    else if (action === 'irrigation') irrigationModal(S.fields.find(f => f.id === id));
    else if (action === 'observe-phase') await observationModal(S.fields.find(f => f.id === id), target.dataset.phase);
    else if (action === 'plan-history') await planHistory(id);
    else if (action === 'calendar-day') { S.selectedDay = target.dataset.date; rerender(); if (matchMedia('(max-width:820px)').matches) $('.agenda')?.scrollIntoView({behavior: 'smooth', block: 'start'}); }
    else if (action === 'prev-month' || action === 'next-month') { const [y, m] = S.month.split('-').map(Number), d = new Date(y, m - 1 + (action === 'next-month' ? 1 : -1), 1); S.month = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); S.selectedDay = S.month + '-01'; await render(); }
    else if (action === 'calendar-today') { S.calendarMode = 'month'; S.month = S.today.slice(0, 7); S.selectedDay = S.today; S.agendaLimit = 80; await render(); }
    else if (action === 'calendar-mode') { S.calendarMode = target.dataset.mode; S.calendarWork = ''; S.agendaLimit = 80; await render(); }
    else if (action === 'calendar-jump') { S.calendarMode = 'month'; S.month = target.dataset.date.slice(0, 7); S.selectedDay = target.dataset.date; S.calendarWork = ''; S.agendaLimit = 80; await render(); }
    else if (action === 'calendar-more') { S.agendaLimit += 80; rerender(); }
    else if (action === 'event-detail') { const t = [...S.events, ...S.tasks].find(x => x.id === id); if (t) eventDetail(t); }
    else if (action === 'field-calendar') { S.calendarField = id; S.calendarMode = 'cycle'; S.calendarWork = ''; S.agendaLimit = 80; location.hash = 'calendar'; }
    else if (action === 'field-chat') await openChat(id);
    else if (action === 'chat-open' || (action === 'chat-toggle' && !S.chatOpen)) await openChat();
    else if (action === 'chat-close' || action === 'chat-toggle') closeChat();
    else if (action === 'work-legend') workLegend();
    else if (action === 'chat-wide') {
      S.chatWide = !S.chatWide;
      try { localStorage.setItem('agrolife-chat-wide', S.chatWide ? '1' : ''); } catch {}
      const label = S.chatWide ? 'Уменьшить окно' : 'Развернуть чат';
      $('.chat-panel')?.classList.toggle('wide', S.chatWide); target.innerHTML = icon(S.chatWide ? 'shrink' : 'expand'); target.setAttribute('aria-label', label); target.title = label;
    }
    else if (action === 'chat-prompt') { $('#chat-message').value = target.dataset.text; $('#chat-message').focus(); }
    else if (action === 'remove-image') { S.image = null; S.imageName = ''; showImagePreview(); }
    else if (action === 'market-category') { S.marketCategory = target.dataset.value; rerender(); }
    else if (action === 'market-kind') { S.marketKind = target.dataset.value; rerender(); }
    else if (action === 'add-listing') addListing();
    else if (action === 'listing-detail') listingDetail(S.listings.find(l => l.id === id));
    else if (action === 'toggle-listing') { const l = S.listings.find(x => x.id === id); await api('/listings/' + id, {status: l.status === 'active' ? 'closed' : 'active'}, 'PATCH'); modal.close(); await render(); toast('Статус обновлён.'); }
    else if (action === 'city-search') await citySearch(target.dataset.remote === '1');
    else if (action === 'city-pick') { const form = target.closest('form'); form.elements.location.value = target.dataset.name; form.elements.location_id.value = target.dataset.id; $('#city-status').textContent = `Выбран: ${target.dataset.label}`; $('#city-results').innerHTML = ''; }
  } catch (error) { if (!paywall(error)) toast(error.message); target.disabled = false; }
});
// City lookup (API 3.0): show the oblast before confirming; never auto-pick an ambiguous remote result.
async function citySearch(remote) {
  const q = $('#city-input').value.trim(); if (!q) return;
  $('#city-results').innerHTML = `<p class="fine">${icon('search')}Ищем…</p>`;
  const data = await api(`/locations?q=${encodeURIComponent(q)}${remote ? '&remote=1' : ''}`);
  const cities = data.cities || [];
  $('#city-results').innerHTML = `<div class="city-list">${cities.slice(0, 8).map(c => `<button type="button" data-action="city-pick" data-id="${c.id}" data-name="${e(c.name)}" data-label="${e(c.name)}, ${e(c.admin1 || '')}">${icon('pin')}<span><b>${e(c.name)}</b><small>${e(c.admin1 || '')} · ${e(S.regions[c.region]?.name || c.region)}</small></span></button>`).join('') || '<p class="fine">В справочнике не найдено.</p>'}</div>
    ${data.warning ? `<p class="fine">${e(data.warning)}</p>` : ''}${remote ? '' : '<button type="button" class="link" data-action="city-search" data-remote="1">Искать среди всех населённых пунктов Казахстана</button>'}`;
}
document.addEventListener('input', event => {
  const t = event.target;
  if (t.form?.id === 'irrigation-form') syncIrrigationForm(t.form);
  if (t.id === 'plant-search') { S.search = t.value; $('#plant-results').outerHTML; rerender(); const input = $('#plant-search'); input.focus(); input.setSelectionRange(t.value.length, t.value.length); }
  if (t.id === 'market-search') { S.marketSearch = t.value; rerender(); const input = $('#market-search'); input.focus(); input.setSelectionRange(t.value.length, t.value.length); }
  if (['plant-date', 'plant-area'].includes(t.id)) schedulePreview();
  if (t.id === 'chat-message') { S.chatDraft = t.value; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 140) + 'px'; }
});
document.addEventListener('change', event => {
  const t = event.target;
  if (t.id === 'plant-crop') { const c = S.crops[t.value], s = seasonOf(c.id); const form = t.form; form.querySelector('.plant-crop .crop-icon').outerHTML = cropIcon(c, 'big'); form.elements.name.value = c.name + ' · участок'; form.elements.planting_date.value = s.canPlant ? S.today : s.next?.start || form.elements.planting_date.value; form.querySelector('#plant-date').previousElementSibling.textContent = capital(c.basis_label); schedulePreview(); }
  if (t.id === 'calendar-field') { S.calendarField = t.value; S.calendarWork = ''; S.agendaLimit = 80; render(); }
  if (t.id === 'calendar-work') { S.calendarWork = t.value; S.agendaLimit = 80; rerender(); }
  if (t.id === 'chat-field') S.chatField = t.value;
  if (t.id === 'profile-env') t.form.querySelector('.greenhouse').hidden = t.value !== 'greenhouse';
  if (t.id === 'delete-confirm') $('[data-action=confirm-delete-account]').disabled = !t.checked;
  if (t.id === 'link-delete-confirm') $('[data-action=link-delete-confirm]').disabled = !t.checked;
  if (t.id === 'city-input') { const form = t.form; if (form.elements.location_id) form.elements.location_id.value = ''; }
  if (t.form?.id === 'irrigation-form') syncIrrigationForm(t.form);
  if (t.id === 'chat-image' && t.files[0]) {
    const file = t.files[0];
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) { toast('Выберите JPEG, PNG или WebP до 3 МБ.'); t.value = ''; return; }
    const reader = new FileReader(); reader.onload = () => { S.image = reader.result; S.imageName = file.name; showImagePreview(); }; reader.readAsDataURL(file);
  }
});
modal.addEventListener('click', event => { if (event.target === modal && !S.deleting) modal.close(); });
modal.addEventListener('cancel', event => { if (S.deleting) event.preventDefault(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && S.chatOpen && !modal.open) closeChat(); });
document.body.insertAdjacentHTML('beforeend', '<div id="assistant-root"></div>');
window.addEventListener('hashchange', () => { if (modal.open) modal.close(); if (S.chatOpen && onPhone()) closeChat(); takeLinkToken(); render(); });
// Tapping the section that is already open brings it back to the top, as in phone apps.
document.addEventListener('click', event => {
  const link = event.target.closest('.tabbar a, .nav a, .logo');
  if (!link || link.getAttribute('href') !== location.hash) return;
  event.preventDefault();
  window.scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
});

// Installed app (PWA). The browser offers installation itself; the avatar menu keeps the offer at hand.
function installItem() { return S.installPrompt ? `<button data-action="install-app">${icon('phone')}<span>Установить приложение</span></button>` : ''; }
async function installApp() {
  const offer = S.installPrompt;
  S.installPrompt = null; $('[data-action=install-app]')?.remove();
  if (offer) { offer.prompt(); await offer.userChoice; }
}
window.addEventListener('beforeinstallprompt', event => {
  S.installPrompt = event;
  if (!$('[data-action=install-app]')) $('.user-menu [data-action=logout]')?.insertAdjacentHTML('beforebegin', installItem());
});
window.addEventListener('appinstalled', () => { S.installPrompt = null; $('[data-action=install-app]')?.remove(); toast('Agrolife установлен. Ищите значок на главном экране.'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/AgroLife/sw.js').catch(() => {});

// Without network the screen may show old data: say so, and refresh once the connection is back
// (unless a form on the page could lose what was typed).
function connectionBar() {
  const bar = $('#offline-bar');
  if (navigator.onLine) bar?.remove();
  else if (!bar) document.body.insertAdjacentHTML('beforeend', `<div id="offline-bar" role="status">${icon('alert')}<span>Нет подключения. Данные на экране могут быть устаревшими, изменения не сохранятся.</span></div>`);
}
window.addEventListener('offline', connectionBar);
window.addEventListener('online', () => {
  connectionBar(); toast('Подключение восстановлено.');
  if (S.user && !$('#content form')) refresh().then(render, () => {});
});

async function start() {
  takeLinkToken();
  try {
    const catalog = await api('/catalog');
    S.catalog = catalog.crops; S.crops = Object.fromEntries(catalog.crops.map(c => [c.id, c])); S.regions = catalog.regions; S.ai_enabled = catalog.ai_enabled;
    try { await refresh(); } catch (error) { if (error.status !== 401) throw error; }
    await render();
  } catch (error) {
    if (!navigator.onLine) {  // the installed app opened from the cache without network
      app.innerHTML = `<main class="auth"><div class="auth-card"><a class="logo">${icon('leaf')}<span>Agrolife</span></a><h1>Нет подключения</h1><p class="lead">Agrolife откроется сам, когда появится интернет.</p><button class="btn primary" data-action="reload-app">Повторить</button></div></main>`;
      window.addEventListener('online', () => location.reload(), {once: true});
      return;
    }
    app.innerHTML = `<main class="auth"><div class="auth-card"><a class="logo">${icon('leaf')}<span>Agrolife</span></a><h1>Сервер недоступен</h1><p class="lead">${e(error.message)}</p><p class="fine">Запустите: <code>python3 -m server.app</code></p><button class="btn primary" data-action="reload-app">Повторить</button></div></main>`;
  }
}
start();
