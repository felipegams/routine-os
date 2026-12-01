/*
 * Schedule rules. Pure functions, no DOM access.
 *
 * Frequency shapes:
 *   { type: "daily" }
 *   { type: "weekly", weekdays: [0..6] }        0 = Sunday ... 6 = Saturday
 *   { type: "interval", everyDays: N, startDate: "YYYY-MM-DD" }
 */
(function (ns) {
  'use strict';

  var D = ns.dates;
  function T(key, params) { return ns.i18n.t(key, params); }

  // Monday-first order for display; Sunday (0) goes last.
  function displayOrder(day) {
    return day === 0 ? 7 : day;
  }

  function validateFrequency(f) {
    if (!f || typeof f !== 'object') return T('err.frequency.missing');

    if (f.type === 'daily') return null;

    if (f.type === 'weekly') {
      if (!Array.isArray(f.weekdays) || f.weekdays.length === 0) {
        return T('err.weekday.none');
      }
      var seen = {};
      for (var i = 0; i < f.weekdays.length; i++) {
        var d = f.weekdays[i];
        if (!Number.isInteger(d) || d < 0 || d > 6) return T('err.weekday.invalid');
        if (seen[d]) return T('err.weekday.duplicate');
        seen[d] = true;
      }
      return null;
    }

    if (f.type === 'interval') {
      if (!Number.isInteger(f.everyDays) || f.everyDays < 1 || f.everyDays > 365) {
        return T('err.every');
      }
      if (!D.isDateStr(f.startDate)) return T('err.start');
      return null;
    }

    return T('err.frequency.type');
  }

  function describeFrequency(f) {
    if (f.type === 'daily') return T('freq.daily');
    if (f.type === 'weekly') {
      return f.weekdays
        .slice()
        .sort(function (a, b) { return displayOrder(a) - displayOrder(b); })
        .map(function (d) { return T('weekday.' + d); })
        .join(', ');
    }
    if (f.type === 'interval') {
      return ns.i18n.plural('freq.every', f.everyDays);
    }
    return T('freq.unknown');
  }

  function isDue(item, dateStr) {
    if (dateStr < item.createdDate) return false;
    if (item.archivedDate && dateStr >= item.archivedDate) return false;

    var f = item.frequency;
    if (f.type === 'daily') return true;
    if (f.type === 'weekly') return f.weekdays.indexOf(D.weekdayOf(dateStr)) !== -1;
    if (f.type === 'interval') {
      var diff = D.daysBetween(f.startDate, dateStr);
      return diff >= 0 && diff % f.everyDays === 0;
    }
    return false;
  }

  ns.schedule = {
    validateFrequency: validateFrequency,
    describeFrequency: describeFrequency,
    isDue: isDue
  };
})(window.RoutineOS = window.RoutineOS || {});
