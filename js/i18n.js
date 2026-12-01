/*
 * i18n: the UI language. Strings live in js/i18n/<locale>.js, one file per language,
 * each calling RoutineOS.i18n.register(locale, dictionary).
 * The default is pt-BR. The choice is stored under its own key and never touches routine-os:v1.
 */
(function (root) {
  'use strict';

  var ns = root.RoutineOS = root.RoutineOS || {};
  var KEY = 'routine-os:lang';
  var DEFAULT = 'pt-BR';
  var dicts = {};
  var current = DEFAULT;

  function has(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  }

  function register(locale, dict) {
    dicts[locale] = dict;
  }

  function locales() {
    return Object.keys(dicts);
  }

  function keys(locale) {
    return has(dicts, locale) ? Object.keys(dicts[locale]) : [];
  }

  function normalize(value) {
    return has(dicts, value) ? value : DEFAULT;
  }

  function read(store) {
    try {
      return normalize(store.getItem(KEY));
    } catch (e) {
      return DEFAULT;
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

  function set(value) {
    current = normalize(value);
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = current;
    }
    return current;
  }

  function locale() {
    return current;
  }

  // Looks up the current language, then the default one, then falls back to the key itself.
  function t(key, params) {
    var text;
    if (has(dicts[current] || {}, key)) text = dicts[current][key];
    else if (has(dicts[DEFAULT] || {}, key)) text = dicts[DEFAULT][key];
    else {
      if (root.console) console.warn('i18n: missing key ' + key);
      text = key;
    }
    return text.replace(/\{(\w+)\}/g, function (whole, name) {
      return params && has(params, name) ? String(params[name]) : whole;
    });
  }

  // Picks key.one or key.other by the language's plural rules, with {n} filled in.
  function plural(key, n) {
    var form = new Intl.PluralRules(current).select(n);
    return t(key + '.' + form, { n: n });
  }

  // Fills every element marked with a data-i18n attribute.
  //   data-i18n="key"           text content
  //   data-i18n-aria="key"      aria-label
  //   data-i18n-content="key"   content (for meta tags)
  function apply(scope) {
    if (!scope || !scope.querySelectorAll) return;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-i18n]'), function (node) {
      node.textContent = t(node.getAttribute('data-i18n'));
    });
    Array.prototype.forEach.call(scope.querySelectorAll('[data-i18n-aria]'), function (node) {
      node.setAttribute('aria-label', t(node.getAttribute('data-i18n-aria')));
    });
    Array.prototype.forEach.call(scope.querySelectorAll('[data-i18n-content]'), function (node) {
      node.setAttribute('content', t(node.getAttribute('data-i18n-content')));
    });
  }

  ns.i18n = {
    KEY: KEY,
    DEFAULT: DEFAULT,
    register: register,
    locales: locales,
    keys: keys,
    normalize: normalize,
    read: read,
    write: write,
    set: set,
    locale: locale,
    t: t,
    plural: plural,
    apply: apply
  };

  // The saved language is applied by app.js at start, once every dictionary has registered.
})(typeof window !== 'undefined' ? window : globalThis);
