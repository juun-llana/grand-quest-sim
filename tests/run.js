#!/usr/bin/env node
// Runs the rules acceptance tests (src/engine.js + src/tests.js) in plain Node. No browser needed.
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const code = read('engine.js') + '\n' + read('tests.js') + '\nconsole.log(runTests())';
vm.runInThisContext(code, { filename: 'engine+tests' });
