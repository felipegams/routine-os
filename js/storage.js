/*
 * Storage: one versioned JSON document in localStorage.
 * Unknown fields are kept, so later stages can add data without breaking v1.
 */
(function (ns) {
  'use strict';

  var D = ns.dates;
  var S = ns.schedule;
  var KEY = 'routine-os:v1';
  var STATUSES = ['done', 'not_done', 'skipped'];

  function emptyState() {
    return { schemaVersion: 1, items: [], settings: {} };
  }

  function defaultStore() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  // Only schema version 1 exists so far. Add migrations here when v2 is introduced.
  function migrate(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
      throw new Error('Malformed state');
    }
    if (data.schemaVersion === 1) return data;
    throw new Error('Unsupported schemaVersion: ' + data.schemaVersion);
  }

  function load(store) {
    store = store || defaultStore();
    var raw = null;
    try {
      raw = store ? store.getItem(KEY) : null;
    } catch (e) {
      raw = null;
    }
    if (raw === null) return emptyState();

    try {
      return migrate(JSON.parse(raw));
    } catch (e) {
      // Keep the unreadable text so nothing is lost, then start empty.
      try {
        store.setItem('routine-os:corrupt-' + D.today(), raw);
      } catch (_) { /* backup failed; nothing more to do */ }
      return emptyState();
    }
  }

  function save(state, store) {
    store = store || defaultStore();
    try {
      store.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  // Returns an error message, or null when the backup is valid.
  function validateBackup(data) {
    if (!data || typeof data !== 'object' || data.schemaVersion !== 1 || !Array.isArray(data.items)) {
      return 'This file is not a Routine OS v1 backup.';
    }
    var ids = {};
    for (var i = 0; i < data.items.length; i++) {
      var item = data.items[i];
      if (!item || typeof item !== 'object') return 'Item ' + (i + 1) + ' is malformed.';
      if (typeof item.id !== 'string' || !item.id) return 'Item ' + (i + 1) + ' has no id.';
      if (ids[item.id]) return 'Duplicate id: ' + item.id;
      ids[item.id] = true;
      if (typeof item.name !== 'string' || !item.name.trim()) return 'Item ' + (i + 1) + ' has no name.';
      var freqError = S.validateFrequency(item.frequency);
      if (freqError) return 'Item "' + item.name + '": ' + freqError;
      if (!D.isDateStr(item.createdDate)) return 'Item "' + item.name + '" has an invalid createdDate.';
      if (item.archivedDate !== null && item.archivedDate !== undefined && !D.isDateStr(item.archivedDate)) {
        return 'Item "' + item.name + '" has an invalid archivedDate.';
      }
      if (!item.history || typeof item.history !== 'object' || Array.isArray(item.history)) {
        return 'Item "' + item.name + '" has an invalid history.';
      }
      var keys = Object.keys(item.history);
      for (var k = 0; k < keys.length; k++) {
        if (!D.isDateStr(keys[k]) || STATUSES.indexOf(item.history[keys[k]]) === -1) {
          return 'Item "' + item.name + '" has an invalid history entry.';
        }
      }
    }
    return null;
  }

  ns.storage = {
    KEY: KEY,
    emptyState: emptyState,
    load: load,
    save: save,
    migrate: migrate,
    validateBackup: validateBackup
  };
})(window.RoutineOS = window.RoutineOS || {});
