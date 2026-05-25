// js/renderer.js

let allPackets = [];
let filteredPackets = [];
let selectedIndex = -1;

const tableBody = document.getElementById('packet-tbody');
const detailPanel = document.getElementById('detail-panel');
const detailContent = document.getElementById('detail-content');
const filterType = document.getElementById('filter-type');
const filterDirection = document.getElementById('filter-direction');
const filterSearch = document.getElementById('filter-search');
const packetCount = document.getElementById('packet-count');

export function setPackets(packets) {
  allPackets = packets;
  filteredPackets = [...packets];
  selectedIndex = -1;
  renderTable();
  updateCount();
}

function renderTable() {
  const fragment = document.createDocumentFragment();

  filteredPackets.forEach(pkt => {
    const tr = document.createElement('tr');
    tr.className = pkt.direction === 'Send' ? 'send' : 'recv';
    tr.dataset.index = pkt.index;

    tr.innerHTML = '<td class="col-index">' + pkt.index + '</td>' +
      '<td class="col-time">' + pkt.relativeTime + '</td>' +
      '<td class="col-type"><span class="type-' + pkt.type + '">' + pkt.type + '</span></td>' +
      '<td class="col-dir">' + (pkt.direction === 'Send' ? '→' : '←') + '</td>' +
      '<td class="col-len">' + pkt.length + '</td>' +
      '<td class="col-summary" title="' + escapeHtml(pkt.summary) + '">' + escapeHtml(pkt.summary) + '</td>';

    tr.addEventListener('click', function() { selectPacket(pkt, tr); });
    fragment.appendChild(tr);
  });

  tableBody.innerHTML = '';
  tableBody.appendChild(fragment);
}

function selectPacket(pkt, tr) {
  const prev = tableBody.querySelector('.selected');
  if (prev) prev.classList.remove('selected');

  tr.classList.add('selected');
  selectedIndex = pkt.index;
  renderDetail(pkt);
}

function renderDetail(pkt) {
  const d = pkt.decoded;
  let html = '';

  html += detailField('Index', pkt.index);
  html += detailField('Time', pkt.relativeTime + 's');
  html += detailField('Type', pkt.type);
  html += detailField('Direction', pkt.direction);
  html += detailField('Length', pkt.length + ' bytes');

  if (d.opcode !== undefined) {
    html += detailField('Opcode', '0x' + d.opcode.toString(16).padStart(4, '0'));
    if (d.ogf !== undefined) html += detailField('OGF', d.ogf);
    if (d.ocf !== undefined) html += detailField('OCF', '0x' + d.ocf.toString(16).padStart(4, '0'));
  }
  if (d.eventCode !== undefined) {
    html += detailField('Event Code', '0x' + d.eventCode.toString(16).padStart(2, '0'));
  }

  if (d.parameters && Object.keys(d.parameters).length > 0) {
    html += '<div class="detail-field full-width"><span class="label">Parameters</span><div class="params">';
    for (const [key, val] of Object.entries(d.parameters)) {
      html += '<span class="param-key">' + escapeHtml(key) + ':</span><span class="param-val">' + escapeHtml(String(val)) + '</span>';
    }
    html += '</div></div>';
  }

  html += '<div class="detail-field full-width"><span class="label">Raw Data</span><div class="hex-data">' + escapeHtml(d.rawHex) + '</div></div>';

  detailContent.innerHTML = html;
  detailPanel.classList.remove('hidden');
  document.body.classList.add('detail-open');
}

function detailField(label, value) {
  return '<div class="detail-field"><span class="label">' + escapeHtml(label) + '</span><span class="value">' + value + '</span></div>';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function updateCount() {
  packetCount.textContent = filteredPackets.length + ' / ' + allPackets.length + ' packets';
}

export function applyFilter() {
  const typeVal = filterType.value;
  const dirVal = filterDirection.value;
  const searchVal = filterSearch.value.toLowerCase().trim();

  filteredPackets = allPackets.filter(function(pkt) {
    if (typeVal && pkt.type !== typeVal) return false;
    if (dirVal && pkt.direction !== dirVal) return false;
    if (searchVal) {
      const haystack = (pkt.summary + ' ' + pkt.decoded.rawHex + ' ' + pkt.type + ' ' + pkt.index).toLowerCase();
      if (!haystack.includes(searchVal)) return false;
    }
    return true;
  });

  selectedIndex = -1;
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');
  renderTable();
  updateCount();
}

export function getFilteredPackets() {
  return filteredPackets;
}
