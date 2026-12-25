// 介面、AI 交辦、行事曆與儲存
const STAFF = [
  { name: '小丸', job: '總管', color: '#e9a92f', duty: '什麼都能先丟給我。我會判斷該由哪位分身處理，並用那位的專長把事情做完。', idea: '下週三下午要跟客戶提案，幫我想想要先準備哪些東西' },
  { name: '墨丸', job: '編輯', color: '#ef8576', duty: '寫稿、改稿、下標題、校對錯字，用自然的台灣繁體中文。', idea: '幫我把這段改得更順、更短，再給三個標題：（貼上文字）' },
  { name: '策丸', job: '企劃', color: '#5fa8a0', duty: '把模糊的想法整理成企劃：目標、對象、做法、時程、風險。', idea: '我想辦一場 30 人的粉絲見面會，幫我列出企劃架構' },
  { name: '聊丸', job: '社群', color: '#e47aa5', duty: '寫 Threads、Instagram、Facebook 貼文與留言回覆，語氣像真人。', idea: '用我的辦公室有九個分身這件事，寫三則 Threads 貼文' },
  { name: '算丸', job: '數據', color: '#6d8fd6', duty: '看數字、找趨勢、做比較。只用你給的數據，不自己編數字。', idea: '這是這兩週的流量，幫我看出三個重點：（貼上數字）' },
  { name: '查丸', job: '研究', color: '#8a7bc8', duty: '上網查資料、整理重點並附上來源連結。', idea: '查一下最近台灣短影音平台有什麼新變化，附來源' },
  { name: '彩丸', job: '設計', color: '#7fb86a', duty: '構想視覺風格、配色、版面，並寫出可以直接用的生圖提示詞。', idea: '幫我想一張聖誕活動主視覺，附生圖提示詞' },
  { name: '記丸', job: '行程', color: '#4d6a94', duty: '把事情變成有時間的提醒，安排行程與待辦順序。', idea: '明天下午三點提醒我回客戶電話' },
  { name: '信丸', job: '書信', color: '#c98a5a', duty: '寫電子郵件、邀請、婉拒、道歉與正式公文。', idea: '寫一封信婉拒合作邀約，語氣溫暖但態度明確' },
];
const $ = id => document.getElementById(id), root = document.documentElement;
const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);

let sel = 0, scoped = false, office = null, tasks = new Map(), prefs = { names: {}, duties: {}, autoCal: false }, col = null, nightChosen = false;
const live = new Set(), talking = { on: null };
const nameOf = i => prefs.names[i] || STAFF[i].name, dutyOf = i => prefs.duties[i] || STAFF[i].duty;

// ---------- 儲存：登入時存在你私人的雲端空間，否則存在這台瀏覽器 ----------
const LS = 'bun-office';
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; } };
const writeLocal = () => { try { localStorage.setItem(LS, JSON.stringify({ tasks: [...tasks.values()], prefs })); } catch {} };
const ready = (async () => {
  const [db, user] = await Promise.all([use('db'), use('user')]);
  const uid = db && user && await Promise.resolve(user.id()).catch(() => null);
  if (!uid) { const l = readLocal(); (l.tasks || []).forEach(t => tasks.has(t.id) || tasks.set(t.id, t)); Object.assign(prefs, l.prefs); drawAll(); return; }
  col = db.collection('data/users/' + uid);
  await new Promise(done => {
    setTimeout(done, 10000);
    col.onSnapshot(s => {
      const seen = new Set();
      s.docs.forEach(d => { const v = d.data(); if (d.id === 'prefs') prefs = { names: {}, duties: {}, autoCal: false, ...v }; else if (d.id.startsWith('t-')) { seen.add(d.id); if (!queue.has(d.id)) tasks.set(d.id, { ...v, id: d.id }); } });
      for (const id of tasks.keys()) if (!seen.has(id) && !queue.has(id) && !live.has(id)) tasks.delete(id);
      drawAll(); done();
    }, () => { note('雲端資料讀取失敗，請重新整理後再試。'); done(); });
  });
})();
const queue = new Map();                                  // 同一份文件一次只寫一筆
function save(id, value) {
  if (!col) return writeLocal();
  const run = (queue.get(id) || Promise.resolve()).then(() => value ? col.doc(id).set(value) : col.doc(id).delete())
    .catch(() => note('這次變更沒有存到雲端，請檢查連線後再試一次。')).finally(() => { if (queue.get(id) === run) queue.delete(id); });
  queue.set(id, run);
}
function put(t, patch) { const n = { ...t, ...patch }; tasks.set(n.id, n); save(n.id, JSON.parse(JSON.stringify(n))); drawTasks(); return n; }
const savePrefs = () => save('prefs', JSON.parse(JSON.stringify(prefs)));

