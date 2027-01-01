const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const UA = 'lavachicken/0.1.0 (https://github.com/Abinesh321)';
const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
let win, server = null, busy = false, dir = null;

const log = (t) => win && !win.isDestroyed() && win.webContents.send('log', t);
const state = (s) => win && !win.isDestroyed() && win.webContents.send('state', s);

async function get(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Download failed (${r.status}): ${url}`);
  return r;
}
const json = async (url) => (await get(url)).json();

function javaMajor() {
  return new Promise((resolve) => {
    execFile('java', ['-version'], (err, out, errOut) => {
      const m = !err && /version "(\d+)/.exec(errOut + out);
      resolve(m ? Number(m[1]) : 0);
    });
  });
}

async function download(url, file, algo, hash) {
  const data = Buffer.from(await (await get(url)).arrayBuffer());
  if (crypto.createHash(algo).update(data).digest('hex') !== hash) {
    throw new Error('Downloaded file is damaged. Try again.');
  }
  await fs.writeFile(file, data);
}

async function start({ type, version, ram, eula }) {
  if (!eula) throw new Error('Accept the Minecraft EULA first.');
  if (!Number.isInteger(ram) || ram < 1 || ram > 32) throw new Error('RAM must be 1 to 32 GB.');
  const entry = (await json(MANIFEST)).versions.find((v) => v.id === version);
  if (!entry) throw new Error('Unknown version.');
  const info = await json(entry.url);
  const need = info.javaVersion?.majorVersion ?? 8;
  const have = await javaMajor();
  if (have < need) throw new Error(`Minecraft ${version} needs Java ${need}. Found: ${have || 'none'}.`);

  dir = path.join(app.getPath('userData'), 'servers', `${type}-${version}`);
  await fs.mkdir(dir, { recursive: true });
  log(`Downloading ${type} ${version}...\n`);
  const jar = path.join(dir, 'server.jar');
  if (type === 'paper') {
    const builds = await json(`https://fill.papermc.io/v3/projects/paper/versions/${version}/builds`);
    const build = builds.find((b) => b.channel === 'STABLE');
    if (!build) throw new Error(`Paper has no stable build for ${version}.`);
    const d = build.downloads['server:default'];
    await download(d.url, jar, 'sha256', d.checksums.sha256);
  } else {
    if (!info.downloads.server) throw new Error('This version has no server file.');
    await download(info.downloads.server.url, jar, 'sha1', info.downloads.server.sha1);
  }
  await fs.writeFile(path.join(dir, 'eula.txt'), 'eula=true\n');

  server = spawn('java', [`-Xms1G`, `-Xmx${ram}G`, '-jar', 'server.jar', 'nogui'], { cwd: dir });
  server.stdout.on('data', (d) => log(d.toString()));
  server.stderr.on('data', (d) => log(d.toString()));
  server.on('error', (e) => { log(e.message + '\n'); server = null; state('stopped'); });
  server.on('close', (code) => { log(`Server stopped (code ${code}).\n`); server = null; state('stopped'); });
  state('running');
}

ipcMain.handle('versions', async () =>
  (await json(MANIFEST)).versions.filter((v) => v.type === 'release').map((v) => v.id));
ipcMain.handle('start', async (_e, opts) => {
  if (server || busy) return;
  busy = true;
  state('starting');
  try { await start(opts); }
  catch (e) { log(e.message + '\n'); state('stopped'); }
  finally { busy = false; }
});
ipcMain.handle('command', (_e, text) => server?.stdin.write(text + '\n'));
ipcMain.handle('folder', () => dir && shell.openPath(dir));

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 820, height: 640, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile('index.html');
  // Save the world before closing.
  win.on('close', (e) => {
    if (!server) return;
    e.preventDefault();
    server.once('close', () => win.destroy());
    server.stdin.write('stop\n');
  });
});
app.on('window-all-closed', () => app.quit());
