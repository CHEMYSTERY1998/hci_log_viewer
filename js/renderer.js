// js/renderer.js — virtual scrolling renderer

const ROW_HEIGHT = 25; // px per table row
const BUFFER_ROWS = 40; // extra rows above/below viewport

let allPackets = [];
let filteredPackets = [];
let selectedIndex = -1;
let currentRegex = null;

let scrollTop = 0;
let viewportHeight = 0;
let lastRenderStart = -1;
let lastRenderEnd = -1;

const tableBody = document.getElementById('packet-tbody');
const detailPanel = document.getElementById('detail-panel');
const detailContent = document.getElementById('detail-content');
const filterType = document.getElementById('filter-type');
const filterDirection = document.getElementById('filter-direction');
const filterSearch = document.getElementById('filter-search');
const packetCount = document.getElementById('packet-count');
const tableContainer = document.getElementById('table-container');

// Spacer rows for virtual scrolling
const topSpacer = document.createElement('tr');
topSpacer.id = 'vscroll-top';
const topCell = document.createElement('td');
topCell.colSpan = 7;
topSpacer.appendChild(topCell);
topSpacer.style.height = '0px';

const botSpacer = document.createElement('tr');
botSpacer.id = 'vscroll-bot';
const botCell = document.createElement('td');
botCell.colSpan = 7;
botSpacer.appendChild(botCell);
botSpacer.style.height = '0px';

export function setPackets(packets) {
  allPackets = packets;
  filteredPackets = [...packets];
  selectedIndex = -1;
  lastRenderStart = -1;
  lastRenderEnd = -1;
  scrollTop = 0;
  tableContainer.scrollTop = 0;
  measureViewport();
  renderVisible();
  updateCount();
}

function measureViewport() {
  viewportHeight = tableContainer.clientHeight;
}

function getVisibleRange() {
  const total = filteredPackets.length;
  const rowH = ROW_HEIGHT;
  const start = Math.max(0, Math.floor(scrollTop / rowH) - BUFFER_ROWS);
  const end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / rowH) + BUFFER_ROWS);
  return { start, end };
}

function renderVisible() {
  const total = filteredPackets.length;
  const { start, end } = getVisibleRange();

  // Skip re-render if range unchanged
  if (start === lastRenderStart && end === lastRenderEnd) return;
  lastRenderStart = start;
  lastRenderEnd = end;

  const fragment = document.createDocumentFragment();
  const regex = currentRegex;

  for (let i = start; i < end; i++) {
    const pkt = filteredPackets[i];
    const tr = document.createElement('tr');
    tr.className = pkt.direction === 'Send' ? 'send' : 'recv';
    if (pkt.index === selectedIndex) tr.classList.add('selected');
    tr.dataset.idx = i;

    const summaryHtml = regex
      ? highlightMatch(pkt.summary, regex)
      : escapeHtml(pkt.summary);

    tr.innerHTML =
      '<td class="col-index">' + pkt.index + '</td>' +
      '<td class="col-time">' + pkt.relativeTime + '</td>' +
      '<td class="col-abs-time">' + (pkt.absTime || '') + '</td>' +
      '<td class="col-type"><span class="type-' + pkt.type + '">' + pkt.type + '</span></td>' +
      '<td class="col-dir">' + (pkt.direction === 'Send' ? '→' : '←') + '</td>' +
      '<td class="col-len">' + pkt.length + '</td>' +
      '<td class="col-summary" title="' + escapeHtml(pkt.summary) + '">' + summaryHtml + '</td>';

    tr.addEventListener('click', function() { selectPacket(pkt, tr); });
    fragment.appendChild(tr);
  }

  // Set spacer heights
  topCell.style.height = (start * ROW_HEIGHT) + 'px';
  botCell.style.height = (Math.max(0, total - end) * ROW_HEIGHT) + 'px';

  // Rebuild tbody
  tableBody.innerHTML = '';
  tableBody.appendChild(topSpacer);
  tableBody.appendChild(fragment);
  tableBody.appendChild(botSpacer);
}

// Scroll handler with rAF throttle
let rafId = null;
tableContainer.addEventListener('scroll', function() {
  scrollTop = tableContainer.scrollTop;
  if (rafId) return;
  rafId = requestAnimationFrame(function() {
    rafId = null;
    renderVisible();
  });
});

// Resize observer to track viewport changes
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(function() {
    measureViewport();
    lastRenderStart = -1;
    renderVisible();
  }).observe(tableContainer);
}

function highlightMatch(text, regex) {
  if (!regex) return escapeHtml(text);
  let result = '';
  let lastIdx = 0;
  regex.lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) { regex.lastIndex++; continue; }
    result += escapeHtml(text.slice(lastIdx, match.index));
    result += '<mark>' + escapeHtml(match[0]) + '</mark>';
    lastIdx = regex.lastIndex;
  }
  result += escapeHtml(text.slice(lastIdx));
  return result;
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
  if (pkt.absTime) html += detailField('Absolute Time', pkt.absTime);
  if (pkt.fileName) html += detailField('File', pkt.fileName);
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

function stripSpaces(str) {
  return str.replace(/\s+/g, '');
}

export function applyFilter() {
  const typeVal = filterType.value;
  const dirVal = filterDirection.value;
  const searchVal = filterSearch.value.trim();

  currentRegex = null;
  if (searchVal) {
    try {
      currentRegex = new RegExp(searchVal, 'gi');
    } catch (e) {
      const escaped = searchVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      currentRegex = new RegExp(escaped, 'gi');
    }
  }

  filteredPackets = allPackets.filter(function(pkt) {
    if (typeVal && pkt.type !== typeVal) return false;
    if (dirVal && pkt.direction !== dirVal) return false;
    if (currentRegex) {
      const haystack = stripSpaces(
        pkt.summary + ' ' + pkt.decoded.rawHex + ' ' + pkt.type + ' ' + pkt.index
      );
      const needle = stripSpaces(searchVal);
      try {
        const strippedRegex = new RegExp(needle, 'gi');
        if (!strippedRegex.test(haystack)) return false;
      } catch (e) {
        return false;
      }
    }
    return true;
  });

  selectedIndex = -1;
  lastRenderStart = -1;
  lastRenderEnd = -1;
  scrollTop = 0;
  tableContainer.scrollTop = 0;
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');
  renderVisible();
  updateCount();
}

export function getFilteredPackets() {
  return filteredPackets;
}
