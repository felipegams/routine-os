// Runs the browser test page (tests.html) in Node, without a browser.
// Exits with code 1 if any test fails or if a browser script has a syntax error.
//
// Usage: node scripts/run-tests.js [path/to/tests.html]

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const testPage = path.resolve(process.argv[2] || path.join(root, 'tests.html'));
const html = fs.readFileSync(testPage, 'utf8');

// Minimal stand-ins for the DOM calls used by tests.html.
const lines = [];
let summary = '';
const document = {
  getElementById(id) {
    return {
      appendChild(node) { lines.push(node.textContent); },
      set textContent(value) { if (id === 'summary') summary = value; }
    };
  },
  createElement() {
    return { className: '', textContent: '' };
  }
};

const context = { document, console, Date, Intl, Math, JSON, Number, Object, Array, String, Error };
context.window = context;
vm.createContext(context);

const scriptPattern = /<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g;
let match;
let syntaxOk = true;
while ((match = scriptPattern.exec(html)) !== null) {
  const [, src, inline] = match;
  let code;
  let filename;
  if (src) {
    filename = path.join(path.dirname(testPage), src);
    code = fs.readFileSync(filename, 'utf8');
  } else if (inline.trim()) {
    filename = testPage;
    code = inline;
  } else {
    continue;
  }
  try {
    new vm.Script(code, { filename });
    vm.runInContext(code, context, { filename });
  } catch (err) {
    syntaxOk = false;
    console.error(`ERROR in ${path.relative(root, filename)}: ${err.message}`);
  }
}

const failed = lines.filter((l) => l.startsWith('FAIL'));
lines.forEach((l) => console.log(l));
console.log('');
console.log(summary || 'No summary produced');

if (!syntaxOk || failed.length > 0 || lines.length === 0 || !summary.startsWith('All ')) {
  process.exit(1);
}
