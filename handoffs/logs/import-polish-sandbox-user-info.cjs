// Check-process workaround only: the sandbox denies Windows profile lookup.
const os = require('node:os');
const original = os.userInfo;
os.userInfo = function (...args) {
  try { return original.apply(this, args); }
  catch (error) {
    if (error.code !== 'ERR_SYSTEM_ERROR' || error.info?.syscall !== 'uv_os_get_passwd') throw error;
    return { username: 'sandbox', uid: -1, gid: -1, shell: null, homedir: os.homedir() };
  }
};
