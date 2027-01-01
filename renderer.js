const $ = (id) => document.getElementById(id);
const print = (t) => {
  const c = $('console');
  c.textContent = (c.textContent + t).slice(-50000);
  c.scrollTop = c.scrollHeight;
};
lavachicken.onLog(print);
lavachicken.onState((s) => {
  $('start').disabled = s !== 'stopped';
  $('stop').disabled = $('cmd').disabled = s !== 'running';
});
lavachicken.versions()
  .then((list) => list.forEach((v) => $('version').add(new Option(v))))
  .catch(() => print('Could not load versions. Check your internet, then reopen lavachicken.\n'));
$('start').onclick = () => lavachicken.start({
  type: $('type').value, version: $('version').value,
  ram: Number($('ram').value), eula: $('eula').checked,
});
$('stop').onclick = () => lavachicken.command('stop');
$('folder').onclick = () => lavachicken.folder();
$('cmd').onkeydown = (e) => {
  if (e.key !== 'Enter' || !e.target.value) return;
  lavachicken.command(e.target.value);
  e.target.value = '';
};