// ---------- 畫面 ----------
const note = t => { $('note').textContent = t || ''; };
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const smile = new Image(); smile.src = 'assets/smile.webp';
const portraits = [];
function portrait(i) {                                    // 跟 3D 版一樣，只換外套顏色
  if (portraits[i]) return portraits[i];
  const c = el('canvas'); c.width = c.height = 240; const g = c.getContext('2d'); g.drawImage(smile, 0, 6, 240, 240);
  const d = g.getImageData(0, 0, 240, 240), a = d.data, k = STAFF[i].color.match(/\w\w/g).map(h => lin(parseInt(h, 16)));
  for (let p = 0; p < a.length; p += 4) {
    if (!a[p + 3]) continue; const o = [lin(a[p]), lin(a[p + 1]), lin(a[p + 2])], r = Math.max(o[0], .001);
    const m = (1 - smooth(.18, .32, o[2] / r)) * smooth(.27, .4, o[1] / r) * smooth(.12, .3, o[0]);
    if (m) for (let q = 0; q < 3; q++) a[p + q] = srgb(Math.min(1, o[q] * (1 - m) + k[q] * r / .72 * m));
  }
  g.putImageData(d, 0, 0); return portraits[i] = c;
}
const paint = (cv, i) => { const g = cv.getContext('2d'); g.clearRect(0, 0, 240, 240); if (smile.complete && smile.naturalWidth) g.drawImage(portrait(i), 0, 0); };
const pale = i => `color-mix(in srgb, ${STAFF[i].color} 32%, #fff8ec)`;

STAFF.forEach((s, i) => {
  const b = el('button'), c = el('canvas'); c.width = c.height = 240; c.style.setProperty('--c', pale(i));
  const n = el('i'); n.hidden = true; b.append(c, el('b'), el('small', '', s.job), n); b.onclick = () => choose(i); $('team').append(b);
});
smile.onload = () => { [...$('team').children].forEach((b, i) => paint(b.firstChild, i)); paint($('pic'), sel); };

function choose(i) {
  sel = i; $('name').value = nameOf(i); $('role').textContent = `${STAFF[i].job}・${dutyOf(i)}`; $('duty').value = dutyOf(i);
  $('pic').style.setProperty('--c', pale(i)); paint($('pic'), i);
  $('askTitle').textContent = `交辦給${nameOf(i)}`; $('job').placeholder = `例如：${STAFF[i].idea}`;
  [...$('team').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); office?.select(i); drawTasks();
}
function drawAll() {
  STAFF.forEach((s, i) => { $('team').children[i].querySelector('b').textContent = nameOf(i); office?.name(i, nameOf(i)); });
  if (!['name', 'duty'].includes(document.activeElement?.id)) choose(sel); else drawTasks();
  $('autoCal').checked = !!prefs.autoCal;
}
const when = s => { const d = new Date(s); if (isNaN(d)) return ''; const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()), n = Math.round((day(d) - day(new Date())) / 864e5); return `${({ 0: '今天', 1: '明天', 2: '後天', '-1': '昨天' })[n] || `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const button = (t, f, c = 'plain') => { const b = el('button', c, t); b.type = 'button'; b.onclick = f; return b; };

