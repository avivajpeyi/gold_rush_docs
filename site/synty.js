const byId = id => document.getElementById(id);
const {assets, rooms} = JSON.parse(byId('inventory').textContent);
const dialog = document.querySelector('dialog');
const form = document.querySelector('form');
const grid = byId('grid');
const normalize = s => s.toLowerCase().replace(/[_-]/g, ' ');
const dimensions = a => a.kind === 'Textures' ? a['Pixel width'] + ' × ' + a['Pixel height'] + ' px' : ['Width (m)', 'Height (m)', 'Depth (m)'].map(key => Number(a[key])).join(' × ') + ' m';
const title = a => a.Asset.replace(/\.[^.]+$/, '').replace(/^SM_(Bld|Prop|Chr|Env|Veh|Wep)_/, '').replaceAll('_', ' ')
  .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b[a-z]/g, c => c.toUpperCase());
const preview = a => (a.kind === 'Synty' ? 'synty/' : 'project-assets/') + encodeURIComponent(a.id) + '.webp';
const groups = {Synty: 'Synty · Ancient Egypt', Scenes: 'Project scenes', Models: 'Project models', Textures: 'Textures'};
let selected = 'All';
const buttons = ['All', ...Object.keys(groups)].map(kind => {
  const button = document.createElement('button');
  const count = assets.filter(a => kind === 'All' || a.kind === kind).length;
  button.textContent = (kind === 'All' ? 'All assets' : kind) + ' · ' + count;
  button.onclick = () => {
    selected = kind;
    updateCategories();
    filter();
  };
  byId('collections').append(button);
  return {button, kind};
});
function updateCategories() {
  const scope = assets.filter(a => selected === 'All' || a.kind === selected);
  const categories = [...new Set(scope.map(a => a.Category))].sort();
  byId('category').replaceChildren(new Option('All categories', ''));
  for (const category of categories) {
    const count = scope.filter(a => a.Category === category).length;
    byId('category').add(new Option(category + ' (' + count + ')', category));
  }
}
updateCategories();

function card(asset) {
  const link = document.createElement('a');
  link.href = '#' + encodeURIComponent(asset.id);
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
  group.textContent = asset.Category + (asset.kind === 'Synty' ? '' : ' · ' + asset.Asset.split('.').pop());
  link.append(image, group, label, size);
  return link;
}

const cards = assets.map(asset => ({
  asset, link: card(asset), text: normalize([asset.Asset, title(asset), asset.Category, asset.kind, asset['Dungeon alias'], asset['Scene references']].join(' '))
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
  for (const {button, kind} of buttons) button.setAttribute('aria-pressed', kind === selected);
  grid.replaceChildren();
  let total = 0;
  for (const [kind, label] of Object.entries(groups)) {
    if (selected !== 'All' && kind !== selected) continue;
    const items = matches.filter(item => item.asset.kind === kind);
    if (!items.length) continue;
    total += items.length;
    const heading = document.createElement('h2');
    heading.textContent = label + ' · ' + items.length;
    const section = document.createElement('section');
    section.className = 'cards';
    section.setAttribute('aria-label', label);
    section.append(...items.map(item => item.link));
    grid.append(heading, section);
  }
  byId('count').textContent = total + ' of ' + assets.length + ' assets';
  byId('empty').hidden = total !== 0;
}
form.oninput = filter;
form.onsubmit = event => event.preventDefault();
form.onreset = () => {
  selected = 'All';
  updateCategories();
  requestAnimationFrame(filter);
};

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    byId('feedback').textContent = 'Copied';
  } catch {
    byId('feedback').textContent = text;
  }
}

function showAsset() {
  const asset = assets.find(a => '#' + encodeURIComponent(a.id) === location.hash);
  if (!asset) return dialog.close();
  byId('group').textContent = asset.kind + ' / ' + asset.Category;
  byId('preview').src = preview(asset);
  byId('title').textContent = asset.Asset;
  byId('copy').textContent = asset.kind === 'Synty' ? 'Copy scene path' : 'Copy resource path';
  byId('metrics').textContent = asset.kind === 'Textures' ? dimensions(asset) : dimensions(asset) + ' (W × H × D) · ' +
    Number(asset['Source triangles']).toLocaleString() + (asset.kind === 'Synty' ? ' source triangles' : ' triangles');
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

const artLink = document.createElement('a');
artLink.href = 'references.html';
artLink.textContent = 'Art references';
document.querySelector('.atlas-nav a[download]').before(artLink);
