/*
 * UI controller. Builds DOM with textContent (never innerHTML with user data).
 */
(function (ns) {
  'use strict';

  if (!document.getElementById('view-today')) return;

  var D = ns.dates;
  var S = ns.schedule;
  var ST = ns.storage;
  var I = ns.i18n;

  var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  function T(key, params) {
    return I.t(key, params);
  }

  function wd(day) {
    return T('weekday.' + day);
  }

  var state = ST.load();
  var currentView = 'today'; // 'today' | 'items' | 'form'
  var listView = 'today';    // the list view to return to after the form
  var selectedDate = D.today(); // the day shown in the Today view
  var editingId = null;
  var formOpenedWith = '';   // form field values when the form was opened
  var lastDate = D.today();

  function $(id) {
    return document.getElementById(id);
  }

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function el(tag, props, children) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (k === 'text') node.textContent = v;
        else if (k === 'className') node.className = v;
        else if (k.indexOf('on') === 0) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c) node.appendChild(c);
    });
    return node;
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function viewDate() {
    return selectedDate;
  }

  function notice(msg) {
    $('notice').textContent = msg || '';
  }

  function persist() {
    if (ST.save(state)) {
      notice('');
    } else {
      notice(T('err.save'));
    }
  }

  // ---- Today view -------------------------------------------------------

  function setMark(item, date, status) {
    if (!D.isEditable(date, D.today())) return;
    if (has(item.history, date) && item.history[date] === status) {
      delete item.history[date];
    } else {
      item.history[date] = status;
    }
    persist();
    render();
  }

  function todayRow(item, date) {
    var current = has(item.history, date) ? item.history[date] : null;
    var editable = D.isEditable(date, D.today());
    function markButton(status, label, symbol) {
      var props = {
        type: 'button',
        className: 'mark mark-' + status,
        'aria-pressed': current === status,
        'aria-label': label,
        title: label,
        text: symbol,
        onclick: function () { setMark(item, date, status); }
      };
      if (!editable) props.disabled = 'disabled';  // el() sets attributes, so never pass false
      return el('button', props);
    }
    return el('li', { className: 'item' }, [
      el('div', { className: 'item-name', text: item.name }),
      el('div', { className: 'item-meta', text: S.describeFrequency(item.frequency) }),
      el('div', { className: 'marks' }, [
        markButton('done', T('mark.done'), '✓︎'),
        markButton('not_done', T('mark.notdone'), '✕︎'),
        markButton('skipped', T('mark.skip'), '↷︎')
      ])
    ]);
  }

  function dayHeading(date) {
    var today = D.today();
    if (date === today) return T('day.today');
    if (date === D.addDays(today, -1)) return T('day.yesterday');
    if (date === D.addDays(today, 1)) return T('day.tomorrow');
    return wd(D.weekdayOf(date)) + ' ' + date;
  }

  function stripLabel(date) {
    return wd(D.weekdayOf(date)) + ' ' + Number(date.slice(8, 10));
  }

  function renderStrip() {
    var strip = $('day-strip');
    var today = D.today();
    strip.innerHTML = '';
    D.stripDays(D.addDays(today, 3), 7).forEach(function (date) {
      var isDue = state.items.some(function (i) { return S.isDue(i, date); });
      var classes = ['day-chip'];
      if (date === today) classes.push('is-today');
      if (!isDue) classes.push('is-muted');
      strip.appendChild(el('button', {
        type: 'button',
        className: classes.join(' '),
        'aria-pressed': date === selectedDate,
        'aria-label': wd(D.weekdayOf(date)) + ' ' + date,
        text: stripLabel(date),
        onclick: function () {
          selectedDate = date;
          renderToday();
          renderStrip();
        }
      }));
    });
  }

  function renderToday() {
    var date = viewDate();
    var list = $('today-list');
    list.innerHTML = '';
    $('day-label').textContent = dayHeading(date);
    var note = $('readonly-note');
    if (D.isEditable(date, D.today())) {
      note.hidden = true;
      note.textContent = '';
    } else {
      note.textContent = date > D.today() ? T('note.future') : T('note.past');
      note.hidden = false;
    }
    renderStrip();

    var due = state.items.filter(function (i) { return S.isDue(i, date); });
    if (due.length === 0) {
      list.appendChild(el('li', { className: 'empty', text: T('empty.today') }));
    }
    due.forEach(function (item) {
      list.appendChild(todayRow(item, date));
    });
  }

  function renderBanner() {
    var t = D.today();
    var due = state.items.filter(function (i) { return S.isDue(i, t); });
    var open = due.filter(function (i) { return !has(i.history, t); }).length;
    var text;
    if (due.length === 0) text = T('banner.none');
    else if (open === 0) text = T('banner.done');
    else text = I.plural('banner.left', open);
    $('banner').textContent = text;
  }

  // ---- All items view ---------------------------------------------------

  function itemRow(item, archived) {
    var actions = archived
      ? [el('button', {
          type: 'button',
          className: 'btn-danger',
          text: T('btn.delete'),
          onclick: function () { deleteItem(item); }
        })]
      : [
          el('button', {
            type: 'button',
            className: 'btn-ghost',
            text: T('btn.edit'),
            onclick: function () { openForm(item); }
          }),
          el('button', {
            type: 'button',
            className: 'btn-ghost',
            text: T('btn.archive'),
            onclick: function () { archiveItem(item); }
          })
        ];
    return el('li', { className: 'item' }, [
      el('div', { className: 'item-name', text: item.name }),
      el('div', { className: 'item-meta', text: S.describeFrequency(item.frequency) }),
      el('div', { className: 'marks' }, actions)
    ]);
  }

  function renderItems() {
    var active = $('items-list');
    var archived = $('archived-list');
    active.innerHTML = '';
    archived.innerHTML = '';

    var activeItems = state.items.filter(function (i) { return !i.archivedDate; });
    var archivedItems = state.items.filter(function (i) { return !!i.archivedDate; });

    if (activeItems.length === 0) {
      active.appendChild(el('li', { className: 'empty', text: T('empty.items') }));
    }
    activeItems.forEach(function (item) { active.appendChild(itemRow(item, false)); });

    if (archivedItems.length === 0) {
      archived.appendChild(el('li', { className: 'empty', text: T('empty.archived') }));
    }
    archivedItems.forEach(function (item) { archived.appendChild(itemRow(item, true)); });
  }

  function archiveItem(item) {
    if (!confirm(T('confirm.archive', { name: item.name }))) return;
    item.archivedDate = D.today();
    persist();
    render();
  }

  function deleteItem(item) {
    if (!confirm(T('confirm.delete', { name: item.name }))) return;
    state.items = state.items.filter(function (i) { return i.id !== item.id; });
    persist();
    render();
  }

  // ---- Form -------------------------------------------------------------

  // Rebuilds the weekday chips in the current language, keeping what is ticked.
  function buildWeekdayChips() {
    var box = $('f-weekdays');
    var ticked = Array.prototype.map.call(box.querySelectorAll('input:checked'), function (c) {
      return Number(c.value);
    });
    box.innerHTML = '';
    WEEK_ORDER.forEach(function (day) {
      var input = el('input', { type: 'checkbox', value: day });
      input.checked = ticked.indexOf(day) !== -1;
      box.appendChild(el('label', { className: 'chip' }, [
        input,
        document.createTextNode(wd(day))
      ]));
    });
  }

  function updateTypeFields() {
    var type = $('f-type').value;
    $('f-weekly').hidden = type !== 'weekly';
    $('f-interval-wrap').hidden = type !== 'interval';
    $('f-start-wrap').hidden = type !== 'interval';
  }

  function showFormError(msg) {
    $('f-error').textContent = msg;
  }

  function formValues() {
    var weekdays = Array.prototype.map.call(
      document.querySelectorAll('#f-weekdays input:checked'),
      function (c) { return c.value; }
    );
    return JSON.stringify([
      $('f-name').value,
      $('f-type').value,
      $('f-every').value,
      $('f-start').value,
      weekdays
    ]);
  }

  function formTitle() {
    $('form-title').textContent = editingId ? T('form.edit') : T('btn.new');
  }

  function openForm(item) {
    editingId = item ? item.id : null;
    listView = currentView === 'form' ? listView : currentView;
    formTitle();
    $('f-name').value = item ? item.name : '';
    var f = item ? item.frequency : { type: 'daily' };
    $('f-type').value = f.type;
    $('f-every').value = f.type === 'interval' ? f.everyDays : 2;
    $('f-start').value = f.type === 'interval' ? f.startDate : D.today();
    var checked = f.type === 'weekly' ? f.weekdays : [];
    document.querySelectorAll('#f-weekdays input').forEach(function (c) {
      c.checked = checked.indexOf(Number(c.value)) !== -1;
    });
    showFormError('');
    updateTypeFields();
    formOpenedWith = formValues();
    showView('form');
    $('f-name').focus();
  }

  function closeForm() {
    editingId = null;
    showView(listView);
  }

  function readFrequency() {
    var type = $('f-type').value;
    if (type === 'daily') return { type: 'daily' };
    if (type === 'weekly') {
      var days = Array.prototype.map.call(
        document.querySelectorAll('#f-weekdays input:checked'),
        function (c) { return Number(c.value); }
      ).sort(function (a, b) { return a - b; });
      return { type: 'weekly', weekdays: days };
    }
    return {
      type: 'interval',
      everyDays: Number($('f-every').value),
      startDate: $('f-start').value
    };
  }

  function onFormSubmit(event) {
    event.preventDefault();
    var name = $('f-name').value.trim();
    if (!name) {
      showFormError(T('err.name'));
      return;
    }
    var frequency = readFrequency();
    var error = S.validateFrequency(frequency);
    if (error) {
      showFormError(error);
      return;
    }

    if (editingId) {
      var item = state.items.find(function (i) { return i.id === editingId; });
      if (item) {
        item.name = name;
        item.frequency = frequency;   // id, createdDate and history are kept
      }
    } else {
      state.items.push({
        id: newId(),
        name: name,
        frequency: frequency,
        createdDate: D.today(),
        archivedDate: null,
        history: {}
      });
    }
    persist();
    closeForm();
    render();
  }

  // ---- Backup -----------------------------------------------------------

  function backupMessage(msg) {
    $('backup-msg').textContent = msg;
  }

  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: 'routine-os-backup-' + D.today() + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try {
        data = JSON.parse(reader.result);
      } catch (e) {
        backupMessage(T('backup.msg.json'));
        return;
      }
      var error = ST.validateBackup(data);
      if (error) {
        backupMessage(T('backup.msg.invalid', { msg: error }));
        return;
      }
      if (!confirm(T('confirm.import'))) {
        backupMessage(T('backup.msg.cancel'));
        return;
      }
      state = data;
      persist();
      render();
      backupMessage(T('backup.msg.imported'));
    };
    reader.onerror = function () {
      backupMessage(T('backup.msg.read'));
    };
    reader.readAsText(file);
  }

  // ---- Views and refresh ------------------------------------------------

  function showView(name) {
    currentView = name;
    $('view-today').hidden = name !== 'today';
    $('view-items').hidden = name !== 'items';
    $('form-section').hidden = name !== 'form';
    $('tab-items').setAttribute('aria-pressed', String(name === 'items' || name === 'form'));
    render();
  }

  function render() {
    renderBanner();
    if (currentView === 'today') renderToday();
    if (currentView === 'items') renderItems();
  }

  // Roll over to the new day when the date changes while the page is open.
  function refresh() {
    var t = D.today();
    if (t !== lastDate) {
      lastDate = t;
      selectedDate = t;
      renderStrip();
    }
    if (currentView === 'form') {
      renderBanner();   // do not rebuild the form while the user is typing
    } else {
      render();
    }
  }

  // ---- Wiring -----------------------------------------------------------

  // Routines toggles between the Days view and the management view.
  // From the form it goes to the Days view, after confirming if the form was edited.
  function onToggleClick() {
    if (currentView === 'form') {
      if (formValues() !== formOpenedWith && !confirm(T('confirm.discard'))) return;
      editingId = null;
      showView('today');
      return;
    }
    showView(currentView === 'items' ? 'today' : 'items');
  }

  $('tab-items').addEventListener('click', onToggleClick);
  $('btn-new').addEventListener('click', function () { openForm(null); });
  $('f-type').addEventListener('change', updateTypeFields);
  $('f-cancel').addEventListener('click', closeForm);
  $('item-form').addEventListener('submit', onFormSubmit);
  $('btn-export').addEventListener('click', exportData);
  $('file-import').addEventListener('change', function (event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = '';   // allow importing the same file again later
    if (file) importFile(file);
  });

  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refresh();
  });
  setInterval(refresh, 60000);

  // ---- Header panels: theme and language --------------------------------
  // Each header button opens a panel of radio buttons. Arrow keys change the choice
  // and apply it live, so the panel stays open. A pointer click or Enter confirms and
  // closes it. Escape closes it. Only one panel is open at a time.

  var TH = ns.theme;
  var THEME_LABELS = {
    'system': 'System',
    'light': 'Light',
    'dark': 'Dark',
    'solarized-light': 'Solarized Light',
    'solarized-dark': 'Solarized Dark'
  };

  var panels = [];

  function choicePanel(name, button, panel, currentValue, choose) {
    var api = {
      isOpen: function () { return !panel.hidden; },
      open: function () {
        Array.prototype.forEach.call(panel.querySelectorAll('input[name="' + name + '"]'), function (r) {
          r.checked = r.value === currentValue();
        });
        panels.forEach(function (p) { if (p !== api && p.isOpen()) p.close(false); });
        panel.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        var checked = panel.querySelector('input[name="' + name + '"]:checked');
        if (checked) checked.focus();
      },
      close: function (returnFocus) {
        panel.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (returnFocus) button.focus();
      }
    };
    button.addEventListener('click', function () {
      if (api.isOpen()) api.close(true);
      else api.open();
    });
    panel.addEventListener('change', function (event) {
      if (event.target.name === name) choose(event.target.value);
    });
    panel.addEventListener('click', function (event) {
      // Pointer clicks have detail > 0; arrow-key clicks have detail 0.
      // This also covers a click on the radio that is already checked (no change event).
      if (event.detail > 0 && event.target.name === name && api.isOpen()) {
        choose(event.target.value);
        api.close(true);
      }
    });
    panel.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && event.target.name === name) {
        event.preventDefault();
        choose(event.target.value);
        api.close(true);
      }
    });
    panels.push(api);
    return api;
  }

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var open = panels.filter(function (p) { return p.isOpen(); });
    if (open.length === 0) return;
    event.preventDefault();
    open.forEach(function (p) { p.close(true); });
  });

  function storeOf() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  // ---- Theme ------------------------------------------------------------

  function currentTheme() {
    try {
      return TH.read(window.localStorage);
    } catch (e) {
      return 'system';
    }
  }

  function showThemeFooter(value) {
    $('theme-footer').textContent = T('footer.theme', { name: THEME_LABELS[value] });
  }

  function chooseTheme(value) {
    value = TH.normalize(value);
    try {
      TH.write(window.localStorage, value);
    } catch (e) {
      // Storage is blocked: the choice still applies for this page view.
    }
    TH.apply(value);
    showThemeFooter(value);
  }

  // ---- Language ---------------------------------------------------------

  function chooseLanguage(value) {
    I.write(storeOf(), value);   // a blocked store just means the choice lasts for this page view
    I.set(value);
    I.apply(document);
    showThemeFooter(currentTheme());   // the footer label is translated too
    formTitle();
    buildWeekdayChips();
    render();
  }

  var themeCtl = choicePanel('theme', $('theme-btn'), $('theme-panel'), currentTheme, chooseTheme);
  var langCtl = choicePanel('lang', $('lang-btn'), $('lang-panel'), I.locale, chooseLanguage);

  // ---- Start ------------------------------------------------------------

  I.set(I.read(storeOf()));   // every dictionary is registered by now
  I.apply(document);
  showThemeFooter(currentTheme());
  buildWeekdayChips();
  showView('today');
})(window.RoutineOS = window.RoutineOS || {});
