/*
 * UI controller. Builds DOM with textContent (never innerHTML with user data).
 */
(function (ns) {
  'use strict';

  if (!document.getElementById('view-today')) return;

  var D = ns.dates;
  var S = ns.schedule;
  var ST = ns.storage;

  var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  var WEEK_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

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
      notice('Could not save. Browser storage may be full or blocked.');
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
        markButton('done', 'Done', '✓︎'),
        markButton('not_done', 'Not done', '✕︎'),
        markButton('skipped', 'Skip', '↷︎')
      ])
    ]);
  }

  function dayHeading(date) {
    var today = D.today();
    if (date === today) return 'Today';
    if (date === D.addDays(today, -1)) return 'Yesterday';
    if (date === D.addDays(today, 1)) return 'Tomorrow';
    return WEEK_NAMES[D.weekdayOf(date)] + ' ' + date;
  }

  function stripLabel(date) {
    return WEEK_NAMES[D.weekdayOf(date)] + ' ' + Number(date.slice(8, 10));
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
        'aria-label': WEEK_NAMES[D.weekdayOf(date)] + ' ' + date,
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
      note.textContent = date > D.today()
        ? "Future days can't be marked yet."
        : "Past days can't be edited.";
      note.hidden = false;
    }
    renderStrip();

    var due = state.items.filter(function (i) { return S.isDue(i, date); });
    if (due.length === 0) {
      list.appendChild(el('li', { className: 'empty', text: 'Nothing due on this day.' }));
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
    if (due.length === 0) text = 'Nothing due today';
    else if (open === 0) text = 'All done for today';
    else text = open + (open === 1 ? ' item' : ' items') + ' left today';
    $('banner').textContent = text;
  }

  // ---- All items view ---------------------------------------------------

  function itemRow(item, archived) {
    var actions = archived
      ? [el('button', {
          type: 'button',
          className: 'btn-danger',
          text: 'Delete permanently',
          onclick: function () { deleteItem(item); }
        })]
      : [
          el('button', {
            type: 'button',
            className: 'btn-ghost',
            text: 'Edit',
            onclick: function () { openForm(item); }
          }),
          el('button', {
            type: 'button',
            className: 'btn-ghost',
            text: 'Archive',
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
      active.appendChild(el('li', { className: 'empty', text: 'No routines yet. Create one with "New routine".' }));
    }
    activeItems.forEach(function (item) { active.appendChild(itemRow(item, false)); });

    if (archivedItems.length === 0) {
      archived.appendChild(el('li', { className: 'empty', text: 'Nothing archived.' }));
    }
    archivedItems.forEach(function (item) { archived.appendChild(itemRow(item, true)); });
  }

  function archiveItem(item) {
    if (!confirm('Archive "' + item.name + '"? It stops appearing from today on. Its history is kept.')) return;
    item.archivedDate = D.today();
    persist();
    render();
  }

  function deleteItem(item) {
    if (!confirm('Delete "' + item.name + '" and its whole history? This cannot be undone.')) return;
    state.items = state.items.filter(function (i) { return i.id !== item.id; });
    persist();
    render();
  }

  // ---- Form -------------------------------------------------------------

  function buildWeekdayChips() {
    var box = $('f-weekdays');
    box.innerHTML = '';
    WEEK_ORDER.forEach(function (day) {
      box.appendChild(el('label', { className: 'chip' }, [
        el('input', { type: 'checkbox', value: day }),
        document.createTextNode(WEEK_NAMES[day])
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

  function openForm(item) {
    editingId = item ? item.id : null;
    listView = currentView === 'form' ? listView : currentView;
    $('form-title').textContent = item ? 'Edit routine' : 'New routine';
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
      showFormError('Enter a name.');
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
        backupMessage('The file is not valid JSON. Nothing was changed.');
        return;
      }
      var error = ST.validateBackup(data);
      if (error) {
        backupMessage(error + ' Nothing was changed.');
        return;
      }
      if (!confirm('Replace all current data with this backup? This cannot be undone.')) {
        backupMessage('Import cancelled.');
        return;
      }
      state = data;
      persist();
      render();
      backupMessage('Backup imported.');
    };
    reader.onerror = function () {
      backupMessage('Could not read the file. Nothing was changed.');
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
      if (formValues() !== formOpenedWith && !confirm('Discard unsaved changes?')) return;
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

  // ---- Theme switch -----------------------------------------------------

  var TH = ns.theme;
  var THEME_LABELS = {
    'system': 'System',
    'light': 'Light',
    'dark': 'Dark',
    'solarized-light': 'Solarized Light',
    'solarized-dark': 'Solarized Dark'
  };
  var themeBtn = $('theme-btn');
  var themePanel = $('theme-panel');

  function currentTheme() {
    try {
      return TH.read(window.localStorage);
    } catch (e) {
      return 'system';
    }
  }

  function showThemeFooter(value) {
    $('theme-footer').textContent = 'Theme: ' + THEME_LABELS[value];
  }

  function checkThemeRadio(value) {
    Array.prototype.forEach.call(themePanel.querySelectorAll('input[name="theme"]'), function (r) {
      r.checked = r.value === value;
    });
  }

  function openThemePanel() {
    checkThemeRadio(currentTheme());
    themePanel.hidden = false;
    themeBtn.setAttribute('aria-expanded', 'true');
    var checked = themePanel.querySelector('input[name="theme"]:checked');
    if (checked) checked.focus();
  }

  function closeThemePanel(returnFocus) {
    themePanel.hidden = true;
    themeBtn.setAttribute('aria-expanded', 'false');
    if (returnFocus) themeBtn.focus();
  }

  themeBtn.addEventListener('click', function () {
    if (themePanel.hidden) openThemePanel();
    else closeThemePanel(true);
  });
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
  // Arrow keys change the selection and apply it live, so the panel stays open
  // and the user can keep arrowing. A pointer click or Enter confirms and closes.
  themePanel.addEventListener('change', function (event) {
    chooseTheme(event.target.value);
  });
  themePanel.addEventListener('click', function (event) {
    // Pointer clicks have detail > 0; arrow-key clicks have detail 0.
    // This also covers a click on the radio that is already checked (no change event).
    if (event.detail > 0 && event.target.name === 'theme' && !themePanel.hidden) {
      chooseTheme(event.target.value);
      closeThemePanel(true);
    }
  });
  themePanel.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && event.target.name === 'theme') {
      event.preventDefault();
      chooseTheme(event.target.value);
      closeThemePanel(true);
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !themePanel.hidden) {
      event.preventDefault();
      closeThemePanel(true);
    }
  });

  showThemeFooter(currentTheme());

  buildWeekdayChips();
  showView('today');
})(window.RoutineOS = window.RoutineOS || {});
