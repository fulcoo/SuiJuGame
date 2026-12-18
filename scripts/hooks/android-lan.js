const fs = require('node:fs');
const path = require('node:path');

// Boogie creates both NanoHTTPD listeners internally. Configure their sockets
// in the generated project, without modifying the installed npm dependency.
module.exports = ({ opts }) => {
  const root = opts.projectRoot;
  const java = path.join(root, 'platforms/android/app/src/main/java');
  const bridge = path.join(java, 'com/suiju/nativebridge');
  const source = path.join(root, 'native/cordova-plugin-suiju-native/src/android');
  // Cordova caches the plugin JS at install time. Keep the bridge paired with Java.
  const js = fs.readFileSync(path.join(source, '../../www/suijuNative.js'), 'utf8');
  const moduleJs = path.join(java, '../assets/www/plugins/cordova-plugin-suiju-native/www/suijuNative.js');
  fs.writeFileSync(moduleJs, 'cordova.define("cordova-plugin-suiju-native.suijuNative", function(require, exports, module) {\n' + js + '\n});\n');
  for (const name of fs.readdirSync(source).filter(name => name.endsWith('.java'))) {
    fs.copyFileSync(path.join(source, name), path.join(bridge, name));
  }
  const plugin = path.join(java, 'hu/barthazi/webserver/WebserverPlugin.java');
  let code = fs.readFileSync(plugin, 'utf8');
  for (const server of ['s', 'ws']) {
    const start = server + '.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false);';
    const setup = server + '.setServerSocketFactory(com.suiju.nativebridge.LanServerSocket::new);';
    if (code.includes(' ' + setup)) continue;
    const line = code.split('\n').find(line => line.trim() === start);
    if (!line) throw new Error('Cannot configure Boogie listener: ' + server);
    code = code.replace(line, line.replace(start, setup) + '\n' + line);
  }
  fs.writeFileSync(plugin, code);
};
