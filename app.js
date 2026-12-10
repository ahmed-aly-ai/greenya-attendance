/* حضور — واجهة التطبيق */
(function () {
  'use strict';

  var C = window.HDRCore;
  var state = C.load();
  var view = document.getElementById('view');
  var modalEl = document.getElementById('modal');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  var camera = null;

  var JOBS = ['عامل سير غسيل', 'عامل فرز', 'عامل تعبئة', 'عامل تشوين', 'مشرف خط', 'مشرف وردية', 'أمن', 'إداري'];

  /* ---------- أدوات ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function persist() { C.save(state); }
  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/);
    return parts[0] ? parts[0][0] : '؟';
  }
  function avatar(emp, cls) {
    var inner = emp.photo
      ? '<img src="' + esc(emp.photo) + '" alt="">'
      : esc(initials(emp.name));
    return '<div class="avatar ' + (cls || '') + '">' + inner + '</div>';
  }
  function shiftBadge(emp) {
    var sh = C.shiftOf(state, emp);
    return '<span class="chip">' + esc(sh.label) + '</span>';
  }
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, ms || 2600);
  }
  function openModal(html, onMount) {
    modalEl.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true">' + html + '</div>';
    modalEl.hidden = false;
    if (onMount) onMount(modalEl);
  }
  function closeModal() {
    modalEl.hidden = true;
    modalEl.innerHTML = '';
  }
  modalEl.addEventListener('click', function (e) {
    if (e.target === modalEl) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modalEl.hidden) closeModal();
  });

  function today() { return C.dateKey(new Date()); }
  function todayLong() {
    var names = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var d = new Date();
    return names[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function updateBrand() {
    var parts = String(state.settings.company || '').split('—');
    $('#brandName').textContent = (parts[0] || 'جرينيا').trim();
    $('#brandSub').textContent = 'Greenia · ' + (parts[1] || 'محطة تصدير البطاطا').trim();
    $('#todayLabel').textContent = todayLong();
  }

  /* ---------- التنقل ---------- */
  function route() {
    var h = (location.hash || '#/home').replace(/^#\/?/, '');
    var bits = h.split('/');
    return { name: bits[0] || 'home', param: bits.slice(1).join('/') };
  }

  function go(hash) { location.hash = hash; }

  function setActiveTab(name) {
    var map = { emp: 'employees', card: 'employees', cards: 'employees' };
    var active = map[name] || name;
    $$('#tabs a').forEach(function (a) {
      var r = a.getAttribute('data-route');
      a.classList.toggle('active', r === active);
    });
  }

  function render() {
    var r = route();
    setActiveTab(r.name);
    updateBrand();
    if (r.name === 'employees') view.innerHTML = employeesHtml();
    else if (r.name === 'scan') view.innerHTML = scanHtml();
    else if (r.name === 'inventory') view.innerHTML = inventoryHtml();
    else if (r.name === 'reports') view.innerHTML = reportsHtml();
    else if (r.name === 'settings') view.innerHTML = settingsHtml();
    else if (r.name === 'emp') view.innerHTML = employeeReportHtml(r.param);
    else if (r.name === 'card') view.innerHTML = cardPageHtml(r.param);
    else if (r.name === 'cards') view.innerHTML = allCardsHtml();
    else if (r.name === 'help') view.innerHTML = helpHtml();
    else view.innerHTML = homeHtml();

    if (r.name === 'employees') bindEmployees();
    if (r.name === 'scan') bindScan();
    if (r.name === 'inventory') bindInventory();
    if (r.name === 'reports') bindReports();
    if (r.name === 'settings') bindSettings();
    if (r.name === 'emp') bindEmployeeReport(r.param);
    if (r.name === 'card' || r.name === 'cards') paintCards();
    window.scrollTo(0, 0);
  }

  /* ---------- الرئيسية ---------- */
  function homeHtml() {
    var day = today();
    var rows = C.dayRows(state, day);
    var present = rows.filter(function (x) { return x.status === 'present'; });
    var absent = rows.filter(function (x) { return !x.firstIn; });
    var late = rows.filter(function (x) { return x.lateMinutes > 0; });
    var ops = C.lastOperations(state, 10, day);

    var html = '<div class="page-head"><div><h2>لوحة اليوم</h2><p>' + esc(todayLong()) + ' — ورديتين: صباحية ومسائية</p></div>' +
      '<a class="btn primary" href="#/scan">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 8V5h3"/><path d="M20 8V5h-3"/><path d="M4 16v3h3"/><path d="M20 16v3h-3"/><path d="M3.5 12h17"/></svg>' +
      'سكان كارت</a></div>';

    html += '<div class="demo-note">نسخة تجريبية للعرض — كل الأسماء والأرقام وهمية، ومفيش أي بيانات حقيقية لمحطة جرينيا. <a href="#/help">اختبار الماسح على الجهاز ←</a></div>';
    html += journalHeroHtml();
    html += '<div class="stats">' +
      stat('present', 'حاضرين دلوقتي', present.length) +
      stat('absent', 'غايبين', absent.length) +
      stat('late', 'متأخرين النهاردة', late.length) +
      stat('total', 'عمليات النهاردة', countToday(day)) +
      '</div>';

    html += '<div class="section"><div class="section-title"><h3>حاضرين دلوقتي</h3><span class="hint">' + present.length + ' من ' + rows.length + '</span></div>' +
      '<div class="panel list">' + (present.length ? present.map(function (x) {
        return '<div class="list-item">' + avatar(C.findEmployee(state, x.empId)) +
          '<div class="who"><div class="n">' + esc(x.name) + '</div><div class="s">' + esc(x.job) + ' · ' + esc(x.shiftLabel) + '</div></div>' +
          '<div class="time">' + C.fmtTime(x.firstIn) + (x.lateMinutes > 0 ? ' <span class="badge late">+' + x.lateMinutes + ' د</span>' : '') + '</div></div>';
      }).join('') : '<div class="empty">محدش سجل حضور لحد الآن</div>') + '</div></div>';

    html += '<div class="section"><div class="section-title"><h3>غايبين</h3><span class="hint">لسه مسجلوش حضور</span></div>' +
      '<div class="panel list">' + (absent.length ? absent.map(function (x) {
        var e = C.findEmployee(state, x.empId);
        return '<div class="list-item">' + avatar(e) +
          '<div class="who"><div class="n">' + esc(x.name) + '</div><div class="s">' + esc(x.job) + ' · ' + esc(x.shiftLabel) + '</div></div>' +
          '<span class="badge absent">غايب</span></div>';
      }).join('') : '<div class="empty">كل الموظفين سجلوا حضور</div>') + '</div></div>';

    html += '<div class="section"><div class="section-title"><h3>آخر ١٠ عمليات</h3><a class="hint" href="#/reports">التقارير ←</a></div>' +
      '<div class="panel list">' + (ops.length ? ops.map(function (o) {
        var e = C.findEmployee(state, o.empId);
        return '<div class="list-item">' + (e ? avatar(e) : '<div class="avatar">؟</div>') +
          '<div class="who"><div class="n">' + esc(o.name) + '</div><div class="s">' + esc(o.job) + '</div></div>' +
          '<span class="badge ' + (o.type === 'in' ? 'in' : 'out') + '">' + (o.type === 'in' ? 'حضور' : 'انصراف') + '</span>' +
          '<div class="time">' + C.fmtTime(o.ts) + '</div></div>';
      }).join('') : '<div class="empty">مفيش عمليات مسجلة النهاردة</div>') + '</div></div>';

    return html;
  }

  function countToday(day) {
    return state.records.filter(function (r) { return r.date === day; }).length;
  }

  function stat(kind, label, value) {
    return '<div class="stat ' + kind + '"><div class="label">' + esc(label) + '</div><div class="value" dir="ltr">' + value + '</div></div>';
  }

  /* ---------- الجرد اليومي ---------- */

  function bar(pct, cls) {
    return '<div class="bar ' + (cls || '') + '"><span style="width:' + Math.max(0, Math.min(100, pct)) + '%"></span></div>';
  }

  function journalHeroHtml() {
    var day = today();
    var s = C.countSummary(state, day);
    var log = C.countLog(state, 7, day);
    var yest = log[1] || { value: 0 };
    var trend = s.value - (Number(yest.value) || 0);
    return '<a class="hero" href="#/inventory">' +
      '<div class="hero-head">' +
        '<div class="hero-kicker"><span class="dotgold"></span>جرد اليوم</div>' +
        '<span class="hero-link">التفاصيل والسجل ←</span>' +
      '</div>' +
      '<div class="hero-body">' +
        '<div class="hero-value" dir="ltr">' + s.value + '</div>' +
        '<div class="hero-meta">' +
          '<div class="hero-target">الهدف اليومي <b dir="ltr">' + s.target + '</b></div>' +
          '<div class="hero-diff ' + (s.done ? 'up' : 'down') + '">' +
            (s.done ? 'زيادة <b dir="ltr">+' + s.diff + '</b>' : 'ناقص <b dir="ltr">' + s.remaining + '</b>') +
          '</div>' +
          '<div class="hero-trend">' + (trend >= 0 ? '↑' : '↓') + ' <span dir="ltr">' + Math.abs(trend) + '</span> عن أمس</div>' +
        '</div>' +
      '</div>' +
      bar(s.pct, s.done ? 'ok' : '') +
      '<div class="hero-foot"><span>' + s.pct + '% من الهدف</span><span class="hero-cta">+ سجّل الجرد</span></div>' +
      '</a>';
  }

  function inventoryHtml() {
    var day = today();
    var s = C.countSummary(state, day);
    var month = C.monthKey(new Date());
    var ms = C.countMonthStats(state, month);
    var log = C.countLog(state, 14, day);
    var html = '<div class="page-head"><div><h2>الجرد اليومي</h2><p>هدف اليوم <b dir="ltr">' + s.target + '</b> — عدّاد الإنتاج والجرد لكل يوم</p></div>' +
      '<a class="btn" href="#/settings">تعديل الهدف</a></div>';

    html += '<div class="panel inv-hero">' +
      '<div class="inv-top">' +
        '<div>' +
          '<div class="inv-label">جرد النهاردة — ' + esc(todayLong()) + '</div>' +
          '<div class="inv-value" dir="ltr" id="invValue">' + s.value + '</div>' +
          '<div class="inv-sub">من هدف <b dir="ltr">' + s.target + '</b> · ' +
            (s.done ? '<span class="badge ok">الهدف اتحقق +' + s.diff + '</span>' : '<span class="badge late">ناقص ' + s.remaining + '</span>') +
          '</div>' +
        '</div>' +
        '<div class="inv-ring" style="--pct:' + s.pct + '"><span>' + s.pct + '%</span></div>' +
      '</div>' +
      bar(s.pct, s.done ? 'ok' : '') +
      '<div class="inv-actions">' +
        '<button class="btn primary" data-add="10">+ ١٠</button>' +
        '<button class="btn" data-add="5">+ ٥</button>' +
        '<button class="btn" data-add="1">+ ١</button>' +
        '<button class="btn" data-add="-1">− ١</button>' +
        '<span class="spacer"></span>' +
        '<button class="btn" id="invSetBtn">تحديد الرقم</button>' +
      '</div>' +
      '</div>';

    html += '<div class="stats" style="margin-top:14px">' +
      stat('present', 'الهدف اليومي', s.target) +
      stat('total', 'جرد النهاردة', s.value) +
      stat('late', 'الفرق عن الهدف', (s.diff >= 0 ? '+' : '−') + Math.abs(s.diff)) +
      stat('absent', 'متوسط الشهر', ms.avg) +
      '</div>';

    html += '<div class="section"><div class="section-title"><h3>آخر ١٤ يوم</h3><span class="hint">' + ms.days + ' يوم مسجل الشهر ده · ' + ms.hitDays + ' يوم فوق الهدف</span></div>' +
      '<div class="panel list inv-log">' + log.map(function (r) {
        var cls = !r.hasData ? 'none' : (r.done ? 'ok' : 'short');
        return '<div class="inv-row ' + cls + '">' +
          '<div class="inv-day"><b>' + esc(r.weekday) + '</b><span>' + esc(r.day.slice(5)) + '</span></div>' +
          '<div class="inv-bar">' + bar(r.pct, r.done ? 'ok' : '') + '</div>' +
          '<div class="inv-num" dir="ltr">' + (r.hasData ? r.value : '—') + '</div>' +
          '<div class="inv-diff" dir="ltr">' + (r.hasData ? ((r.diff >= 0 ? '+' : '') + r.diff) : '') + '</div>' +
          '</div>';
      }).join('') + '</div></div>';
    return html;
  }

  function bindInventory() {
    $$('[data-add]').forEach(function (b) {
      b.onclick = function () {
        var delta = parseInt(b.getAttribute('data-add'), 10) || 0;
        C.addCount(state, today(), delta);
        persist(); render();
        toast('جرد النهاردة: ' + C.countOf(state, today()));
      };
    });
    var setBtn = $('#invSetBtn');
    if (setBtn) setBtn.onclick = function () {
      var cur = C.countOf(state, today());
      openModal('<div class="modal-head"><h3>تحديد جرد النهاردة</h3><button class="icon-btn" id="mClose">✕</button></div>' +
        '<div class="modal-body"><div class="field"><label>الرقم</label>' +
        '<input id="fCount" type="number" inputmode="numeric" min="0" step="1" value="' + cur + '" style="font-size:22px;text-align:center;font-weight:700" dir="ltr">' +
        '<div class="help">الهدف اليومي ' + C.targetOf(state) + ' — تعدّله من الإعدادات</div></div></div>' +
        '<div class="modal-foot"><button class="btn primary" id="mSaveCount">حفظ</button><button class="btn" id="mCancel">إلغاء</button></div>',
        function () {
          $('#mClose').onclick = closeModal;
          $('#mCancel').onclick = closeModal;
          $('#fCount').focus(); $('#fCount').select();
          $('#mSaveCount').onclick = function () {
            C.setCount(state, today(), $('#fCount').value);
            persist(); closeModal(); render(); toast('تم تحديث الجرد');
          };
        });
    };
  }

  /* ---------- الموظفين ---------- */
  var empQuery = '';

  function employeesHtml() {
    var list = state.employees.filter(function (e) {
      if (!empQuery) return true;
      var q = empQuery.trim().toLowerCase();
      return (e.name + ' ' + e.job + ' ' + e.card + ' ' + (e.phone || '')).toLowerCase().indexOf(q) >= 0;
    });
    var html = '<div class="page-head"><div><h2>الموظفين</h2><p>' + state.employees.length + ' موظف — كل واحد له كارت بسكان</p></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" id="printAll">طباعة كل الكروت</button>' +
      '<button class="btn primary" id="addEmp">+ موظف جديد</button></div></div>';

    html += '<div class="field" style="margin-bottom:14px"><input id="empSearch" type="search" placeholder="ابحث بالاسم أو رقم الكارت أو الوظيفة" value="' + esc(empQuery) + '"></div>';

    html += '<div class="panel list">' + (list.length ? list.map(function (e) {
      return '<div class="list-item">' + avatar(e) +
        '<a class="who" href="#/emp/' + esc(e.id) + '"><div class="n">' + esc(e.name) + '</div>' +
        '<div class="s">' + esc(e.job) + ' · ' + esc(C.shiftOf(state, e).label) + '</div></a>' +
        '<span class="chip">' + esc(e.card) + '</span>' +
        '<button class="icon-btn" data-report="' + e.id + '" title="تقرير الموظف">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V4"/><path d="M4 20h16"/><rect x="7" y="12" width="3" height="5"/><rect x="12.5" y="8.5" width="3" height="8.5"/></svg></button>' +
        '<button class="icon-btn" data-card="' + e.id + '" title="الكارت">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h4"/></svg></button>' +
        '<button class="icon-btn" data-edit="' + e.id + '" title="تعديل">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4l10-10-4-4L4 16v4z"/><path d="M13.5 6.5 17.5 10.5"/></svg></button>' +
        '<button class="icon-btn danger" data-del="' + e.id + '" title="حذف">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/></svg></button>' +
        '</div>';
    }).join('') : '<div class="empty">مفيش نتائج</div>') + '</div>';
    return html;
  }

  function bindEmployees() {
    $('#addEmp').onclick = function () { employeeForm(null); };
    $('#printAll').onclick = function () { go('#/cards'); };
    var s = $('#empSearch');
    if (s) s.oninput = function () { empQuery = s.value; var pos = s.selectionStart; view.innerHTML = employeesHtml(); bindEmployees(); var n = $('#empSearch'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('[data-edit]').forEach(function (b) { b.onclick = function () { employeeForm(b.getAttribute('data-edit')); }; });
    $$('[data-report]').forEach(function (b) { b.onclick = function () { go('#/emp/' + b.getAttribute('data-report')); }; });
    $$('[data-card]').forEach(function (b) { b.onclick = function () { go('#/card/' + b.getAttribute('data-card')); }; });
    $$('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var e = C.findEmployee(state, b.getAttribute('data-del'));
        if (!e) return;
        if (confirm('تحذف ' + e.name + ' وكل سجلات حضوره؟')) {
          C.removeEmployee(state, e.id);
          persist(); render(); toast('تم حذف الموظف');
        }
      };
    });
  }

  function employeeForm(id) {
    var emp = id ? C.findEmployee(state, id) : null;
    var d = emp || { name: '', job: '', card: '', phone: '', shift: 'morning', photo: '' };
    var html = '<div class="modal-head"><h3>' + (emp ? 'تعديل بيانات الموظف' : 'موظف جديد') + '</h3>' +
      '<button class="icon-btn" id="mClose" aria-label="إغلاق">✕</button></div>' +
      '<div class="modal-body">' +
      '<div class="field"><label>اسم الموظف</label><input id="fName" value="' + esc(d.name) + '" placeholder="مثال: أحمد علي حسين"></div>' +
      '<div class="field-row">' +
      '<div class="field"><label>الوظيفة</label><input id="fJob" list="jobsList" value="' + esc(d.job) + '" placeholder="عامل فرز"><datalist id="jobsList">' +
      JOBS.map(function (j) { return '<option value="' + esc(j) + '">'; }).join('') + '</datalist></div>' +
      '<div class="field"><label>الوردية</label><select id="fShift"><option value="morning"' + (d.shift !== 'evening' ? ' selected' : '') + '>صباحية</option><option value="evening"' + (d.shift === 'evening' ? ' selected' : '') + '>مسائية</option></select></div>' +
      '</div>' +
      '<div class="field-row">' +
      '<div class="field"><label>رقم الكارت</label><input id="fCard" value="' + esc(d.card) + '" placeholder="AH-0117" style="direction:ltr"><div class="help">نفس الكود المكتوب على الكارت والـ QR</div></div>' +
      '<div class="field"><label>رقم الموبايل</label><input id="fPhone" value="' + esc(d.phone) + '" inputmode="tel" placeholder="01xxxxxxxxx"></div>' +
      '</div>' +
      '<div class="field"><label>صورة الموظف (اختياري)</label><input id="fPhoto" type="file" accept="image/*"><div class="help">بتظهر في الكارت المطبوع</div></div>' +
      '</div><div class="modal-foot"><button class="btn primary" id="mSave">حفظ</button><button class="btn" id="mCancel">إلغاء</button><span class="spacer"></span>' +
      (emp ? '<button class="btn danger" id="mDelete">حذف</button>' : '') + '</div>';
    openModal(html, function () {
      $('#mClose').onclick = closeModal;
      $('#mCancel').onclick = closeModal;
      $('#fName').focus();
      var photoData = d.photo || '';
      $('#fPhoto').onchange = function (ev) {
        var f = ev.target.files[0];
        if (!f) return;
        shrinkPhoto(f, function (data) { photoData = data; toast('تم تجهيز الصورة'); });
      };
      $('#mSave').onclick = function () {
        var data = {
          name: $('#fName').value, job: $('#fJob').value, card: $('#fCard').value,
          phone: $('#fPhone').value, shift: $('#fShift').value, photo: photoData
        };
        var res = emp ? C.updateEmployee(state, emp.id, data) : C.addEmployee(state, data);
        if (res.error) { toast(res.error); return; }
        persist(); closeModal(); render(); toast(emp ? 'تم تحديث البيانات' : 'تمت إضافة الموظف');
      };
      if (emp) $('#mDelete').onclick = function () {
        if (confirm('تحذف ' + emp.name + ' وكل سجلات حضوره؟')) {
          C.removeEmployee(state, emp.id); persist(); closeModal(); render(); toast('تم حذف الموظف');
        }
      };
    });
  }

  function shrinkPhoto(file, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var size = 320;
        var cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        var ctx = cv.getContext('2d');
        var side = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
        cb(cv.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---------- الكارت ---------- */
  function cardHtml(emp) {
    var sh = C.shiftOf(state, emp);
    var company = state.settings.company || 'جرينيا — محطة تصدير البطاطا';
    return '<div class="emp-card" data-card-id="' + esc(emp.id) + '">' +
      '<div class="ec-media">' +
      '<div class="ec-photo">' + (emp.photo ? '<img src="' + esc(emp.photo) + '" alt="">' : esc(initials(emp.name))) + '</div>' +
      '<div class="ec-qr"><div class="ec-qr-code" data-code="' + esc(emp.card) + '"></div><svg class="ec-barcode" data-barcode="' + esc(emp.card) + '"></svg></div>' +
      '</div>' +
      '<div class="ec-info">' +
      '<div class="ec-kicker"><span class="dotgold"></span> كارت موظف</div>' +
      '<div class="ec-name">' + esc(emp.name) + '</div>' +
      '<div class="ec-job">' + esc(emp.job || '—') + ' · ' + esc(sh.label) + '</div>' +
      '<div class="ec-rule"></div>' +
      '<div class="ec-code">' + esc(emp.card) + '</div>' +
      '<div class="ec-foot"><b>' + esc(company) + '</b><br>امسح الكود بكاميرا الموبايل عشان تسجل حضورك وانصرافك.</div>' +
      '</div></div>';
  }

  function paintCards() {
    $$('.ec-qr-code').forEach(function (el) {
      var code = el.getAttribute('data-code');
      el.innerHTML = '';
      try {
        new QRCode(el, { text: code, width: 260, height: 260, correctLevel: QRCode.CorrectLevel.M, colorDark: '#0B1F18', colorLight: '#FFFFFF' });
      } catch (e) {
        el.textContent = code;
      }
    });
    $$('.ec-barcode').forEach(function (el) {
      var code = el.getAttribute('data-barcode');
      try {
        JsBarcode(el, code, { format: 'CODE128', displayValue: false, margin: 0, height: 40, width: 1.2, background: '#ffffff', lineColor: '#0B1F18' });
      } catch (e) {}
    });
  }

  function cardPageHtml(id) {
    var emp = C.findEmployee(state, id);
    if (!emp) return '<div class="empty">الموظف مش موجود</div>';
    return '<div class="page-head no-print"><div><h2>كارت ' + esc(emp.name) + '</h2><p>مقاس بطاقة 85.6 × 54 مم — جاهز للطباعة</p></div>' +
      '<div style="display:flex;gap:8px"><button class="btn" id="backEmp">رجوع</button><button class="btn primary" id="printCard">طباعة الكارت</button></div></div>' +
      '<div class="card-stage">' + cardHtml(emp) +
      '<p class="card-note no-print">الكارت فيه QR Code وباركود Code128 بنفس رقم الكارت. اطبعه على ورق مقوى أو سلّمه لمطبعة، والماسح الضوئي بيقرا الباركود، وكاميرا الموبايل بتقرا الـ QR.</p></div>';
  }

  function allCardsHtml() {
    return '<div class="page-head no-print"><div><h2>كل الكروت</h2><p>' + state.employees.length + ' كارت جاهز للطباعة</p></div>' +
      '<div style="display:flex;gap:8px"><button class="btn" id="backEmp2">رجوع</button><button class="btn primary" id="printAllCards">طباعة</button></div></div>' +
      '<div class="cards-grid">' + state.employees.map(cardHtml).join('') + '</div>';
  }

  /* ---------- شاشة السكان ---------- */
  var lastScanHtml = '';
  var keyTimes = [];

  function scanHtml() {
    var ops = C.lastOperations(state, 6, today());
    return '<div class="scan-wrap">' +
      '<div class="scan-box">' +
      '<div class="scan-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8V5h3"/><path d="M20 8V5h-3"/><path d="M4 16v3h3"/><path d="M20 16v3h-3"/><path d="M3.5 11.5h17"/><path d="M6.5 11.5v1.5"/><path d="M10 11.5v1.5"/><path d="M13.5 11.5v1.5"/><path d="M17 11.5v1.5"/></svg></div>' +
      '<h2>سكان كارت الموظف</h2>' +
      '<p class="sub">مرّر الكارت على مكنة السكان (USB) — أو اكتب رقم الكارت ودوس Enter</p>' +
      '<form id="scanForm" autocomplete="off" novalidate>' +
      '<input id="scanInput" class="scan-input" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="رقم الكارت يظهر هنا تلقائيًا">' +
      '</form>' +
      '<div class="scan-tools">' +
      '<button class="btn primary" id="camBtn" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg>سكان بالموبايل</button>' +
      '<button class="btn" id="clearBtn" type="button">تفريغ الحقل</button>' +
      '</div>' +
      '<div class="scan-state"><span class="dot"></span><span id="scanStateText">الحقل جاهز — بيستقبل الكود من الماسح في أي وقت</span></div>' +
      '</div>' +
      '<div class="result idle" id="scanResult"><div class="rlabel">جاهز للسكان</div><div class="rname">مرّر الكارت على الماسح</div></div>' +
      '<div class="section"><div class="section-title"><h3>آخر عمليات النهاردة</h3><span class="hint">' + countToday(today()) + ' عملية' + '</span></div>' +
      '<div class="panel list" id="scanHistory">' + scanHistoryHtml(ops) + '</div></div>' +
      '<div class="modal" id="camBox" hidden><div class="modal-card" style="max-width:420px">' +
      '<div class="modal-head"><h3>سكان بكاميرا الموبايل</h3><button class="icon-btn" id="camClose">✕</button></div>' +
      '<div class="modal-body"><div id="camReader" style="width:100%;border-radius:12px;overflow:hidden"></div>' +
      '<p class="card-note" style="text-align:right;margin:8px 0 0">وجّه الكاميرا ناحية الـ QR اللي على الكارت.</p></div></div></div>' +
      '</div>';
  }

  function scanHistoryHtml(ops) {
    if (!ops.length) return '<div class="empty">مفيش عمليات مسجلة النهاردة</div>';
    return ops.map(function (o) {
      var e = C.findEmployee(state, o.empId);
      return '<div class="list-item">' + (e ? avatar(e) : '<div class="avatar">؟</div>') +
        '<div class="who"><div class="n">' + esc(o.name) + '</div><div class="s">' + esc(o.job) + '</div></div>' +
        '<span class="badge ' + (o.type === 'in' ? 'in' : 'out') + '">' + (o.type === 'in' ? 'حضور' : 'انصراف') + '</span>' +
        '<div class="time">' + C.fmtTime(o.ts) + '</div></div>';
    }).join('');
  }

  function bindScan() {
    var input = $('#scanInput');
    var form = $('#scanForm');
    if (!input) return;
    input.focus();
    form.addEventListener('submit', function (ev) { ev.preventDefault(); submitScan(); });
    input.addEventListener('keydown', function (ev) {
      if (ev.key && ev.key.length === 1) noteKey();
    });
    input.addEventListener('blur', function () {
      setTimeout(function () {
        if (route().name !== 'scan') return;
        if (!modalEl.hidden) return;
        if ($('#camBox') && !$('#camBox').hidden) return;
        if ($('#scanInput')) $('#scanInput').focus();
      }, 120);
    });
    $('#clearBtn').onclick = function () { input.value = ''; input.focus(); };
    $('#camBtn').onclick = openCamera;
    $('#camClose').onclick = function () { stopCamera(); };
    document.addEventListener('keydown', docKeyHandler);
  }

  function noteKey() {
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (keyTimes.length) {
      var gap = now - keyTimes[keyTimes.length - 1];
      if (gap > 100) keyTimes = [];   // بداية كود جديد
    }
    keyTimes.push(now);
    if (keyTimes.length > 40) keyTimes.shift();
  }

  function isScannerSpeed() {
    if (keyTimes.length < 4) return false;
    var gaps = [];
    for (var i = 1; i < keyTimes.length; i++) gaps.push(keyTimes[i] - keyTimes[i - 1]);
    gaps.sort(function (a, b) { return a - b; });
    var median = gaps[Math.floor(gaps.length / 2)];
    return median < 100;
  }

  function docKeyHandler(ev) {
    if (route().name !== 'scan') return;
    if (!modalEl.hidden) return;
    var tag = (ev.target && ev.target.tagName || '').toLowerCase();
    var inField = tag === 'input' || tag === 'textarea' || tag === 'select';
    if (inField || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Enter') {
      var inp = $('#scanInput');
      if (inp) { ev.preventDefault(); submitScan(); }
      return;
    }
    if (ev.key && ev.key.length === 1) {
      var input = $('#scanInput');
      if (!input) return;
      ev.preventDefault();
      input.focus();
      noteKey();
      input.value += ev.key;
    }
  }

  function submitScan() {
    var input = $('#scanInput');
    if (!input) return;
    var code = C.normalizeCode(input.value);
    if (!code || code.length < 2) { input.value = ''; return; }
    var fast = isScannerSpeed();
    keyTimes = [];
    input.value = '';
    input.focus();
    handleScan(code, fast);
  }

  function handleScan(code, fast) {
    var res = C.scan(state, code, new Date());
    if (res.status === 'unknown') {
      persist();
      showResult('unknown', 'كارت غير معروف', 'الكود ' + code + ' مش مسجل لأي موظف', '');
      beep('error'); vibrate([40, 60, 40, 60, 40]);
      return;
    }
    if (res.status === 'in') {
      persist();
      showResult('in', res.employee.name, 'حضور', C.fmtTime(res.record.ts), res.employee, 'تم تسجيل الحضور');
      beep('in'); vibrate([90, 60, 90]);
      refreshScanHistory();
      return;
    }
    if (res.status === 'out') {
      persist();
      showResult('out', res.employee.name, 'انصراف', C.fmtTime(res.record.ts), res.employee, 'مدة العمل: ' + C.fmtHours(res.minutes * 60000));
      beep('out'); vibrate([70, 40, 70]);
      refreshScanHistory();
      return;
    }
    // سكان تالت — نسأل
    beep('error'); vibrate([30, 50, 30]);
    openModal(
      '<div class="modal-head"><h3>الموظف مسجل حضور وانصراف النهاردة</h3><button class="icon-btn" id="cClose">✕</button></div>' +
      '<div class="modal-body"><p style="margin:0 0 6px"><b>' + esc(res.employee.name) + '</b> — ' + esc(res.employee.job) + '</p>' +
      '<p style="margin:0;color:var(--muted);font-size:13px">آخر عملية: ' + (res.last.type === 'out' ? 'انصراف' : 'حضور') + ' الساعة ' + C.fmtTime(res.last.ts) + '. تحب تفتح فتحة جديدة ولا تتجاهل السكان؟</p></div>' +
      '<div class="modal-foot"><button class="btn primary" id="newSession">فتحة جديدة</button><button class="btn" id="ignoreScan">تجاهل</button></div>',
      function () {
        $('#cClose').onclick = closeModal;
        $('#ignoreScan').onclick = function () { closeModal(); toast('تم تجاهل السكان'); focusScan(); };
        $('#newSession').onclick = function () {
          var r = C.openNewSession(state, res.employee.id, new Date());
          persist(); closeModal();
          if (r) showResult('in', r.employee.name, 'حضور (فتحة جديدة)', C.fmtTime(r.record.ts), r.employee, 'فتحة جديدة في نفس اليوم');
          refreshScanHistory(); focusScan();
        };
      }
    );
    void fast;
  }

  function focusScan() {
    setTimeout(function () { if ($('#scanInput')) $('#scanInput').focus(); }, 60);
  }

  function showResult(kind, name, label, time, emp, extra) {
    var box = $('#scanResult');
    if (!box) return;
    var badgeClass = kind === 'in' ? 'in' : kind === 'out' ? 'out' : 'absent';
    box.className = 'result ' + kind + ' pulse';
    box.innerHTML = (emp ? '<div style="display:flex;justify-content:center;margin-bottom:6px">' + avatar(emp) + '</div>' : '') +
      '<div class="rlabel">' + (kind === 'unknown' ? 'تحذير' : 'تم التسجيل') + '</div>' +
      '<div class="rname">' + esc(name) + '</div>' +
      (label ? '<span class="badge ' + badgeClass + ' rbadge">' + esc(label) + '</span>' : '') +
      (time ? '<div class="rtime">' + esc(time) + (extra ? ' · ' + esc(extra) : '') + '</div>' : (extra ? '<div class="rtime">' + esc(extra) + '</div>' : ''));
    clearTimeout(showResult.timer);
    showResult.timer = setTimeout(function () {
      if ($('#scanResult')) {
        $('#scanResult').className = 'result idle';
        $('#scanResult').innerHTML = '<div class="rlabel">جاهز للسكان</div><div class="rname">مرّر الكارت على الماسح</div>';
      }
    }, 9000);
  }

  function refreshScanHistory() {
    var el = $('#scanHistory');
    if (el) el.innerHTML = scanHistoryHtml(C.lastOperations(state, 6, today()));
    var cnt = $('#scanCount');
    if (cnt) cnt.textContent = countToday(today()) + ' عملية';
  }

  /* صوت واهتزاز */
  var actx = null;
  function beep(kind) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = actx || new AC();
      var seq = kind === 'in' ? [[740, 0.08], [1180, 0.11]] : kind === 'out' ? [[620, 0.10], [420, 0.13]] : [[240, 0.14], [180, 0.18]];
      var t = actx.currentTime;
      seq.forEach(function (s) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.type = 'sine'; o.frequency.value = s[0];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + s[1]);
        o.connect(g); g.connect(actx.destination);
        o.start(t); o.stop(t + s[1] + 0.02);
        t += s[1];
      });
    } catch (e) {}
  }
  function vibrate(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} }

  /* كاميرا الموبايل */
  function openCamera() {
    var box = $('#camBox');
    if (!box) return;
    box.hidden = false;
    if (typeof Html5Qrcode === 'undefined') { toast('مكتبة الكاميرا مش محمّلة'); box.hidden = true; return; }
    camera = new Html5Qrcode('camReader');
    camera.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 } },
      function (text) { var t = text; stopCamera(); handleScan(C.normalizeCode(t), false); focusScan(); },
      function () {}
    ).catch(function (err) {
      toast('مش قادر أفتح الكاميرا. لازم إذن الكاميرا واتصال HTTPS');
      box.hidden = true;
      void err;
    });
  }
  function stopCamera() {
    var box = $('#camBox');
    if (camera) {
      var c = camera; camera = null;
      try { c.stop().then(function () { try { c.clear(); } catch (e) {} }).catch(function () {}); } catch (e) {}
    }
    if (box) box.hidden = true;
  }

  /* ---------- الخصومات ---------- */
  function kindLabel(kind) {
    var k = C.DISCOUNT_KINDS[kind];
    return k ? k.short : String(kind || '');
  }

  function discountChips(items) {
    if (!items || !items.length) return '';
    return items.map(function (d) {
      return '<span class="chip disc" title="' + esc(d.note || '') + '">' + esc(kindLabel(d.kind)) + '</span>';
    }).join(' ');
  }

  function openDiscountModal(empId, day) {
    var emp = C.findEmployee(state, empId);
    if (!emp) return;
    var items = C.discountsOfDay(state, emp.id, day);
    var shHours = C.shiftHours(state, emp);
    var totalH = 0, totalD = 0;
    items.forEach(function (d) { totalH += Number(d.hours) || 0; totalD += Number(d.days) || 0; });

    function kindBtn(kind) {
      var k = C.DISCOUNT_KINDS[kind];
      var h = C.discountHours(state, emp, kind);
      var d = C.discountDays(state, emp, kind);
      return '<button class="disc-btn" data-kind="' + kind + '">' +
        '<span class="db-label">' + esc(k.label) + '</span>' +
        '<span class="db-val" dir="ltr">' + C.round2(h) + ' ساعة</span>' +
        '<span class="db-sub" dir="ltr">' + C.round2(d) + ' يوم</span></button>';
    }

    function listHtml() {
      if (!items.length) return '<div class="empty" style="padding:10px">مفيش خصومات على اليوم ده</div>';
      return '<div class="panel list">' + items.map(function (d) {
        return '<div class="list-item"><div class="who"><div class="n">' + esc(kindLabel(d.kind)) +
          ' <span class="muted-sm" dir="ltr">' + C.round2(d.hours || 0) + ' ساعة</span></div>' +
          '<div class="s">' + esc(d.note || 'بدون ملاحظة') + '</div></div>' +
          '<button class="icon-btn danger" data-del-disc="' + esc(d.id) + '" title="حذف الخصم">✕</button></div>';
      }).join('') + '</div>';
    }

    openModal(
      '<div class="modal-head"><h3>خصم — ' + esc(emp.name) + '</h3><button class="icon-btn" id="mClose">✕</button></div>' +
      '<div class="modal-body">' +
        '<p class="modal-sub">' + esc(day) + ' · وردية ' + C.round2(shHours) + ' ساعة</p>' +
        '<div class="disc-grid">' + ['half_day', 'hour', 'half_hour'].map(kindBtn).join('') + '</div>' +
        '<div class="field" style="margin-top:12px"><label>ملاحظة (اختياري)</label>' +
        '<input id="fDiscNote" placeholder="سبب الخصم"></div>' +
        '<div class="section-title" style="margin:14px 0 8px"><h3 style="font-size:14px">خصومات اليوم</h3>' +
        '<span class="hint" dir="ltr">' + C.round2(totalH) + ' ساعة · ' + C.round2(totalD) + ' يوم</span></div>' +
        '<div id="discList">' + listHtml() + '</div>' +
      '</div>' +
      '<div class="modal-foot"><button class="btn" id="mDone">تم</button></div>',
      function () {
        $('#mClose').onclick = closeModal;
        $('#mDone').onclick = function () { closeModal(); render(); };
        $$('[data-kind]').forEach(function (b) {
          b.onclick = function () {
            var note = $('#fDiscNote') ? $('#fDiscNote').value : '';
            C.addDiscount(state, { empId: emp.id, date: day, kind: b.getAttribute('data-kind'), note: note });
            persist();
            toast('تم تسجيل ' + kindLabel(b.getAttribute('data-kind')));
            openDiscountModal(emp.id, day);
          };
        });
        $$('[data-del-disc]').forEach(function (b) {
          b.onclick = function () {
            C.removeDiscount(state, b.getAttribute('data-del-disc'));
            persist(); toast('تم حذف الخصم'); openDiscountModal(emp.id, day);
          };
        });
      }
    );
  }

  /* ---------- التقارير ---------- */
  var repMode = 'day';
  var repDate = C.dateKey(new Date());
  var repMonth = C.monthKey(new Date());

  function reportsHtml() {
    var html = '<div class="page-head"><div><h2>التقارير</h2><p>حضور اليوم، التأخير، الانصراف، وساعات كل عامل</p></div>' +
      '<button class="btn primary" id="csvBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>تصدير CSV</button></div>';

    html += '<div class="filters">' +
      '<div class="seg" id="repSeg">' +
      '<button data-mode="day" class="' + (repMode === 'day' ? 'active' : '') + '">يوم</button>' +
      '<button data-mode="month" class="' + (repMode === 'month' ? 'active' : '') + '">شهر</button>' +
      '<button data-mode="week" class="' + (repMode === 'week' ? 'active' : '') + '">آخر ٧ أيام</button>' +
      '</div>';
    if (repMode === 'day') html += '<input type="date" id="repDate" value="' + repDate + '">';
    if (repMode === 'month') html += '<input type="month" id="repMonth" value="' + repMonth + '">';
    html += '</div>';

    if (repMode === 'day') html += dayReportHtml();
    else if (repMode === 'month') html += monthReportHtml();
    else html += weekReportHtml();
    return html;
  }

  function dayReportHtml() {
    var rows = C.dayRows(state, repDate);
    var present = rows.filter(function (r) { return !!r.firstIn; });
    var absent = rows.filter(function (r) { return !r.firstIn; });
    var late = rows.filter(function (r) { return r.lateMinutes > 0; });
    var totalMs = rows.reduce(function (a, r) { return a + r.totalMs; }, 0);
    var discHours = rows.reduce(function (a, r) { return a + (r.discountHours || 0); }, 0);
    var discDays = rows.reduce(function (a, r) { return a + (r.discountDays || 0); }, 0);
    var netMs = rows.reduce(function (a, r) { return a + (r.netMs == null ? r.totalMs : r.netMs); }, 0);

    var html = '<div class="stats" style="margin-bottom:12px">' +
      stat('present', 'حضروا', present.length) +
      stat('absent', 'غايبين', absent.length) +
      stat('late', 'متأخرين', late.length) +
      stat('total', 'مجموع ساعات العمل', C.fmtHours(totalMs)) + '</div>';

    html += '<div class="summary-strip">' +
      '<div class="ss-item"><span class="k">إجمالي الخصم</span><span class="v" dir="ltr">' + C.round2(discHours) + '</span><span class="u">ساعة</span>' +
        '<span class="v alt" dir="ltr">' + C.round2(discDays) + '</span><span class="u">يوم</span></div>' +
      '<div class="ss-item"><span class="k">الصافي بعد الخصم</span><span class="v" dir="ltr">' + C.fmtHours(netMs) + '</span></div>' +
      '</div>';

    html += '<div class="day-cards">' + rows.map(function (r) {
      var e = C.findEmployee(state, r.empId);
      var badge = r.status === 'present' ? '<span class="badge in">حاضر</span>' :
        r.status === 'left' ? '<span class="badge out">انصرف</span>' : '<span class="badge absent">غايب</span>';
      return '<div class="dcard"><div class="top">' + (e ? avatar(e) : '') +
        '<div style="flex:1;min-width:0"><div class="nm">' + esc(r.name) + '</div>' +
        '<div class="sub">' + esc(r.job) + ' · ' + (r.shift === 'evening' ? 'مسائية' : 'صباحية') + ' <span dir="ltr">' + esc(r.shiftStart) + '–' + esc(r.shiftEnd) + '</span></div></div>' + badge + '</div>' +
        '<div class="grid">' +
        '<div class="cell"><div class="k">حضور</div><div class="v">' + C.fmtTime(r.firstIn) + '</div></div>' +
        '<div class="cell"><div class="k">انصراف</div><div class="v">' + C.fmtTime(r.lastOut) + '</div></div>' +
        '<div class="cell"><div class="k">ساعات العمل</div><div class="v">' + (r.totalMs ? C.fmtHours(r.totalMs) : '—') + '</div></div>' +
        '<div class="cell"><div class="k">تأخير</div><div class="v">' + (r.lateMinutes > 0 ? '<span class="late-v">' + r.lateMinutes + '</span>' : '—') + '</div></div>' +
        '</div>' +
        '<div class="dcard-foot">' + (r.discountCount ? '<span class="disc-total">خصم <b dir="ltr">' + C.round2(r.discountHours) + '</b> ساعة</span>' + discountChips(r.discountItems) : '<span class="muted-sm">مفيش خصم</span>') +
        '<button class="btn sm" data-disc="' + esc(r.empId) + '">' + (r.discountCount ? 'تعديل الخصم' : '+ خصم') + '</button></div>' +
        '</div>';
    }).join('') + '</div>';

    html += '<div class="table-wrap day-table-wrap"><table class="day-table"><thead><tr>' +
      '<th>الموظف</th><th class="num">حضور</th><th class="num">انصراف</th>' +
      '<th class="num">ساعات العمل</th><th class="num">تأخير</th><th>خصم</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>';
    html += rows.map(function (r) {
      var e = C.findEmployee(state, r.empId);
      var badge = r.status === 'present' ? '<span class="badge in">حاضر</span>' :
        r.status === 'left' ? '<span class="badge out">انصرف</span>' : '<span class="badge absent">غايب</span>';
      return '<tr><td><div class="emp-cell">' + (e ? avatar(e) : '') + '<div><div class="nm">' + esc(r.name) + '</div>' +
        '<div class="sub">' + esc(r.job) + ' · ' + (r.shift === 'evening' ? 'مسائية' : 'صباحية') + ' <span dir="ltr">' + esc(r.shiftStart) + '–' + esc(r.shiftEnd) + '</span> · ' + esc(r.card) + '</div></div></div></td>' +
        '<td class="num">' + C.fmtTime(r.firstIn) + '</td>' +
        '<td class="num">' + C.fmtTime(r.lastOut) + '</td>' +
        '<td class="num">' + (r.totalMs ? C.fmtHours(r.totalMs) : '—') + '</td>' +
        '<td class="num">' + (r.lateMinutes > 0 ? '<span class="badge late">' + r.lateMinutes + ' د</span>' : '—') + '</td>' +
        '<td>' + (r.discountCount ? discountChips(r.discountItems) + ' <span class="muted-sm" dir="ltr">' + C.round2(r.discountHours) + 'h</span>' : '—') + '</td>' +
        '<td>' + badge + '</td>' +
        '<td><button class="icon-btn" data-disc="' + esc(r.empId) + '" title="خصم">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 12h14"/></svg></button></td></tr>';
    }).join('');
    html += '</tbody><tfoot><tr><td colspan="3">الإجمالي</td>' +
      '<td class="num">' + C.fmtHours(totalMs) + '</td>' +
      '<td class="num">' + late.length + ' متأخر</td>' +
      '<td dir="ltr">' + C.round2(discHours) + 'h · ' + C.round2(discDays) + 'd</td>' +
      '<td colspan="2">الصافي ' + C.fmtHours(netMs) + '</td></tr></tfoot></table></div>';
    return html;
  }

  function monthReportHtml() {
    var rows = C.monthRows(state, repMonth);
    var totalDays = rows.reduce(function (a, r) { return a + r.presentDays; }, 0);
    var totalMs = rows.reduce(function (a, r) { return a + r.totalMs; }, 0);
    var lateDays = rows.reduce(function (a, r) { return a + r.lateDays; }, 0);
    var discHours = rows.reduce(function (a, r) { return a + (r.discountHours || 0); }, 0);
    var discDays = rows.reduce(function (a, r) { return a + (r.discountDays || 0); }, 0);

    var html = '<div class="stats" style="margin-bottom:12px">' +
      stat('present', 'أيام حضور (كل الموظفين)', totalDays) +
      stat('total', 'مجموع الساعات', C.fmtHours(totalMs)) +
      stat('late', 'أيام تأخير', lateDays) +
      stat('absent', 'عدد الموظفين', rows.length) + '</div>';

    html += '<div class="summary-strip">' +
      '<div class="ss-item"><span class="k">إجمالي الخصم في الشهر</span><span class="v" dir="ltr">' + C.round2(discHours) + '</span><span class="u">ساعة</span>' +
        '<span class="v alt" dir="ltr">' + C.round2(discDays) + '</span><span class="u">يوم</span></div>' +
      '<div class="ss-item"><span class="k">الصافي بعد الخصم</span><span class="v" dir="ltr">' + C.fmtHours(Math.max(0, totalMs - Math.round(discHours * 3600000))) + '</span></div>' +
      '</div>';

    html += '<div class="table-wrap"><table><thead><tr>' +
      '<th>الموظف</th><th class="num">أيام الحضور</th><th class="num">مجموع الساعات</th>' +
      '<th class="num">خصم (ساعات)</th><th class="num">خصم (أيام)</th>' +
      '<th class="num">أيام التأخير</th><th class="num">متوسط الحضور</th></tr></thead><tbody>';
    html += rows.map(function (r) {
      var e = C.findEmployee(state, r.empId);
      var sh = C.shiftOf(state, e || {});
      return '<tr><td><a class="emp-cell" href="#/emp/' + esc(r.empId) + '">' + (e ? avatar(e) : '') + '<div><div class="nm">' + esc(r.name) + '</div><div class="sub">' + esc(r.job) + ' · ' + (sh.key === 'evening' ? 'مسائية' : 'صباحية') + '</div></div></a></td>' +
        '<td class="num">' + r.presentDays + ' من ' + r.daysInMonth + '</td>' +
        '<td class="num">' + C.fmtHours(r.totalMs) + '</td>' +
        '<td class="num">' + (r.discountHours ? '<span class="badge late">' + C.round2(r.discountHours) + '</span>' : '0') + '</td>' +
        '<td class="num">' + (r.discountDays ? C.round2(r.discountDays) : '0') + '</td>' +
        '<td class="num">' + (r.lateDays ? '<span class="badge late">' + r.lateDays + '</span>' : '0') + '</td>' +
        '<td class="num">' + (r.avgIn == null ? '—' : C.pad(Math.floor(r.avgIn / 60)) + ':' + C.pad(r.avgIn % 60)) + '</td></tr>';
    }).join('');
    html += '</tbody></table></div>';
    return html;
  }

  function weekReportHtml() {
    var rows = C.weekRows(state, repDate);
    var totalMs = rows.reduce(function (a, r) { return a + r.totalMs; }, 0);
    var totalPresent = rows.reduce(function (a, r) { return a + r.present; }, 0);
    var totalLate = rows.reduce(function (a, r) { return a + r.late; }, 0);

    var html = '<div class="stats" style="margin-bottom:16px">' +
      stat('present', 'إجمالي الحضور (٧ أيام)', totalPresent) +
      stat('late', 'مرات التأخير', totalLate) +
      stat('total', 'مجموع الساعات', C.fmtHours(totalMs)) +
      stat('absent', 'أيام في الفترة', rows.length) + '</div>';

    html += '<div class="table-wrap"><table><thead><tr>' +
      '<th>اليوم</th><th class="num">حاضر</th><th class="num">غايب</th><th class="num">متأخر</th><th class="num">مجموع الساعات</th><th></th></tr></thead><tbody>';
    html += rows.map(function (r) {
      var pct = Math.round((r.present / Math.max(1, state.employees.length)) * 100);
      return '<tr><td>' + esc(r.weekday) + ' <span style="color:var(--muted);font-size:12px">' + r.day.slice(5) + '</span></td>' +
        '<td class="num">' + r.present + '</td><td class="num">' + r.absent + '</td>' +
        '<td class="num">' + (r.late ? '<span class="badge late">' + r.late + '</span>' : '0') + '</td>' +
        '<td class="num">' + C.fmtHours(r.totalMs) + '</td>' +
        '<td class="week-bar" style="width:120px"><div style="height:8px;border-radius:6px;background:#EDF1EE;overflow:hidden"><div style="height:100%;width:' + pct + '%;background:var(--green-600)"></div></div></td></tr>';
    }).join('');
    html += '</tbody></table></div>';
    return html;
  }

  function bindReports() {
    $$('#repSeg button').forEach(function (b) {
      b.onclick = function () { repMode = b.getAttribute('data-mode'); render(); };
    });
    var d = $('#repDate');
    if (d) d.onchange = function () { repDate = d.value || C.dateKey(new Date()); render(); };
    var m = $('#repMonth');
    if (m) m.onchange = function () { repMonth = m.value || C.monthKey(new Date()); render(); };
    $('#csvBtn').onclick = exportCsv;
    $$('[data-disc]').forEach(function (b) {
      b.onclick = function () { openDiscountModal(b.getAttribute('data-disc'), repDate); };
    });
  }

  /* ---------- تقرير الموظف ---------- */
  var empMonth = C.monthKey(new Date());

  function employeeReportHtml(id) {
    var rep = C.employeeReport(state, id, empMonth);
    if (!rep) return '<div class="empty">الموظف مش موجود</div>';
    var emp = rep.employee;
    var sh = C.shiftOf(state, emp);

    var html = '<div class="page-head"><div class="emp-head">' + avatar(emp, 'lg') +
      '<div><h2>' + esc(emp.name) + '</h2><p>' + esc(emp.job || '—') + ' · ' + esc(sh.label) +
      ' <span dir="ltr">' + esc(sh.start) + '–' + esc(sh.end) + '</span> · <span dir="ltr">' + esc(emp.card) + '</span></p></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<a class="btn" href="#/employees">رجوع</a>' +
      '<a class="btn" href="#/card/' + esc(emp.id) + '">الكارت</a>' +
      '<button class="btn primary" id="empCsv">تصدير CSV</button></div></div>';

    html += '<div class="filters"><input type="month" id="empMonth" value="' + empMonth + '">' +
      '<button class="btn" id="empAddDisc">+ خصم جديد</button></div>';

    html += '<div class="stats">' +
      stat('present', 'أيام الحضور', rep.presentDays + ' من ' + rep.daysInMonth) +
      stat('total', 'مجموع الساعات', C.fmtHours(rep.totalMs)) +
      stat('late', 'خصم (ساعات)', C.round2(rep.discountHours)) +
      stat('absent', 'خصم (أيام)', C.round2(rep.discountDays)) +
      '</div>';

    html += '<div class="summary-strip">' +
      '<div class="ss-item"><span class="k">الصافي بعد الخصم</span><span class="v" dir="ltr">' + C.fmtHours(rep.netMs) + '</span></div>' +
      '<div class="ss-item"><span class="k">أيام تأخير</span><span class="v">' + rep.lateDays + '</span></div>' +
      '<div class="ss-item"><span class="k">وردية</span><span class="v" dir="ltr">' + C.round2(rep.shiftHours) + 'h</span></div>' +
      '</div>';

    html += '<div class="section"><div class="section-title"><h3>الخصومات</h3><span class="hint">' + rep.discounts.length + ' خصم في الشهر</span></div>' +
      '<div class="panel list">' + (rep.discounts.length ? rep.discounts.map(function (d) {
        return '<div class="list-item"><div class="disc-icon">−</div>' +
          '<div class="who"><div class="n">' + esc(kindLabel(d.kind)) + ' <span class="muted-sm" dir="ltr">' + C.round2(d.hours || 0) + ' ساعة · ' + C.round2(d.days || 0) + ' يوم</span></div>' +
          '<div class="s">' + esc(d.date) + (d.note ? ' · ' + esc(d.note) : '') + '</div></div>' +
          '<button class="icon-btn danger" data-del-disc="' + esc(d.id) + '" title="حذف">✕</button></div>';
      }).join('') : '<div class="empty">مفيش خصومات على الموظف في الشهر ده</div>') + '</div></div>';

    html += '<div class="section"><div class="section-title"><h3>أيام الشهر</h3><span class="hint">أيام الحضور أو الخصم</span></div>' +
      '<div class="table-wrap"><table><thead><tr><th>اليوم</th><th class="num">حضور</th><th class="num">انصراف</th>' +
      '<th class="num">ساعات</th><th class="num">تأخير</th><th>خصم</th><th>الحالة</th></tr></thead><tbody>' +
      (rep.days.length ? rep.days.map(function (r) {
        var badge = r.status === 'present' ? '<span class="badge in">حاضر</span>' :
          r.status === 'left' ? '<span class="badge out">انصرف</span>' : '<span class="badge absent">غايب</span>';
        return '<tr><td>' + esc(r.weekday) + ' <span class="muted-sm">' + esc(r.day.slice(5)) + '</span></td>' +
          '<td class="num">' + C.fmtTime(r.firstIn) + '</td>' +
          '<td class="num">' + C.fmtTime(r.lastOut) + '</td>' +
          '<td class="num">' + (r.totalMs ? C.fmtHours(r.totalMs) : '—') + '</td>' +
          '<td class="num">' + (r.lateMinutes > 0 ? '<span class="badge late">' + r.lateMinutes + ' د</span>' : '—') + '</td>' +
          '<td>' + (r.discountHours ? discountChips(r.discountItems) + ' <span class="muted-sm" dir="ltr">' + C.round2(r.discountHours) + 'h</span>' : '—') + '</td>' +
          '<td>' + badge + '</td></tr>';
      }).join('') : '<tr><td colspan="7"><div class="empty">مفيش أيام مسجلة في الشهر ده</div></td></tr>') +
      '</tbody></table></div></div>';
    return html;
  }

  function bindEmployeeReport(id) {
    var m = $('#empMonth');
    if (m) m.onchange = function () { empMonth = m.value || C.monthKey(new Date()); render(); };
    var add = $('#empAddDisc');
    if (add) add.onclick = function () { openDiscountModal(id, today()); };
    $$('[data-del-disc]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('تحذف الخصم ده؟')) return;
        C.removeDiscount(state, b.getAttribute('data-del-disc'));
        persist(); render(); toast('تم حذف الخصم');
      };
    });
    var csvBtn = $('#empCsv');
    if (csvBtn) csvBtn.onclick = function () {
      var rep = C.employeeReport(state, id, empMonth);
      if (!rep) return;
      var lines = ['\ufeff' + ['التاريخ', 'الموظف', 'الحضور', 'الانصراف', 'ساعات', 'تأخير', 'خصم (ساعات)', 'خصم (أيام)', 'الحالة'].join(',')];
      rep.days.forEach(function (r) {
        var label = r.status === 'present' ? 'حاضر' : r.status === 'left' ? 'انصرف' : 'غايب';
        lines.push([r.day, rep.employee.name, C.fmtTime(r.firstIn), C.fmtTime(r.lastOut), C.fmtHours(r.totalMs), r.lateMinutes,
          C.round2(r.discountHours), C.round2(r.discountDays), label].join(','));
      });
      lines.push('');
      lines.push(['التاريخ', 'نوع الخصم', 'ساعات', 'أيام', 'ملاحظة'].join(','));
      rep.discounts.forEach(function (d) {
        lines.push([d.date, kindLabel(d.kind), C.round2(d.hours || 0), C.round2(d.days || 0), d.note || ''].join(','));
      });
      downloadCsv(lines.join('\r\n'), 'تقرير-' + rep.employee.name + '-' + empMonth + '.csv');
    };
  }

  function downloadCsv(csv, name) {
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast('تم تصدير ' + name);
  }

  function exportCsv() {
    var csv, name;
    if (repMode === 'month') {
      csv = C.toCSV(C.monthRows(state, repMonth), 'month', null, repMonth);
      name = 'حضور-' + repMonth + '.csv';
    } else if (repMode === 'week') {
      var rows = C.weekRows(state, repDate);
      var lines = ['\ufeff' + ['اليوم', 'التاريخ', 'حاضر', 'غايب', 'متأخر', 'مجموع الساعات'].join(',')];
      rows.forEach(function (r) { lines.push([r.weekday, r.day, r.present, r.absent, r.late, C.fmtHours(r.totalMs)].join(',')); });
      csv = lines.join('\r\n');
      name = 'حضور-آخر-7-أيام.csv';
    } else {
      csv = C.toCSV(C.dayRows(state, repDate), 'day', repDate);
      name = 'حضور-' + repDate + '.csv';
    }
    downloadCsv(csv, name);
  }

  /* ---------- الإعدادات ---------- */
  function settingsHtml() {
    var st = state.settings;
    var m = st.shifts.morning, e = st.shifts.evening;
    return '<div class="page-head"><div><h2>الإعدادات</h2><p>بيانات المحطة ومواعيد الورديات</p></div></div>' +
      '<div class="panel" style="padding:16px;max-width:620px">' +
      '<div class="field"><label>اسم الشركة / المحطة</label><input id="sCompany" value="' + esc(st.company) + '"><div class="help">بيظهر في الهيدر وعلى الكارت</div></div>' +
      '<div class="field"><label>الهدف اليومي للجرد</label><input id="sTarget" type="number" min="1" step="1" value="' + esc(C.targetOf(state)) + '"><div class="help">الرقم اللي عدّاد الجرد بيقارن بيه كل يوم (افتراضي ٣٧٠)</div></div>' +
      '<div class="field-row"><div class="field"><label>الوردية الصباحية — بداية</label><input id="sMStart" type="time" value="' + esc(m.start) + '"></div>' +
      '<div class="field"><label>الوردية الصباحية — نهاية</label><input id="sMEnd" type="time" value="' + esc(m.end) + '"></div></div>' +
      '<div class="field-row"><div class="field"><label>الوردية المسائية — بداية</label><input id="sEStart" type="time" value="' + esc(e.start) + '"></div>' +
      '<div class="field"><label>الوردية المسائية — نهاية</label><input id="sEEnd" type="time" value="' + esc(e.end) + '"></div></div>' +
      '<div class="field"><label>سماحية التأخير (دقايق)</label><input id="sGrace" type="number" min="0" max="60" value="' + esc(st.graceMinutes) + '"><div class="help">بعد كده الموظف يتحسب متأخر</div></div>' +
      '<button class="btn primary" id="saveSettings">حفظ الإعدادات</button>' +
      '</div>' +
      '<div class="section"><div class="section-title"><h3>البيانات</h3><span class="hint">محفوظة في المتصفح على الجهاز ده</span></div>' +
      '<div class="panel" style="padding:16px;max-width:620px">' +
      '<p style="margin:0 0 12px;font-size:13px;color:var(--muted)">كل الموظفين والسجلات محفوظة محليًا (localStorage). التطبيق بيشتغل من غير إنترنت ومن غير سيرفر.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn" id="reseedBtn">تحميل بيانات تجريبية</button>' +
      '<a class="btn" href="#/help">صفحة المساعدة واختبار الماسح</a>' +
      '<button class="btn danger" id="resetBtn">تصفير كل البيانات</button></div>' +
      '<p style="margin:12px 0 0;font-size:12px;color:var(--muted)">' + state.employees.length + ' موظف · ' + state.records.length + ' سجل حضور</p>' +
      '</div></div>';
  }

  function bindSettings() {
    $('#saveSettings').onclick = function () {
      state.settings.company = $('#sCompany').value.trim() || 'جرينيا — محطة تصدير البطاطا';
      state.settings.graceMinutes = Math.max(0, parseInt($('#sGrace').value, 10) || 0);
      state.settings.dailyTarget = Math.max(1, parseInt($('#sTarget').value, 10) || 370);
      state.settings.shiftSchema = 2;
      state.settings.shifts.morning.start = $('#sMStart').value || '08:00';
      state.settings.shifts.morning.end = $('#sMEnd').value || '18:00';
      state.settings.shifts.evening.start = $('#sEStart').value || '18:00';
      state.settings.shifts.evening.end = $('#sEEnd').value || '02:00';
      persist(); updateBrand(); toast('تم حفظ الإعدادات');
    };
    $('#resetBtn').onclick = function () {
      if (!confirm('هيتحذف كل الموظفين والسجلات وترجع البيانات التجريبية الافتراضية. متأكد؟')) return;
      state = C.reset();
      persist(); render(); toast('تم تصفير البيانات');
    };
    $('#reseedBtn').onclick = function () {
      if (!confirm('هيتضاف سجل حضور تجريبي لآخر ٨ أيام. نكمل؟')) return;
      C.seedDemoRecords(state);
      persist(); render(); toast('تم تحميل البيانات التجريبية');
    };
  }

  /* ---------- تشغيل ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('button,a') : null;
    if (!t) return;
    if (t.id === 'printCard') { document.body.classList.remove('print-a4'); window.print(); }
    if (t.id === 'printAllCards') { document.body.classList.add('print-a4'); window.print(); }
    if (t.id === 'backEmp' || t.id === 'backEmp2') { go('#/employees'); }
  });

  window.addEventListener('hashchange', function () {
    if (camera) stopCamera();
    if (route().name !== 'scan') document.removeEventListener('keydown', docKeyHandler);
  });

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  /* ---------- المساعدة ---------- */
  function helpHtml() {
    return '<div class="page-head"><div><h2>المساعدة واختبار الماسح</h2><p>اقرا الجزء ده قبل التجربة على جهاز المحطة</p></div>' +
      '<a class="btn primary" href="#/scan">شاشة السكان</a></div>' +
      '<div class="brand-strip"><img src="logo-greenia.png" alt="Greenia" class="help-logo">' +
      '<p>جرينيا — محطة تصدير البطاطا · حضور وانصراف وجرد يومي</p></div>' +
      '<div class="panel demo-box"><b>تنبيه مهم:</b> دي نسخة تجريبية للعرض بس. كل الأسماء والأرقام وهمية ومش بتاعة أي حد حقيقي، ومفيش أي بيانات أو صور من محطة جرينيا. الكارت اللي في الديمو مرجع تصميم فقط.</div>' +
      '<div class="section"><div class="section-title"><h3>١. اختبار الإسكانر قبل أي كلام عن الربط</h3><span class="hint">الأهم</span></div>' +
      '<div class="panel help-card"><ol class="help-list">' +
      '<li>اطبع كارت تجريبي: صفحة <a href="#/employees">الموظفين</a> ← أيقونة الكارت ← «طباعة الكارت».</li>' +
      '<li>على كمبيوتر المحطة، افتح أي مربع نص عادي (Notepad أو خانة بحث) واضغط عليه عشان يكون هو اللي بياخد الكتابة.</li>' +
      '<li>اسكان الكارت، وشوف القيمة اللي بتظهر بالظبط: نفس رقم الكارت؟ وبيبعته لوحده مع Enter ولا لأ؟</li>' +
      '<li>لو الإسكانر بيقرا باركود خطي (1D) بس، اطبع الباركود الخطي اللي تحت الـ QR — الكارت فيه الاتنين.</li>' +
      '<li>لو مش بيكتب في مربع نص عادي خالص، يبقى محتاجين موديل الجهاز وإعداداته قبل أي كلام عن الربط بالسيستم.</li>' +
      '</ol></div></div>' +
      '<div class="section"><div class="section-title"><h3>٢. تجربة داخل التطبيق</h3></div>' +
      '<div class="panel help-card"><ol class="help-list">' +
      '<li>افتح <a href="#/scan">شاشة السكان</a> وسيب المؤشر في الحقل (الحقل بيفضل شغال لوحده).</li>' +
      '<li>اسكان مرة ← حضور، اسكان تاني ← انصراف، اسكان تالت ← بيسأل: فتحة جديدة ولا تجاهل.</li>' +
      '<li>افتح <a href="#/reports">التقارير</a> واتأكد إن العمليتين ظهروا، ونزّل CSV وافتحه في Excel.</li>' +
      '</ol></div></div>' +
      '<div class="section"><div class="section-title"><h3>٣. الاستخدام اليومي</h3></div>' +
      '<div class="panel help-card"><ul class="help-list">' +
      '<li><b>الموظفين:</b> ضيف الاسم والوظيفة والوردية ورقم الكارت، وبعدها اطبع الكارت.</li>' +
      '<li><b>السكان:</b> مرّر الكارت على الماسح، أو استخدم «سكان بالموبايل» لو الموبايل في إيدك.</li>' +
      '<li><b>لوحة اليوم:</b> مين حاضر دلوقتي، مين غايب، مين اتأخر، وآخر ١٠ عمليات.</li>' +
      '<li><b>الجرد:</b> سجّل رقم الجرد اليومي بالزرار السريع أو «تحديد الرقم»، والهدف اليومي ٣٧٠ وتعدّله من الإعدادات.</li>' +
      '<li><b>الخصومات:</b> من التقارير (أو تقرير الموظف) دوس «خصم» واختار نص يوم / ساعة / نص ساعة — بتتحسب بالساعات وبالأيام.</li>' +
      '<li><b>التقارير:</b> يوم / شهر / آخر ٧ أيام + تصدير CSV.</li>' +
      '<li><b>الإعدادات:</b> اسم المحطة، مواعيد الورديات، سماحية التأخير.</li>' +
      '<li><b>تثبيت التطبيق:</b> من متصفح الموبايل اختار «إضافة إلى الشاشة الرئيسية» — بيفتح زي تطبيق وبيشتغل أوفلاين.</li>' +
      '</ul></div></div>' +
      '<div class="section"><div class="panel demo-box">البيانات كلها محفوظة في المتصفح على نفس الجهاز (localStorage). مفيش سيرفر ومفيش حساب — لو مسحت بيانات المتصفح البيانات تروح، فخد CSV كل فترة.</div></div>';
  }

  window.HDR = {
    get state() { return state; },
    render: render,
    go: go,
    reload: function () { state = C.load(); render(); },
    paintCards: paintCards
  };

  document.addEventListener('DOMContentLoaded', function () { render(); });
  window.addEventListener('hashchange', render);
})();
