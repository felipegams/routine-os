/*
 * Date helpers. All dates are local calendar dates stored as "YYYY-MM-DD".
 * Timestamps are never used as keys. UTC is used only inside daysBetween,
 * so daylight-saving changes cannot cause an off-by-one error.
 */
(function (ns) {
  'use strict';

  function pad(n) {
    return n < 10 ? '0' + n : '' + n;
  }

  function isDateStr(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return toDateStr(parseDateStr(s)) === s;
  }

  function toDateStr(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDateStr(s) {
    var p = s.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function daysBetween(a, b) {
    var pa = a.split('-');
    var pb = b.split('-');
    var ua = Date.UTC(Number(pa[0]), Number(pa[1]) - 1, Number(pa[2]));
    var ub = Date.UTC(Number(pb[0]), Number(pb[1]) - 1, Number(pb[2]));
    return Math.round((ub - ua) / 86400000);
  }

  function weekdayOf(s) {
    return parseDateStr(s).getDay();
  }

  function addDays(s, n) {
    var d = parseDateStr(s);
    d.setDate(d.getDate() + n);
    return toDateStr(d);
  }

  function today() {
    return toDateStr(new Date());
  }

  // Returns n date strings ending with `today`, oldest first.
  function stripDays(today, n) {
    var days = [];
    for (var i = n - 1; i >= 0; i--) {
      days.push(addDays(today, -i));
    }
    return days;
  }

  // True only for `today` and the day before `today`.
  function isEditable(date, today) {
    return date === today || date === addDays(today, -1);
  }

  ns.dates = {
    isDateStr: isDateStr,
    toDateStr: toDateStr,
    parseDateStr: parseDateStr,
    daysBetween: daysBetween,
    weekdayOf: weekdayOf,
    addDays: addDays,
    today: today,
    stripDays: stripDays,
    isEditable: isEditable
  };
})(window.RoutineOS = window.RoutineOS || {});
