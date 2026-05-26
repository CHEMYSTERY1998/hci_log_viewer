// js/renderer.js — virtual scrolling renderer with dynamic columns

const ROW_HEIGHT = 25;
const BUFFER_ROWS = 40;

let allPackets = [];
let filteredPackets = [];
let selectedIndex = -1;
let currentRegex = null;

let scrollTop = 0;
let viewportHeight = 0;
let lastRenderStart = -1;
let lastRenderEnd = -1;

const tableBody = document.getElementById('packet-tbody');
const tableHead = document.getElementById('packet-thead');
const detailPanel = document.getElementById('detail-panel');
const detailContent = document.getElementById('detail-content');
const detailTitle = document.getElementById('detail-title');
const filterType = document.getElementById('filter-type');
const filterDirection = document.getElementById('filter-direction');
const filterSearch = document.getElementById('filter-search');
const filterAction = document.getElementById('filter-action');
const packetCount = document.getElementById('packet-count');
const tableContainer = document.getElementById('table-container');
const btnColumns = document.getElementById('btn-columns');
const columnPicker = document.getElementById('column-picker');
const columnPickerList = document.getElementById('column-picker-list');
const scrollBackBtn = document.getElementById('scroll-back-btn');

// ── Column definitions ──
const ALL_COLUMNS = [
  { id: 'index',    label: '#',       width: '60px',  on: true,  extract: p => p.index },
  { id: 'time',     label: '时间',    width: '80px',  on: true,  extract: p => p.relativeTime },
  { id: 'absTime',  label: '绝对时间', width: '170px', on: true,  extract: p => p.absTime || '' },
  { id: 'type',     label: '类型',    width: '80px',  on: true,  extract: p => '<span class="type-' + p.type + '">' + p.type + '</span>' },
  { id: 'dir',      label: '方向',    width: '50px',  on: true,  extract: p => p.direction === 'Send' ? '→' : '←' },
  { id: 'len',      label: '长度',    width: '60px',  on: true,  extract: p => p.length },
  { id: 'summary',  label: '摘要',    width: '',      on: true,  extract: null },
  { id: 'opcode',   label: 'Opcode',  width: '70px',  on: true, extract: p => p.decoded.opcode !== undefined ? '0x' + p.decoded.opcode.toString(16).padStart(4, '0') : '' },
  { id: 'ogf',      label: 'OGF',     width: '50px',  on: true, extract: p => p.decoded.ogf !== undefined ? p.decoded.ogf : '' },
  { id: 'eventCode',label: 'Event',   width: '60px',  on: true, extract: p => p.decoded.eventCode !== undefined ? '0x' + p.decoded.eventCode.toString(16).padStart(2, '0') : '' },
  { id: 'addr',     label: '地址',    width: '150px', on: true, extract: p => extractAddr(p) },
  { id: 'handle',   label: 'Handle',  width: '70px',  on: true, extract: p => extractHandle(p) },
  { id: 'status',   label: '状态',    width: '80px',  on: true, extract: p => extractStatus(p) },
  { id: 'rssi',     label: 'RSSI',    width: '60px',  on: true, extract: p => extractRSSI(p) },
  { id: 'phy',      label: 'PHY',     width: '70px',  on: true, extract: p => extractPHY(p) },
  { id: 'file',     label: '文件',    width: '160px', on: true, extract: p => p.fileName || '' },
];

function extractAddr(p) {
  const params = p.decoded.parameters || {};
  return params['BD_ADDR'] || params['Peer Address'] || '';
}

function extractHandle(p) {
  const params = p.decoded.parameters || {};
  return params['Connection Handle'] || '';
}

function extractStatus(p) {
  const params = p.decoded.parameters || {};
  if (params['Status']) return params['Status'].split('(')[0].trim();
  return '';
}

function extractRSSI(p) {
  const fields = p.decoded.fields || [];
  for (const f of fields) {
    if (f.name.includes('RSSI') && !f.name.startsWith(' ')) return f.value;
  }
  return '';
}

function extractPHY(p) {
  const fields = p.decoded.fields || [];
  for (const f of fields) {
    if (f.name.includes('PHY') && f.value && f.value.includes('LE')) return f.value;
  }
  return '';
}

let activeColumns = ALL_COLUMNS.filter(c => c.on);

function getActiveColumns() {
  return activeColumns;
}

// ── Column picker UI ──
btnColumns.addEventListener('click', function(e) {
  e.stopPropagation();
  columnPicker.classList.toggle('hidden');
});

document.addEventListener('click', function(e) {
  if (!columnPicker.contains(e.target) && e.target !== btnColumns) {
    columnPicker.classList.add('hidden');
  }
});

