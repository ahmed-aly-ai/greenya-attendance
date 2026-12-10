/* حضور — منطق التطبيق (بيشتغل في المتصفح وفي Node للاختبار) */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HDRCore = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var STORAGE_KEY = 'hdr.v1';

  var DEFAULT_SETTINGS = {
    company: 'جرينيا — محطة تصدير البطاطا',
    graceMinutes: 10,
    dailyTarget: 370,
    shiftSchema: 2,
    shifts: {
      morning: { label: 'وردية صباحية', start: '08:00', end: '18:00' },
      evening: { label: 'وردية مسائية', start: '18:00', end: '02:00' }
    }
  };

  /* أنواع الخصم: نص يوم / ساعة / نص ساعة */
  var DISCOUNT_KINDS = {
    half_day: { label: 'خصم نص يوم', short: 'نص يوم', order: 1 },
    hour: { label: 'خصم ساعة', short: 'ساعة', order: 2 },
    half_hour: { label: 'خصم نص ساعة', short: 'نص ساعة', order: 3 }
  };

  var WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  var DEMO_EMPLOYEES = [
    { name: 'أحمد صابر محمد', job: 'عامل سير غسيل', card: 'AH-0117', phone: '01012345678', shift: 'morning' },
    { name: 'محمود عبد الرحمن', job: 'عامل فرز', card: 'AH-0102', phone: '01123456789', shift: 'morning' },
    { name: 'سارة إبراهيم', job: 'إداري', card: 'AH-0103', phone: '01234567890', shift: 'morning' },
    { name: 'كريم مصطفى', job: 'عامل تعبئة', card: 'AH-0104', phone: '01098765432', shift: 'morning' },
    { name: 'منى سعيد', job: 'عامل فرز', card: 'AH-0105', phone: '01187654321', shift: 'evening' },
    { name: 'يوسف الشريف', job: 'عامل تشوين', card: 'AH-0106', phone: '01276543210', shift: 'evening' },
    { name: 'هبة فتحي', job: 'مشرفة خط', card: 'AH-0107', phone: '01065432109', shift: 'morning' },
    { name: 'عمرو جمال', job: 'مشرف وردية', card: 'AH-0108', phone: '01154321098', shift: 'evening' },
    { name: 'صابر عبد الله', job: 'أمن', card: 'AH-0109', phone: '01234567812', shift: 'morning' },
    { name: 'نادية فؤاد', job: 'عامل تعبئة', card: 'AH-0110', phone: '01011223344', shift: 'evening' }
  ];

  function pad(n) { return String(n).padStart(2, '0'); }

  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  function monthKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }

  function fmtTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmtHours(ms) {
    if (!ms || ms < 0) ms = 0;
    var totalMin = Math.round(ms / 60000);
    return Math.floor(totalMin / 60) + ':' + pad(totalMin % 60);
  }

  function timeToMinutes(hhmm) {
    var p = String(hhmm || '0:0').split(':');
    return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
  }

  function minutesOf(iso) {
    var d = new Date(iso);
    return d.getHours() * 60 + d.getMinutes();
  }

  function newId(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function normalizeCode(code) {
    return String(code == null ? '' : code).trim().toUpperCase().replace(/\s+/g, '');
  }

  function defaultState() {
    var st = {
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      employees: [], records: [], counts: [], discounts: []
    };
    DEMO_EMPLOYEES.forEach(function (e, i) {
      st.employees.push({
        id: 'emp-demo-' + (i + 1),
        name: e.name, job: e.job, card: e.card, phone: e.phone, shift: e.shift || 'morning',
        photo: '', createdAt: new Date().toISOString()
      });
    });
    return st;
  }

  function shiftOf(st, emp) {
    var key = (emp && emp.shift === 'evening') ? 'evening' : 'morning';
    var configured = (st && st.settings && st.settings.shifts) || {};
    var base = DEFAULT_SETTINGS.shifts[key];
    var cur = configured[key] || {};
    return {
      key: key,
      label: cur.label || base.label,
      start: cur.start || base.start,
      end: cur.end || base.end
    };
  }

  function shiftMs(st, emp) {
    var sh = shiftOf(st, emp);
    var start = timeToMinutes(sh.start), end = timeToMinutes(sh.end);
    if (end <= start) end += 24 * 60;
    return (end - start) * 60000;
  }

  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

  /* ---------- التخزين ---------- */

  function load(storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return defaultState();
    var raw = null;
    try { raw = storage.getItem(STORAGE_KEY); } catch (e) { raw = null; }
    if (!raw) {
      var fresh = defaultState();
      seedDemoRecords(fresh);
      seedDemoDiscounts(fresh);
      seedDemoCounts(fresh);
      save(fresh, storage);
      return fresh;
    }
    try {
      var parsed = JSON.parse(raw);
      return migrate(parsed);
    } catch (e) {
      return defaultState();
    }
  }

  function migrate(st) {
    st = st || {};
    var prev = st.settings || {};
    st.settings = Object.assign({}, DEFAULT_SETTINGS, prev);
    st.settings.shifts = st.settings.shifts || {};
    ['morning', 'evening'].forEach(function (k) {
      st.settings.shifts[k] = Object.assign({}, DEFAULT_SETTINGS.shifts[k], st.settings.shifts[k] || {});
    });
    /* ترقية المواعيد القديمة 8–4 إلى 8 الصبح – 6 المغرب مرة واحدة بس،
       ومن غير ما نلمس أي مواعيد المستخدم عدّلها بنفسه */
    if (prev.shiftSchema !== 2) {
      var sh = st.settings.shifts;
      if (sh.morning.start === '08:00' && sh.morning.end === '16:00') { sh.morning.end = '18:00'; }
      if (sh.evening.start === '16:00' && sh.evening.end === '00:00') { sh.evening.start = '18:00'; sh.evening.end = '02:00'; }
      st.settings.shiftSchema = 2;
    }
    if (!st.settings.dailyTarget) st.settings.dailyTarget = DEFAULT_SETTINGS.dailyTarget;
    st.employees = Array.isArray(st.employees) ? st.employees : [];
    st.records = Array.isArray(st.records) ? st.records : [];
    st.counts = Array.isArray(st.counts) ? st.counts : [];
    st.discounts = Array.isArray(st.discounts) ? st.discounts : [];
    st.employees.forEach(function (e) {
      e.card = normalizeCode(e.card);
      if (e.shift !== 'evening') e.shift = 'morning';
      if (e.photo == null) e.photo = '';
      if (e.phone == null) e.phone = '';
      if (e.job == null) e.job = '';
    });
    return st;
  }

  function save(st, storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!storage) return false;
    try { storage.setItem(STORAGE_KEY, JSON.stringify(st)); return true; }
    catch (e) { return false; }
  }

  function reset(storage) {
    storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    var fresh = defaultState();
    seedDemoRecords(fresh);
    seedDemoDiscounts(fresh);
    seedDemoCounts(fresh);
    if (storage) {
      try { storage.setItem(STORAGE_KEY, JSON.stringify(fresh)); } catch (e) {}
    }
    return fresh;
  }

  /* ---------- الموظفين ---------- */

  function findEmployee(st, id) {
    return st.employees.filter(function (e) { return e.id === id; })[0] || null;
  }

  function findByCard(st, code) {
    var c = normalizeCode(code);
    if (!c) return null;
    return st.employees.filter(function (e) { return normalizeCode(e.card) === c; })[0] || null;
  }

  function validateEmployee(st, data, ignoreId) {
    var name = String(data.name || '').trim();
    var card = normalizeCode(data.card);
    if (name.length < 2) return 'اكتب اسم الموظف';
    if (card.length < 3) return 'رقم الكارت لازم 3 حروف/أرقام على الأقل';
    var dup = st.employees.filter(function (e) {
      return e.id !== ignoreId && normalizeCode(e.card) === card;
    })[0];
    if (dup) return 'رقم الكارت مستخدم بالفعل مع ' + dup.name;
    return null;
  }

  function addEmployee(st, data) {
    var err = validateEmployee(st, data, null);
    if (err) return { error: err };
    var emp = {
      id: newId('emp'),
      name: String(data.name).trim(),
      job: String(data.job || '').trim(),
      card: normalizeCode(data.card),
      phone: String(data.phone || '').trim(),
      shift: data.shift === 'evening' ? 'evening' : 'morning',
      photo: data.photo || '',
      createdAt: new Date().toISOString()
    };
    st.employees.push(emp);
    return { employee: emp };
  }

  function updateEmployee(st, id, data) {
    var emp = findEmployee(st, id);
    if (!emp) return { error: 'الموظف مش موجود' };
    var err = validateEmployee(st, data, id);
    if (err) return { error: err };
    emp.name = String(data.name).trim();
    emp.job = String(data.job || '').trim();
    emp.card = normalizeCode(data.card);
    emp.phone = String(data.phone || '').trim();
    if (data.shift) emp.shift = data.shift === 'evening' ? 'evening' : 'morning';
    if (data.photo !== undefined) emp.photo = data.photo;
    return { employee: emp };
  }

  function removeEmployee(st, id) {
    st.employees = st.employees.filter(function (e) { return e.id !== id; });
    st.records = st.records.filter(function (r) { return r.empId !== id; });
    return st;
  }

  /* ---------- السكان ---------- */

  function recordsOfDay(st, empId, day) {
    return st.records.filter(function (r) { return r.empId === empId && r.date === day; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
  }

  function lastRecordOfDay(st, empId, day) {
    var list = recordsOfDay(st, empId, day);
    return list.length ? list[list.length - 1] : null;
  }

  /**
   * معالجة كود جاي من السكان.
   * بيرجع: {status:'unknown'|'in'|'out'|'choice', employee, record, minutes}
   */
  function scan(st, code, now) {
    now = now || new Date();
    var emp = findByCard(st, code);
    if (!emp) return { status: 'unknown', code: normalizeCode(code) };
    var day = dateKey(now);
    var last = lastRecordOfDay(st, emp.id, day);

    if (!last) {
      return { status: 'in', employee: emp, record: pushRecord(st, emp, day, 'in', 0, now) };
    }
    if (last.type === 'in') {
      var rec = pushRecord(st, emp, day, 'out', last.session, now);
      return { status: 'out', employee: emp, record: rec, minutes: Math.round((new Date(rec.ts) - new Date(last.ts)) / 60000) };
    }
    return { status: 'choice', employee: emp, last: last };
  }

  function pushRecord(st, emp, day, type, session, now) {
    var rec = { id: newId('rec'), empId: emp.id, card: emp.card, date: day, type: type, session: session, ts: now.toISOString() };
    st.records.push(rec);
    return rec;
  }

  function openNewSession(st, empId, now) {
    now = now || new Date();
    var emp = findEmployee(st, empId);
    if (!emp) return null;
    var day = dateKey(now);
    var list = recordsOfDay(st, empId, day);
    var last = list.length ? list[list.length - 1] : null;
    var session = last ? last.session + 1 : 0;
    return { employee: emp, record: pushRecord(st, emp, day, 'in', session, now) };
  }

  /* ---------- الخصومات ---------- */

  function shiftHours(st, emp) { return shiftMs(st, emp) / 3600000; }

  function discountHours(st, emp, kind) {
    if (kind === 'half_day') return shiftHours(st, emp) / 2;
    if (kind === 'hour') return 1;
    if (kind === 'half_hour') return 0.5;
    return 0;
  }

  function discountDays(st, emp, kind) {
    var h = discountHours(st, emp, kind);
    var sh = shiftHours(st, emp);
    return sh ? h / sh : 0;
  }

  function addDiscount(st, data) {
    var emp = findEmployee(st, data.empId);
    if (!emp) return { error: 'الموظف مش موجود' };
    var kind = DISCOUNT_KINDS[data.kind] ? data.kind : 'hour';
    var day = data.date || dateKey(new Date());
    var rec = {
      id: newId('dsc'), empId: emp.id, date: day, kind: kind,
      hours: discountHours(st, emp, kind),
      days: discountDays(st, emp, kind),
      note: String(data.note || '').trim(),
      ts: new Date().toISOString()
    };
    st.discounts.push(rec);
    return { discount: rec };
  }

  function removeDiscount(st, id) {
    var before = st.discounts.length;
    st.discounts = st.discounts.filter(function (d) { return d.id !== id; });
    return before !== st.discounts.length;
  }

  function discountsOfDay(st, empId, day) {
    return st.discounts.filter(function (d) { return d.empId === empId && d.date === day; });
  }

  function discountsInMonth(st, empId, month) {
    return st.discounts.filter(function (d) {
      return d.empId === empId && String(d.date).slice(0, 7) === month;
    }).sort(function (a, b) { return String(a.date) < String(b.date) ? 1 : -1; });
  }

  /* مجموع خصومات يوم واحد لموظف: بالساعات وبالأيام */
  function dayDiscount(st, emp, day) {
    var items = discountsOfDay(st, emp.id, day);
    var hours = 0, days = 0;
    items.forEach(function (d) {
      var h = (typeof d.hours === 'number') ? d.hours : discountHours(st, emp, d.kind);
      var dy = (typeof d.days === 'number') ? d.days : discountDays(st, emp, d.kind);
      hours += h; days += dy;
    });
    return { items: items, hours: hours, days: days, ms: Math.round(hours * 3600000), count: items.length };
  }

  /* ---------- الجرد اليومي ---------- */

  function targetOf(st) {
    var t = Number(st && st.settings && st.settings.dailyTarget);
    return t > 0 ? Math.round(t) : 370;
  }

  function countEntry(st, day) {
    var list = (st && st.counts) || [];
    for (var i = 0; i < list.length; i++) { if (list[i].date === day) return list[i]; }
    return null;
  }

  function countOf(st, day) { var e = countEntry(st, day); return e ? Number(e.value) || 0 : 0; }

  function setCount(st, day, value, now) {
    now = now || new Date();
    var v = Math.max(0, Math.round(Number(value) || 0));
    var e = countEntry(st, day);
    if (e) { e.value = v; e.updatedAt = now.toISOString(); }
    else { e = { date: day, value: v, updatedAt: now.toISOString() }; st.counts.push(e); }
    return e;
  }

  function addCount(st, day, delta, now) {
    return setCount(st, day, countOf(st, day) + (Number(delta) || 0), now);
  }

  function countSummary(st, day) {
    var value = countOf(st, day);
    var target = targetOf(st);
    var diff = value - target;
    return {
      day: day, value: value, target: target, diff: diff,
      remaining: Math.max(0, target - value),
      pct: target ? Math.min(100, Math.round((value / target) * 100)) : 0,
      done: value >= target
    };
  }

  /* سجل آخر الأيام (بما فيها الأيام اللي مفيش فيها جرد) */
  function countLog(st, limit, endDay) {
    var end = endDay ? new Date(endDay + 'T00:00:00') : new Date();
    var target = targetOf(st);
    var out = [];
    for (var i = 0; i < (limit || 10); i++) {
      var d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      var day = dateKey(d);
      var e = countEntry(st, day);
      var value = e ? Number(e.value) || 0 : 0;
      out.push({
        day: day, weekday: WEEKDAYS[d.getDay()], value: value, target: target,
        diff: value - target, pct: target ? Math.min(100, Math.round((value / target) * 100)) : 0,
        hasData: !!e, done: value >= target
      });
    }
    return out;
  }

  function countMonthStats(st, month) {
    var parts = String(month).split('-');
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    var days = new Date(y, m, 0).getDate();
    var total = 0, recorded = 0, hitDays = 0, target = targetOf(st);
    for (var d = 1; d <= days; d++) {
      var day = y + '-' + pad(m) + '-' + pad(d);
      var e = countEntry(st, day);
      if (!e) continue;
      recorded++;
      total += Number(e.value) || 0;
      if ((Number(e.value) || 0) >= target) hitDays++;
    }
    return { month: month, total: total, days: recorded, hitDays: hitDays, target: target, avg: recorded ? Math.round(total / recorded) : 0 };
  }

  /* ---------- التقارير ---------- */

  function daySummary(st, emp, day) {
    var recs = recordsOfDay(st, emp.id, day);
    var sessions = [];
    var open = null;
    recs.forEach(function (r) {
      if (r.type === 'in') {
        if (open) sessions.push({ inTs: open.ts, outTs: null, ms: 0, open: true });
        open = r;
      } else if (r.type === 'out') {
        if (open) {
          sessions.push({ inTs: open.ts, outTs: r.ts, ms: new Date(r.ts) - new Date(open.ts), open: false });
          open = null;
        } else {
          sessions.push({ inTs: null, outTs: r.ts, ms: 0, open: false });
        }
      }
    });
    if (open) sessions.push({ inTs: open.ts, outTs: null, ms: 0, open: true });

    var firstIn = null, lastOut = null, totalMs = 0, stillIn = false;
    sessions.forEach(function (s) {
      if (s.inTs && (!firstIn || new Date(s.inTs) < new Date(firstIn))) firstIn = s.inTs;
      if (s.outTs && (!lastOut || new Date(s.outTs) > new Date(lastOut))) lastOut = s.outTs;
      if (s.open) stillIn = true;
      totalMs += s.ms;
    });

    var sh = shiftOf(st, emp);
    var lateMinutes = 0;
    if (firstIn) {
      var startMin = timeToMinutes(sh.start) + (Number(st.settings.graceMinutes) || 0);
      lateMinutes = Math.max(0, minutesOf(firstIn) - startMin);
    }

    var status = 'absent';
    if (stillIn) status = 'present';
    else if (firstIn && lastOut) status = 'left';

    var disc = dayDiscount(st, emp, day);

    return {
      empId: emp.id, name: emp.name, job: emp.job, card: emp.card,
      shift: sh.key, shiftLabel: sh.label, shiftStart: sh.start, shiftEnd: sh.end, shiftMs: shiftMs(st, emp),
      shiftHours: shiftMs(st, emp) / 3600000,
      firstIn: firstIn, lastOut: lastOut, totalMs: totalMs, lateMinutes: lateMinutes,
      discountHours: disc.hours, discountDays: disc.days, discountMs: disc.ms, discountCount: disc.count,
      discountItems: disc.items,
      netMs: Math.max(0, totalMs - disc.ms),
      status: status, sessions: sessions, count: recs.length
    };
  }

  function dayRows(st, day) {
    return st.employees.map(function (e) { return daySummary(st, e, day); });
  }

  function monthRows(st, month) {
    var parts = String(month).split('-');
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    var days = new Date(y, m, 0).getDate();
    return st.employees.map(function (emp) {
      var presentDays = 0, totalMs = 0, lateDays = 0, openDays = 0, firstIns = [];
      var discHours = 0, discDays = 0, discCount = 0;
      for (var d = 1; d <= days; d++) {
        var day = y + '-' + pad(m) + '-' + pad(d);
        var s = daySummary(st, emp, day);
        if (s.firstIn) { presentDays++; totalMs += s.totalMs; firstIns.push(minutesOf(s.firstIn)); }
        if (s.lateMinutes > 0) lateDays++;
        if (s.status === 'present') openDays++;
        discHours += s.discountHours; discDays += s.discountDays; discCount += s.discountCount;
      }
      var avgIn = firstIns.length ? Math.round(firstIns.reduce(function (a, b) { return a + b; }, 0) / firstIns.length) : null;
      return {
        empId: emp.id, name: emp.name, job: emp.job, card: emp.card,
        presentDays: presentDays, totalMs: totalMs, lateDays: lateDays, openDays: openDays,
        discountHours: discHours, discountDays: discDays, discountCount: discCount,
        netMs: Math.max(0, totalMs - Math.round(discHours * 3600000)),
        avgIn: avgIn, daysInMonth: days
      };
    });
  }

  /* تقرير موظف واحد في شهر: أيام الحضور + كل الخصومات */
  function employeeReport(st, empId, month) {
    var emp = findEmployee(st, empId);
    if (!emp) return null;
    var parts = String(month).split('-');
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
    var days = new Date(y, m, 0).getDate();
    var dayRowsOut = [], presentDays = 0, totalMs = 0, lateDays = 0, discHours = 0, discDays = 0;
    for (var d = 1; d <= days; d++) {
      var day = y + '-' + pad(m) + '-' + pad(d);
      var s = daySummary(st, emp, day);
      if (s.firstIn) presentDays++;
      if (s.lateMinutes > 0) lateDays++;
      totalMs += s.totalMs;
      discHours += s.discountHours; discDays += s.discountDays;
      if (s.firstIn || s.discountCount) {
        dayRowsOut.push({
          day: day, weekday: WEEKDAYS[new Date(day + 'T00:00:00').getDay()],
          firstIn: s.firstIn, lastOut: s.lastOut, totalMs: s.totalMs,
          lateMinutes: s.lateMinutes, status: s.status,
          discountHours: s.discountHours, discountDays: s.discountDays,
          discountItems: s.discountItems
        });
      }
    }
    return {
      employee: emp, month: month, daysInMonth: days,
      presentDays: presentDays, totalMs: totalMs, lateDays: lateDays,
      discountHours: discHours, discountDays: discDays,
      netMs: Math.max(0, totalMs - Math.round(discHours * 3600000)),
      shiftHours: shiftHours(st, emp),
      discounts: discountsInMonth(st, emp.id, month),
      days: dayRowsOut
    };
  }

  function lastOperations(st, limit, day) {
    var list = st.records.slice();
    if (day) list = list.filter(function (r) { return r.date === day; });
    list.sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    return list.slice(0, limit || 10).map(function (r) {
      var emp = findEmployee(st, r.empId);
      return {
        id: r.id, empId: r.empId, name: emp ? emp.name : 'موظف محذوف',
        job: emp ? emp.job : '', type: r.type, ts: r.ts, date: r.date, session: r.session
      };
    });
  }

  function weekRows(st, endDay) {
    var end = endDay ? new Date(endDay + 'T00:00:00') : new Date();
    var names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var out = [];
    for (var i = 6; i >= 0; i--) {
      var d = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i);
      var day = dateKey(d);
      var rows = dayRows(st, day);
      out.push({
        day: day,
        weekday: names[d.getDay()],
        present: rows.filter(function (r) { return !!r.firstIn; }).length,
        absent: rows.filter(function (r) { return !r.firstIn; }).length,
        late: rows.filter(function (r) { return r.lateMinutes > 0; }).length,
        totalMs: rows.reduce(function (a, r) { return a + r.totalMs; }, 0)
      });
    }
    return out;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* بيانات تجريبية: آخر 8 أيام + النهاردة، عشان النسخة التجريبية تبان مليانة */
  function seedDemoRecords(st, now) {
    now = now || new Date();
    var rnd = mulberry32(20261210);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var back, d;
    for (back = 8; back >= 1; back--) {
      d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
      if (d.getDay() === 5) continue;
      st.employees.forEach(function (emp) {
        if (rnd() < 0.15) return;
        var sh = shiftOf(st, emp);
        var sMin = timeToMinutes(sh.start);
        var eMin = timeToMinutes(sh.end);
        if (eMin <= sMin) eMin += 24 * 60;
        eMin = Math.min(eMin, 23 * 60 + 55);
        var inMin = Math.max(0, sMin - 15 + Math.round(rnd() * 45));
        var outMin = Math.min(23 * 60 + 55, eMin - 5 + Math.round(rnd() * 35));
        var day = dateKey(d);
        st.records.push({ id: newId('rec'), empId: emp.id, card: emp.card, date: day, type: 'in', session: 0, ts: new Date(d.getTime() + inMin * 60000).toISOString() });
        st.records.push({ id: newId('rec'), empId: emp.id, card: emp.card, date: day, type: 'out', session: 0, ts: new Date(d.getTime() + outMin * 60000).toISOString() });
      });
    }
    var plan = ['in', 'in', 'left', 'in', 'in', 'left', 'in', 'in', 'in', 'absent'];
    st.employees.forEach(function (emp, i) {
      var kind = plan[i % plan.length];
      if (kind === 'absent') return;
      var sh = shiftOf(st, emp);
      var sMin = timeToMinutes(sh.start);
      var lateBy = (i === 3) ? 26 : (rnd() < 0.35 ? 6 + Math.round(rnd() * 14) : -9);
      var inMin = Math.max(0, sMin + lateBy);
      var day = dateKey(today);
      st.records.push({ id: newId('rec'), empId: emp.id, card: emp.card, date: day, type: 'in', session: 0, ts: new Date(today.getTime() + inMin * 60000).toISOString() });
      if (kind === 'left') {
        var eMin = timeToMinutes(sh.end);
        if (eMin <= sMin) eMin += 24 * 60;
        var outMin = Math.min(23 * 60 + 55, eMin - 12 + Math.round(rnd() * 25));
        st.records.push({ id: newId('rec'), empId: emp.id, card: emp.card, date: day, type: 'out', session: 0, ts: new Date(today.getTime() + outMin * 60000).toISOString() });
      }
    });
    return st;
  }

  /* خصومات تجريبية عشان الشكل يبان في التقارير */
  function seedDemoDiscounts(st, now) {
    now = now || new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var yest = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    var plan = [
      { id: 'emp-demo-4', kind: 'hour', date: today, note: 'مشوار عائلي' },
      { id: 'emp-demo-7', kind: 'half_hour', date: today, note: 'استأذن نص ساعة' },
      { id: 'emp-demo-2', kind: 'half_day', date: yest, note: 'ظرف عائلي' },
      { id: 'emp-demo-5', kind: 'hour', date: yest, note: 'تأخير مش متسجل' }
    ];
    plan.forEach(function (p) {
      var emp = findEmployee(st, p.id);
      if (!emp) return;
      st.discounts.push({
        id: newId('dsc'), empId: emp.id, date: dateKey(p.date), kind: p.kind,
        hours: discountHours(st, emp, p.kind), days: discountDays(st, emp, p.kind),
        note: p.note, ts: new Date(p.date.getTime() + 9 * 3600000).toISOString()
      });
    });
    return st;
  }

  /* أرقام جرد تجريبية: آخر ٨ أيام + النهاردة (النهاردة لسه مكملش) */
  function seedDemoCounts(st, now) {
    now = now || new Date();
    var rnd = mulberry32(20261211);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var target = targetOf(st);
    var back, d;
    for (back = 8; back >= 1; back--) {
      d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
      var v = target - 30 + Math.round(rnd() * 62);
      st.counts.push({ date: dateKey(d), value: v, updatedAt: new Date(d.getTime() + 18 * 3600000).toISOString() });
    }
    st.counts.push({ date: dateKey(today), value: Math.round(target * 0.66), updatedAt: now.toISOString() });
    return st;
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/[",\n;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(rows, mode, day, month) {
    var lines = [];
    if (mode === 'month') {
      lines.push(['الموظف', 'الوظيفة', 'رقم الكارت', 'الشهر', 'أيام الحضور', 'مجموع الساعات', 'أيام التأخير', 'خصم (ساعات)', 'خصم (أيام)', 'الصافي (ساعات)'].map(csvCell).join(','));
      rows.forEach(function (r) {
        lines.push([r.name, r.job, r.card, month, r.presentDays, fmtHours(r.totalMs), r.lateDays,
          round2(r.discountHours || 0), round2(r.discountDays || 0), fmtHours(r.netMs == null ? r.totalMs : r.netMs)].map(csvCell).join(','));
      });
    } else if (mode === 'discounts') {
      lines.push(['التاريخ', 'الموظف', 'الوظيفة', 'رقم الكارت', 'نوع الخصم', 'ساعات', 'أيام', 'ملاحظة'].map(csvCell).join(','));
      rows.forEach(function (r) {
        var kind = DISCOUNT_KINDS[r.kind] ? DISCOUNT_KINDS[r.kind].label : r.kind;
        lines.push([r.date, r.name, r.job, r.card, kind, round2(r.hours || 0), round2(r.days || 0), r.note || ''].map(csvCell).join(','));
      });
    } else {
      lines.push(['التاريخ', 'الموظف', 'الوظيفة', 'رقم الكارت', 'الحضور', 'الانصراف', 'مجموع الساعات', 'التأخير (دقيقة)', 'خصم (ساعات)', 'خصم (أيام)', 'الحالة'].map(csvCell).join(','));
      rows.forEach(function (r) {
        var label = r.status === 'present' ? 'حاضر' : r.status === 'left' ? 'انصرف' : 'غايب';
        lines.push([day, r.name, r.job, r.card, fmtTime(r.firstIn), fmtTime(r.lastOut), fmtHours(r.totalMs), r.lateMinutes,
          round2(r.discountHours || 0), round2(r.discountDays || 0), label].map(csvCell).join(','));
      });
    }
    return '\ufeff' + lines.join('\r\n');
  }

  /* كل خصومات يوم معين (كل الموظفين) للتصدير */
  function discountsForDay(st, day) {
    return st.discounts.filter(function (d) { return d.date === day; }).map(function (d) {
      var emp = findEmployee(st, d.empId);
      return {
        id: d.id, date: d.date, kind: d.kind, note: d.note || '',
        hours: typeof d.hours === 'number' ? d.hours : 0,
        days: typeof d.days === 'number' ? d.days : 0,
        name: emp ? emp.name : 'موظف محذوف', job: emp ? emp.job : '', card: emp ? emp.card : ''
      };
    });
  }

  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  return {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    DEMO_EMPLOYEES: DEMO_EMPLOYEES,
    DISCOUNT_KINDS: DISCOUNT_KINDS,
    WEEKDAYS: WEEKDAYS,
    pad: pad, dateKey: dateKey, monthKey: monthKey, fmtTime: fmtTime, fmtHours: fmtHours,
    timeToMinutes: timeToMinutes, minutesOf: minutesOf, normalizeCode: normalizeCode, round2: round2,
    defaultState: defaultState, clone: clone, load: load, save: save, reset: reset, migrate: migrate,
    findEmployee: findEmployee, findByCard: findByCard, validateEmployee: validateEmployee,
    addEmployee: addEmployee, updateEmployee: updateEmployee, removeEmployee: removeEmployee,
    recordsOfDay: recordsOfDay, lastRecordOfDay: lastRecordOfDay,
    scan: scan, openNewSession: openNewSession,
    shiftHours: shiftHours, discountHours: discountHours, discountDays: discountDays,
    addDiscount: addDiscount, removeDiscount: removeDiscount, discountsOfDay: discountsOfDay,
    discountsInMonth: discountsInMonth, dayDiscount: dayDiscount, discountsForDay: discountsForDay,
    targetOf: targetOf, countEntry: countEntry, countOf: countOf, setCount: setCount, addCount: addCount,
    countSummary: countSummary, countLog: countLog, countMonthStats: countMonthStats,
    daySummary: daySummary, dayRows: dayRows, monthRows: monthRows, weekRows: weekRows, employeeReport: employeeReport,
    lastOperations: lastOperations, shiftOf: shiftOf, shiftMs: shiftMs,
    seedDemoRecords: seedDemoRecords, seedDemoDiscounts: seedDemoDiscounts, seedDemoCounts: seedDemoCounts,
    toCSV: toCSV
  };
});
