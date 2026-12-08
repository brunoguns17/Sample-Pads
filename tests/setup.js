// Carrega os módulos do app (ES modules) no Node para os testes, sem dependências extras:
// converte para CommonJS com o Babel que já vem no projeto e troca bibliotecas nativas por mocks.
const Module = require('module');
const path = require('path');
const fs = require('fs');
const babel = require('@babel/core');

const ROOT = path.resolve(__dirname, '..');
const mocks = new Map();

/** Registra um mock para um módulo importado pelo código do app (ex.: 'expo-file-system/legacy'). */
function mockModule(id, exports) {
  mocks.set(id, exports);
}

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function resolve(request, parent, ...rest) {
  if (mocks.has(request)) return `mock:${request}`;
  return originalResolve.call(this, request, parent, ...rest);
};
const originalLoad = Module._load;
Module._load = function load(request, parent, ...rest) {
  if (mocks.has(request)) return mocks.get(request);
  return originalLoad.call(this, request, parent, ...rest);
};

const originalJs = Module._extensions['.js'];
Module._extensions['.js'] = function compile(module, filename) {
  const inApp = filename.startsWith(path.join(ROOT, 'src')) || filename.startsWith(path.join(ROOT, 'modules'));
  if (!inApp) return originalJs(module, filename);
  const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')],
  });
  module._compile(code, filename);
};

/** Importa um arquivo do app a partir da raiz do projeto (ex.: 'src/constants/midi'). */
function load(relativePath) {
  const full = path.join(ROOT, relativePath);
  delete require.cache[require.resolve(full)];
  return require(full);
}

module.exports = { mockModule, load };
