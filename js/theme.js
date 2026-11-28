/*
 * Theme: the chosen colour theme, stored under its own key.
 * Loaded in <head> before the stylesheet, so data-theme is set before first paint.
 * Never touches routine-os:v1.
 */
(function (root) {
  'use strict';

  var ns = root.RoutineOS = root.RoutineOS || {};
  var KEY = 'routine-os:theme';
  var THEMES = ['system', 'light', 'dark', 'solarized-light', 'solarized-dark'];

  function normalize(value) {
    return THEMES.indexOf(value) !== -1 ? value : 'system';
  }

  function read(store) {
    try {
      return normalize(store.getItem(KEY));
    } catch (e) {
      return 'system';
    }
  }

  function write(store, value) {
    try {
      store.setItem(KEY, normalize(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function apply(value) {
    if (typeof document === 'undefined' || !document.documentElement) return;
    var v = normalize(value);
    if (v === 'system') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', v);
    }
  }

  ns.theme = { KEY: KEY, THEMES: THEMES, normalize: normalize, read: read, write: write, apply: apply };

  try {
    apply(read(root.localStorage));
  } catch (e) {
    // Storage is blocked: stay on the System theme.
  }
})(typeof window !== 'undefined' ? window : globalThis);