function renderColumnPicker() {
  columnPickerList.innerHTML = '';
  ALL_COLUMNS.forEach(function(col) {
    const label = document.createElement('label');
    label.className = 'col-option';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = activeColumns.some(c => c.id === col.id);
    cb.addEventListener('change', function() {
      if (cb.checked) {
        // Insert in original order
        const idx = ALL_COLUMNS.indexOf(col);
        let insertAt = activeColumns.length;
        for (let i = idx + 1; i < ALL_COLUMNS.length; i++) {
          const j = activeColumns.findIndex(c => c.id === ALL_COLUMNS[i].id);
          if (j !== -1) { insertAt = j; break; }
        }
        activeColumns.splice(insertAt, 0, col);
      } else {
        activeColumns = activeColumns.filter(c => c.id !== col.id);
      }
      renderTableHead();
      lastRenderStart = -1;
      lastRenderEnd = -1;
      updateSpacerColSpan();
      renderVisible();
    });

    const span = document.createElement('span');
    span.textContent = col.label;

    label.appendChild(cb);
    label.appendChild(span);
    columnPickerList.appendChild(label);
  });
}

function renderTableHead() {
  const cols = getActiveColumns();
  let tr = document.createElement('tr');
  cols.forEach(function(col) {
    const th = document.createElement('th');
    th.textContent = col.label;
    if (col.width) th.style.width = col.width;
    tr.appendChild(th);
  });
  tableHead.innerHTML = '';
  tableHead.appendChild(tr);
}

function updateSpacerColSpan() {
  const cols = getActiveColumns();
  topCell.colSpan = cols.length;
  botCell.colSpan = cols.length;
}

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

// Initialize
renderColumnPicker();
renderTableHead();

export function setPackets(packets) {
  allPackets = packets;
  filteredPackets = [...packets];
  selectedIndex = -1;
  lastRenderStart = -1;
  lastRenderEnd = -1;
  scrollTop = 0;
  tableContainer.scrollTop = 0;
  measureViewport();
  updateSpacerColSpan();
  renderVisible();
  updateCount();
}

function measureViewport() {
  viewportHeight = tableContainer.clientHeight;
}

function getVisibleRange() {
  const total = filteredPackets.length;
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - BUFFER_ROWS);
  const end = Math.min(total, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + BUFFER_ROWS);
  return { start, end };
}

function renderVisible() {
  const total = filteredPackets.length;
  const { start, end } = getVisibleRange();

  if (start === lastRenderStart && end === lastRenderEnd) return;
  lastRenderStart = start;
  lastRenderEnd = end;

  const cols = getActiveColumns();
  const fragment = document.createDocumentFragment();
  const regex = currentRegex;

  for (let i = start; i < end; i++) {
    const pkt = filteredPackets[i];
    const tr = document.createElement('tr');
    tr.className = pkt.direction === 'Send' ? 'send' : 'recv';
    if (pkt.index === selectedIndex) tr.classList.add('selected');
    tr.dataset.idx = i;

    cols.forEach(function(col) {
      const td = document.createElement('td');
      if (col.id === 'summary') {
        td.title = pkt.summary;
        td.innerHTML = regex ? highlightMatch(pkt.summary, regex) : escapeHtml(pkt.summary);
      } else {
        const val = col.extract(pkt);
        if (col.id === 'type' || val.toString().indexOf('<') !== -1) {
          td.innerHTML = val;
        } else {
          td.textContent = val;
        }
      }
      tr.appendChild(td);
    });

    tr.addEventListener('click', function() { selectPacket(pkt, tr); });
    fragment.appendChild(tr);
  }

  topCell.style.height = (start * ROW_HEIGHT) + 'px';
  botCell.style.height = (Math.max(0, total - end) * ROW_HEIGHT) + 'px';

  tableBody.innerHTML = '';
  tableBody.appendChild(topSpacer);
  tableBody.appendChild(fragment);
  tableBody.appendChild(botSpacer);

  updateScrollBackBtn();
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
  scrollBackBtn.textContent = '← #' + pkt.index;
  scrollBackBtn.classList.remove('visible');
  renderDetail(pkt);
}

function renderDetail(pkt) {
  const d = pkt.decoded;
  const fields = d.fields || [];
  let html = '';

  html += '<div class="detail-header">';
  html += detailField('Index', pkt.index);
  html += detailField('Time', pkt.relativeTime + 's');
  if (pkt.absTime) html += detailField('Absolute Time', pkt.absTime);
  html += detailField('Type', '<span class="type-' + pkt.type + '">' + pkt.type + '</span>');
  html += detailField('Direction', pkt.direction);
  html += detailField('Length', pkt.length + ' bytes');
  html += '</div>';

  if (fields.length > 0) {
    html += '<div class="detail-fields">';
    for (const f of fields) {
      const indent = f.name.startsWith('  ') ? ' indent' : '';
      html += '<div class="proto-field' + indent + '">';
      html += '<span class="pf-name">' + escapeHtml(f.name.trim()) + '</span>';
      html += '<span class="pf-value">' + escapeHtml(String(f.value)) + '</span>';
      if (f.raw) html += '<span class="pf-raw">' + escapeHtml(f.raw) + '</span>';
      html += '</div>';
    }
    html += '</div>';
  }

  html += '<div class="detail-field full-width"><span class="label">Raw Data</span><div class="hex-data">' + escapeHtml(d.rawHex) + '</div></div>';

  detailContent.innerHTML = html;
  detailTitle.textContent = '#' + pkt.index + ' ' + d.name;
  detailPanel.classList.remove('hidden');
  document.body.classList.add('detail-open');
}