function drawTasks() {
  const all = [...tasks.values()].sort((a, b) => (a.done - b.done) || b.at - a.at), list = scoped ? all.filter(t => t.who === sel) : all;
  const open = document.querySelector('#tasks li[data-id] .out:focus-within')?.closest('li').dataset.id;
  $('tasks').replaceChildren(...list.map(t => {
    const li = el('li', t.done ? 'ok' : ''); li.dataset.id = t.id;
    const top = el('div', 'top'), cb = el('input'); cb.type = 'checkbox'; cb.checked = t.done; cb.setAttribute('aria-label', '完成'); cb.disabled = live.has(t.id); cb.onchange = () => put(tasks.get(t.id), { done: cb.checked });
    const state = live.has(t.id) ? '處理中…' : t.state === 'done' ? '做好了' : t.state === 'fail' ? '沒有做完' : '中途中斷了';
    const box = el('div'); box.append(el('span', 't', t.text.length > 90 ? t.text.slice(0, 90) + '…' : t.text), el('span', 'meta', `${nameOf(t.who)}・${when(t.at)}・${state}`)); top.append(cb, box); li.append(top);
    if (t.error && !live.has(t.id)) li.append(el('p', 'out', t.error));
    if (t.due) {
      const d = el('div', 'due', `${when(t.due)}　${t.dueTitle}`);
      d.append(el('br'), t.cal === 'ok' ? el('span', '', '已加進 Google 行事曆') : t.cal === 'busy' ? el('span', '', '正在加進行事曆…') : button('加進 Google 行事曆', () => toCalendar(t.id)));
      if (t.calError) d.append(el('p', '', t.calError)); li.append(d);
    }
    if (t.out) {
      const det = el('details'); det.open = !t.done && (t.id === open || t.id === fresh); det.append(el('summary', '', '看成果')); const o = el('div', 'out', t.out); o.tabIndex = 0; det.append(o);
      if (t.src?.length) { const s = el('div', 'src'); t.src.forEach(x => { const a = el('a', '', x.title || x.url); a.href = x.url; a.target = '_blank'; a.rel = 'noopener'; s.append(a); }); det.append(s); }
      const r = el('div', 'row'); const cp = button('複製', async () => { try { await navigator.clipboard.writeText(t.out); cp.textContent = '已複製'; } catch { cp.textContent = '無法複製，請手動選取'; } }); r.append(cp); det.append(r); li.append(det);
    }
    const r = el('div', 'row'); if (!live.has(t.id)) { if (t.state !== 'done') r.append(button('再做一次', () => work(t.id))); r.append(button('刪除', () => { tasks.delete(t.id); save(t.id, null); drawTasks(); })); } li.append(r);
    return li;
  }));
  $('empty').hidden = list.length > 0;
  STAFF.forEach((s, i) => { const n = all.filter(t => t.who === i && !t.done).length, b = $('team').children[i].querySelector('i'); b.hidden = !n; b.textContent = n; });
  const waiting = all.filter(t => !t.done);
  office?.board(['今日工作報告', ...(waiting.length ? waiting.slice(0, 4).map(t => `${nameOf(t.who)}：${t.text}`) : ['今天的事都處理完了'])]);
}

// ---------- AI ----------
const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}（星期${'日一二三四五六'[d.getDay()]}）`; };
const roster = () => STAFF.map((s, i) => `${i}. ${nameOf(i)}（${s.job}）：${dutyOf(i)}`).join('\n');
const why = e => ({ not_granted: '你還沒有允許這個頁面使用 Claude，允許後按「再做一次」。', rate_limited: '目前用量已達上限，晚一點再試。' })[e?.code] || `處理時出錯了：${e?.message || '原因不明'}`;
const NOAI = '這個畫面目前連不上 Claude。請登入 claude.ai 後，從 artifact 頁面打開。';
let fresh = null;

async function work(id) {
  let t = tasks.get(id); if (!t || live.has(id)) return;
  live.add(id); let who = t.who; t = put(t, { state: 'run', error: '' }); office?.busy(who, true); office?.say(who, pick(['收到，我來處理！', '好，馬上做。', '交給我！']));
  const release = () => { live.delete(id); for (const i of new Set([t.who, who])) if (![...live].some(x => tasks.get(x)?.who === i)) office?.busy(i, false); };
  try {
    const sample = await use('sample'); if (!sample) throw { message: NOAI, own: true };
    const search = who === 5 && !!(await sample.limits?.().catch(() => null))?.webSearch;
    const r = await sample.json(`你是一間小辦公室的員工，辦公室裡每個人都是老闆的分身。請真的把老闆交辦的事做完，不要只說會去做。

