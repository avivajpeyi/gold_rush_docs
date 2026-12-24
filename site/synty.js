const byId = id => document.getElementById(id);
const {assets, rooms} = JSON.parse(byId('inventory').textContent);
const dialog = document.querySelector('dialog');
const form = document.querySelector('form');
const grid = byId('grid');
const normalize = s => s.toLowerCase().replace(/[_-]/g, ' ');
const dimensions = a => ['Width (m)', 'Height (m)', 'Depth (m)'].map(key => Number(a[key])).join(' × ') + ' m';
const title = a => a.Asset.replace(/^SM_(Bld|Prop|Chr|Env|Veh|Wep)_/, '').replaceAll('_', ' ');
const preview = a => 'synty/' + encodeURIComponent(a.Asset) + '.webp';
const categories = new Set(assets.map(a => a.Category));
for (const category of categories) {
  const count = assets.filter(a => a.Category === category).length;
  byId('category').add(new Option(category + ' (' + count + ')', category));
}

function card(asset) {
  const link = document.createElement('a');
  link.href = '#' + encodeURIComponent(asset.Asset);
  link.title = asset.Asset;
  const image = new Image();
  image.loading = 'lazy';
  image.alt = '';
  image.src = preview(asset);
  const label = document.createElement('strong');
  label.textContent = title(asset);
  const size = document.createElement('span');
  size.textContent = dimensions(asset);
  const group = document.createElement('small');
  group.textContent = asset.Category;
  link.append(image, group, label, size);
  return link;
}

const cards = assets.map(asset => ({
  asset, link: card(asset), text: normalize([asset.Asset, asset.Category, asset['Dungeon alias'], asset['Scene references']].join(' '))
}));
const sorts = {
  name: (a, b) => title(a.asset).localeCompare(title(b.asset)),
  height: (a, b) => b.asset['Height (m)'] - a.asset['Height (m)'],
  triangles: (a, b) => b.asset['Source triangles'] - a.asset['Source triangles']
};
function filter() {
  const terms = normalize(byId('query').value.trim()).split(/\s+/);
  const category = byId('category').value;
  const usage = byId('usage').value;
  const matches = cards.filter(({asset, text}) =>
    (!category || asset.Category === category) &&
    (!usage || Boolean(asset['Scene references']) === (usage === 'used')) &&
    terms.every(term => text.includes(term)));
  const compare = sorts[byId('sort').value];
  if (compare) matches.sort(compare);
  grid.replaceChildren(...matches.map(item => item.link));
  byId('count').textContent = matches.length + ' of ' + assets.length + ' assets';
  byId('empty').hidden = matches.length !== 0;
}
form.oninput = filter;
form.onsubmit = event => event.preventDefault();
form.onreset = () => requestAnimationFrame(filter);

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    byId('feedback').textContent = 'Copied';
  } catch {
    byId('feedback').textContent = text;
  }
}

function showAsset() {
  const asset = assets.find(a => '#' + encodeURIComponent(a.Asset) === location.hash);
  if (!asset) return dialog.close();
  byId('group').textContent = asset.Category;
  byId('preview').src = preview(asset);
  byId('title').textContent = asset.Asset;
  byId('metrics').textContent = dimensions(asset) + ' (W × H × D) · ' +
    Number(asset['Source triangles']).toLocaleString() + ' source triangles';
  if (asset.riggedMeshes) {
    byId('metrics').textContent += ' Rig bounds may differ from visible size.';
    if (asset.riggedMeshes > 1) byId('metrics').textContent += ' One mesh variant shown.';
  }
  byId('alias').textContent = asset['Dungeon alias'] ? 'Alias · ' + asset['Dungeon alias'] : '';
  byId('path').textContent = asset['Godot scene'];
  byId('feedback').textContent = '';
  byId('copy').onclick = () => copy(asset['Godot scene']);
  byId('share').onclick = () => copy(location.href);
  const list = byId('rooms');
  list.textContent = asset['Scene references'] ? '' : 'No saved references';
  for (const name of asset['Scene references'].split(', ').filter(Boolean)) {
    const link = document.createElement('a');
    link.textContent = name;
    link.href = 'index.html#' + rooms[name];
    list.append(link);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
byId('close').onclick = () => dialog.close();
dialog.onclose = () => history.replaceState(null, '', location.pathname + location.search);
window.onhashchange = showAsset;
filter();
showAsset();
