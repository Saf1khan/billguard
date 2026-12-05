const Module = require("module");
const path = require("path");

const srcRoot = path.resolve(__dirname, "..", ".test-dist", "src");
const origResolve = Module._resolveFilename;

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const target = path.join(srcRoot, request.slice(2));
    return origResolve.call(this, target, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};