員工名單：
${roster()}

這件事交給 ${who}. ${nameOf(who)}。${who === 0 ? '你是總管：先判斷最適合的員工編號，填在 who，再用那位的專長完成。' : `who 固定填 ${who}。`}
現在時間：${stamp()}
${search ? '請先上網查證再回答，並在 sources 列出實際用到的網頁。' : '你這次不能上網。需要最新資訊時請明說，不要編造事實、數字或來源。'}
你只能產出文字和提醒，不能寄信、發文或操作其他系統，所以不要聲稱已經做了那些事。缺少關鍵資料時，先用合理假設完成，再在最後列出需要老闆補充的部分。
只有老闆要求在某個時間提醒或安排行程時，才填 reminder；沒有說時間就填 null。

老闆交辦的內容：
<<<
${t.text}
>>>

只輸出 JSON：{"who":數字,"say":"完成時對老闆說的一句話，25 字內","result":"完整成果，純文字，可換行，不用 Markdown 符號","reminder":null 或 {"title":"標題","start":"YYYY-MM-DDTHH:MM","minutes":時長分鐘數},"sources":[{"title":"","url":""}]}`, search ? { webSearch: true } : {});
    if (!tasks.has(id)) return release();
    const to = who === 0 && Number.isInteger(r?.who) && STAFF[r.who] ? r.who : who, due = r?.reminder && !isNaN(new Date(r.reminder.start)) ? String(r.reminder.start).slice(0, 16) : null;
    if (!r?.result && !due) throw { message: '沒有收到成果，請再試一次。', own: true };
    fresh = id; release();
    put(tasks.get(id), { who: to, state: 'done', out: String(r.result || ''), src: (Array.isArray(r.sources) ? r.sources : []).filter(s => /^https:\/\//.test(s?.url)).slice(0, 8).map(s => ({ title: String(s.title || ''), url: s.url })), ...(due && { due, dueTitle: String(r.reminder.title || t.text).slice(0, 120), mins: Math.max(5, Math.min(1440, +r.reminder.minutes || 30)) }) });
    office?.celebrate(to); office?.say(to, String(r.say || '做好了，請看成果！').slice(0, 60));
    if (due && prefs.autoCal) toCalendar(id);
  } catch (e) { release(); if (tasks.has(id)) put(tasks.get(id), { state: 'fail', error: e?.own ? e.message : why(e) }); office?.face(who, 'oh'); office?.say(who, '這件事卡住了，你看一下清單。'); setTimeout(() => office?.face(who, 'smile'), 6000); }
}

async function toCalendar(id) {
  let t = tasks.get(id); if (!t?.due || t.cal === 'ok' || t.cal === 'busy') return;
  t = { ...t, cal: 'busy', calError: '' }; tasks.set(id, t); drawTasks();
  const fail = m => { tasks.has(id) && put(tasks.get(id), { cal: '', calError: m }); };
  const mcp = await use('mcp'); if (!mcp) return fail('這個畫面連不上你的連接器。請登入 claude.ai 後再試。');
  const z = n => String(n).padStart(2, '0'), e = new Date(new Date(t.due).getTime() + t.mins * 6e4), iso = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}:00`;
  try {
    await mcp.callTool('Google Calendar', 'create_event', { summary: t.dueTitle, startTime: t.due + ':00', endTime: iso(e), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, description: '由丸子頭分身辦公室建立', overrideReminders: [{ method: 'popup', minutes: 10 }] });
    if (tasks.has(id)) { put(tasks.get(id), { cal: 'ok' }); office?.say(tasks.get(id).who, '已經放進行事曆了。'); }
  } catch (x) { fail(x?.code === 'server_not_connected' ? '還沒有連接 Google 行事曆。請到 claude.ai 的連接器設定連上後再試。' : `沒有收到成功的回覆（${x?.message || x?.code || '原因不明'}）。再按一次之前，先看一下行事曆有沒有這筆。`); }
}

