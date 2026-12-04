// In Node 22 in this container environment, globalThis.__dirname is set to '.',
// which causes createRequire('.') inside ESM packages (e.g. vite-plugin-pwa) to throw ERR_INVALID_ARG_VALUE.
if (globalThis.__dirname === '.') {
  delete globalThis.__dirname;
}