function detailField(label, value) {
  return '<div class="detail-field"><span class="label">' + escapeHtml(label) + '</span><span class="value">' + value + '</span></div>';
}

scrollBackBtn.addEventListener('click', function() {
  if (selectedIndex === -1) return;
  const idx = filteredPackets.findIndex(function(p) { return p.index === selectedIndex; });
  if (idx === -1) return;
  const rowTop = idx * ROW_HEIGHT;
  const target = rowTop - viewportHeight / 2 + ROW_HEIGHT / 2;
  tableContainer.scrollTop = Math.max(0, target);
});

function updateScrollBackBtn() {
  if (selectedIndex === -1) {
    scrollBackBtn.classList.remove('visible');
    return;
  }
  const idx = filteredPackets.findIndex(function(p) { return p.index === selectedIndex; });
  if (idx === -1) {
    scrollBackBtn.classList.remove('visible');
    return;
  }
  const rowTop = idx * ROW_HEIGHT;
  const viewTop = scrollTop;
  const viewBottom = scrollTop + viewportHeight;
  if (rowTop >= viewTop && rowTop + ROW_HEIGHT <= viewBottom) {
    scrollBackBtn.classList.remove('visible');
  } else {
    scrollBackBtn.classList.add('visible');
  }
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
  const actionVal = filterAction.value;

  currentRegex = null;
  if (searchVal) {
    try {
      currentRegex = new RegExp(searchVal, 'gi');
    } catch (e) {
      const escaped = searchVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      currentRegex = new RegExp(escaped, 'gi');
    }
  }

  // Scan opcodes: standard + extended + vendor + APCF
  const SCAN_OPCODES = [
    0x200A, 0x200B,           // LE_Set_Scan_Parameters, LE_Set_Scan_Enable
    0x2030, 0x2031,           // LE_Set_Extended_Scan_Parameters, LE_Set_Extended_Scan_Enable
    0xFC67, 0xFC69,           // LE_Write_Scan_Parameters, LE_Read_Scan_Parameters
    0xFC77, 0xFC78,           // LE_Write/Read_Extended_Scan_Parameters
    0xFCAC, 0xFCAD,           // LE_Write/Read_Scan_Parameters_Extended
    0xFC90,                   // LE_Write_SCAN_Parameters_Extended
    0xFD57,                   // LE_APCF_Command
  ];
  // Advertise opcodes: standard + extended + vendor
  const ADV_OPCODES = [
    0x2005, 0x2006, 0x2007, 0x2008, 0x2009, // Parameters, Tx_Power, Data, Scan_Response, Enable
    0x2020, 0x2021, 0x2023, 0x2025,         // Extended: Random_Addr, Parameters, Scan_Response, Enable
    0xFC5B,                   // LE_Set_Advertising_Parameters_Dual
    0xFC5D,                   // LE_Write_ADVERTISING_Parameters_Extended
    0xFC75, 0xFC76,           // LE_Write/Read_Extended_Advertising_Parameters
    0xFCA7,                   // LE_Set_Advertising_Parameters_Extended
  ];

  let actionOpcodes = null;
  if (actionVal === 'scan-all') actionOpcodes = SCAN_OPCODES;
  else if (actionVal === 'adv-all') actionOpcodes = ADV_OPCODES;

  filteredPackets = allPackets.filter(function(pkt) {
    if (typeVal && pkt.type !== typeVal) return false;
    if (dirVal && pkt.direction !== dirVal) return false;
    if (actionOpcodes !== null) {
      if (!actionOpcodes.includes(pkt.decoded.opcode)) return false;
    }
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

  // Preserve selection if the selected packet is still in filtered results
  if (selectedIndex !== -1) {
    const stillPresent = filteredPackets.some(function(p) { return p.index === selectedIndex; });
    if (!stillPresent) {
      selectedIndex = -1;
      scrollBackBtn.classList.remove('visible');
      detailPanel.classList.add('hidden');
      document.body.classList.remove('detail-open');
    }
  }

  lastRenderStart = -1;
  lastRenderEnd = -1;
  scrollTop = 0;
  tableContainer.scrollTop = 0;

  // Scroll to the selected packet if still present
  if (selectedIndex !== -1) {
    const idx = filteredPackets.findIndex(function(p) { return p.index === selectedIndex; });
    if (idx !== -1) {
      const rowTop = idx * ROW_HEIGHT;
      const target = rowTop - viewportHeight / 2 + ROW_HEIGHT / 2;
      scrollTop = Math.max(0, target);
      tableContainer.scrollTop = scrollTop;
    }
  }

  renderVisible();
  updateCount();
}

export function getFilteredPackets() {
  return filteredPackets;
}