$('ask').onsubmit = async e => {
  e.preventDefault(); const text = $('job').value.trim(); if (!text) { note('先寫下要交辦的事。'); $('job').focus(); return; }
  $('send').disabled = true; note(''); await ready; $('send').disabled = false; $('job').value = '';
  const id = 't-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); fresh = id;
  tasks.set(id, { id, who: sel, text, at: Date.now(), done: false, state: 'run' }); work(id);
};
$('job').onkeydown = e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('ask').requestSubmit(); };
$('idea').onclick = () => { $('job').value = STAFF[sel].idea; $('job').focus(); };

// ---------- 開會與休息 ----------
async function converse(btn, busyText, title, prompt, opts) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = busyText; const token = talking.on = {};
  try {
    await ready; const sample = await use('sample'); if (!sample) throw { message: NOAI, own: true };
    const web = opts.web && !!(await sample.limits?.().catch(() => null))?.webSearch;
    const r = await sample.json(prompt(web), web ? { webSearch: true } : {}), lines = (Array.isArray(r?.lines) ? r.lines : []).filter(l => STAFF[l?.who] && l.text).slice(0, 12);
    if (!lines.length) throw { message: '這次沒有收到內容，請再試一次。', own: true };
    const m = $('minutes'); m.replaceChildren(el('b', '', `${title}・${when(Date.now())}`)); m.hidden = false;
    for (const l of lines) {
      const p = el('p', '', `${nameOf(l.who)}：${l.text}`); if (/^https:\/\//.test(l.url || '')) { const a = el('a', '', '新聞來源'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; p.append('　', a); } m.append(p);
    }
    btn.textContent = old; btn.disabled = false;
    for (const l of lines) { if (talking.on !== token) return; const s = 2.6 + String(l.text).length * .13; office?.say(l.who, String(l.text), s); await new Promise(f => setTimeout(f, s * 1000 + 300)); }
  } catch (e) { note(e?.own ? e.message : why(e)); } finally { btn.textContent = old; btn.disabled = false; }
}
$('report').onclick = () => converse($('report'), '大家在準備…', '會議紀錄', () => `一間小辦公室正在開會，員工都是老闆的分身。請寫出每個人的口頭報告。
員工：
${roster()}
目前的工作紀錄（只能根據這些內容報告，不可以編造工作或進度）：
${[...tasks.values()].slice(-30).map(t => `- ${t.who} ${nameOf(t.who)}｜${t.text.slice(0, 160)}｜${t.done ? '老闆已確認完成' : t.state === 'done' ? '已做好，等老闆確認' : live.has(t.id) ? '處理中' : '沒有做完'}${t.due ? `｜時間 ${t.due}` : ''}`).join('\n') || '（目前沒有任何工作）'}
現在時間：${stamp()}
由 0 號開場，有工作的人各報告一句，沒有工作的人最多挑兩位，用自己的專長提出一個具體可做的建議。最後由 0 號提醒老闆接下來最該先處理的一件事。每句 45 字內，口語、輕鬆。
只輸出 JSON：{"lines":[{"who":數字,"text":"..."}]}`, {});
$('news').onclick = () => converse($('news'), '正在看新聞…', '休息時間', web => `一間台灣小辦公室的休息時間，員工都是老闆的分身，正在聊天。
員工：
${roster()}
現在時間：${stamp()}
${web ? '請上網搜尋台灣今天的新聞，挑 4 則不同領域、有趣或重要的來聊。每則由一位說重點並附上新聞網址，再由另一位簡短回應。只說查得到的事實。' : '你現在不能上網，所以不要談任何具體新聞。改聊 6 句辦公室日常，像是咖啡、午餐和兩隻貓芋圓與珍珠。'}
每句 45 字內，口語。政治或意外類新聞保持中立、尊重。
只輸出 JSON：{"lines":[{"who":數字,"text":"...","url":"有新聞來源才填，否則空字串"}]}`, { web: true });

function mode(m) { talking.on = null; [...$('modes').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('report').hidden = m !== 'meet'; $('news').hidden = m !== 'rest'; office?.setMode(m); }
$('modes').onclick = e => { const m = e.target.dataset.m; if (m) mode(m); };

// ---------- 其他控制 ----------
function night(v) { root.toggleAttribute('data-night', v); $('night').textContent = v ? '切換白天' : '切換夜晚'; office?.setNight(v); }
const dark = () => { const h = new Date().getHours(); return h >= 18 || h < 6; };
$('night').onclick = () => { nightChosen = true; night(!root.hasAttribute('data-night')); };
$('home').onclick = () => office?.reset(); $('zin').onclick = () => office?.zoom(1.25); $('zout').onclick = () => office?.zoom(.8);
$('scope').onclick = () => { scoped = !scoped; $('scope').setAttribute('aria-pressed', scoped); $('scope').textContent = scoped ? '看全部' : '只看這位'; drawTasks(); };
$('name').onchange = async e => { const i = sel, v = e.target.value.trim(); await ready; if (v && v !== STAFF[i].name) prefs.names[i] = v; else delete prefs.names[i]; savePrefs(); e.target.blur(); drawAll(); };
$('duty').onchange = async e => { const i = sel, v = e.target.value.trim(); await ready; if (v && v !== STAFF[i].duty) prefs.duties[i] = v; else delete prefs.duties[i]; savePrefs(); e.target.blur(); drawAll(); };
$('dutyReset').onclick = async () => { await ready; delete prefs.duties[sel]; savePrefs(); choose(sel); };
$('autoCal').onchange = async e => { const v = e.target.checked; await ready; prefs.autoCal = v; e.target.checked = v; savePrefs(); };

const CHAT = ['這段再順一下就好。', '有人要喝咖啡嗎？', '今天的陽光真好。', '寫到一半，靈感來了！', '丸子頭有點鬆了。', '午餐吃什麼好呢？', '這個配色不錯。', '先存檔，先存檔。'];
const rung = new Set(); let lastMin = Date.now();
setInterval(() => {                                       // 提醒到點時，頁面開著就會有人喊你
  const now = Date.now();
  for (const t of tasks.values()) { const d = new Date(t.due).getTime(); if (t.due && !t.done && !rung.has(t.id) && d <= now && d > lastMin - 6e4) { rung.add(t.id); office?.say(t.who, `時間到了：${t.dueTitle}`, 20); } }
  lastMin = now; if (!nightChosen && root.hasAttribute('data-night') !== dark()) night(dark());
}, 15000);
setInterval(() => { if (!still && office?.mode === 'auto' && !document.hidden) office.say(Math.floor(Math.random() * 9), pick(CHAT)); }, 11000);

// ---------- 開門 ----------
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ job: $('job').value, sel }));
const start = d => { if (d?.sel != null) choose(d.sel); if (d?.job) $('job').value = d.job; };
choose(0); drawAll(); hot?.ready ? hot.ready(start) : start(hot?.data);
night(dark());
try {
  const { createOffice } = await import('./office.js');
  office = createOffice($('stage'), STAFF, { still, onPick: i => { choose(i); office.say(i, pick([`我是${nameOf(i)}，要交辦什麼？`, '老闆找我嗎？', '有新任務嗎？'])); }, onCat: i => office.catSay(i, pick(['喵～', '呼嚕呼嚕…', '（伸懶腰）', '喵！', `我是${office.catNames[i]}。`])) });
  $('load').remove(); night(root.hasAttribute('data-night')); drawAll(); office.say(0, '早安老闆！今天要交辦什麼？', 5);
} catch (e) { console.error(e); $('load').textContent = '這個瀏覽器沒辦法顯示 3D 畫面，不過右側的交辦功能一樣可以用。'; }
