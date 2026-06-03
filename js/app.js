// js/app.js

import { loadHCIFromFile } from './hci-analyzer.js';
import { setPackets, applyFilter, getFilteredPackets } from './renderer.js';
import { exportJSON, exportCSV } from './exporter.js';

// Tauri: listen for file-open events (double-click .log file)
async function setupTauriFileOpen() {
  if (typeof window.__TAURI__ === 'undefined') return;
  try {
    const { event, fs } = window.__TAURI_CORE || window.__TAURI__;
    await event.listen('open-file', (e) => {
      loadFileFromPath(e.payload);
    });
  } catch (e) {
    console.error('Tauri setup failed:', e);
  }
}

async function loadFileFromPath(filePath) {
  if (typeof window.__TAURI__ === 'undefined') return;
  try {
    const { fs } = window.__TAURI_CORE || window.__TAURI__;
    const content = await fs.readFile(filePath);
    const blob = new Blob([content]);
    const fileName = filePath.split(/[\\/]/).pop();
    const file = new File([blob], fileName, { type: 'application/octet-stream' });
    await loadFile(file);
    updateUI();
    renderFileTabs();
    mergeAndRender();
  } catch (e) {
    console.error('Failed to load file:', e);
  }
}

setupTauriFileOpen();

// DOM elements
var fileInput = document.getElementById('file-input');
var uploadLabel = document.getElementById('upload-label');
var dropZone = document.getElementById('drop-zone');
var fileTabs = document.getElementById('file-tabs');
var filterBar = document.getElementById('filter-bar');
var tableContainer = document.getElementById('table-container');
var exportControls = document.getElementById('export-controls');
var filterTypeEl = document.getElementById('filter-type');
var filterDirEl = document.getElementById('filter-direction');
var filterSearchEl = document.getElementById('filter-search');
var filterActionEl = document.getElementById('filter-action');
var btnExportJson = document.getElementById('btn-export-json');
var btnExportCsv = document.getElementById('btn-export-csv');
var btnClearAll = document.getElementById('btn-clear-all');
var detailPanel = document.getElementById('detail-panel');
var tabSelectAll = document.getElementById('tab-select-all');

// State
var fileEntries = []; // { id, name, packets, selected }
var globalIndex = 0;
var fileSeq = 0;
var pendingFiles = new Set(); // track names being loaded (sync dedup)

// File input
fileInput.addEventListener('change', function(e) {
  if (e.target.files.length > 0) {
    loadMultipleFiles(Array.from(e.target.files));
  }
});

// Prevent default drag behavior on the entire document
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(function(eventName) {
  document.addEventListener(eventName, function(e) {
    e.preventDefault();
    e.stopPropagation();
  });
});

// Drop zone visual feedback
dropZone.addEventListener('dragenter', function() {
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragover', function() {
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', function() {
  dropZone.classList.remove('drag-over');
});

// Handle file drop on the entire document
document.addEventListener('drop', function(e) {
  dropZone.classList.remove('drag-over');
  // Inline script may have already saved dropped files
  var files = (window.__droppedFiles && window.__droppedFiles.length > 0)
    ? window.__droppedFiles
    : (e.dataTransfer ? Array.from(e.dataTransfer.files) : []);
  window.__droppedFiles = null;
  if (files.length > 0) {
    loadMultipleFiles(files);
  }
});

// Filters
filterTypeEl.addEventListener('change', applyFilter);
filterDirEl.addEventListener('change', applyFilter);
filterActionEl.addEventListener('change', applyFilter);
filterSearchEl.addEventListener('input', debounce(applyFilter, 200));

// "Select All" checkbox
tabSelectAll.addEventListener('change', function() {
  var checked = tabSelectAll.checked;
  fileEntries.forEach(function(entry) {
    entry.selected = checked;
  });
  renderFileTabs();
  mergeAndRender();
});

// Export
btnExportJson.addEventListener('click', function() {
  exportJSON(getFilteredPackets());
});

btnExportCsv.addEventListener('click', function() {
  exportCSV(getFilteredPackets());
});

// Clear all files
btnClearAll.addEventListener('click', function() {
  fileEntries = [];
  globalIndex = 0;
  document.body.classList.remove('loaded');
  dropZone.classList.remove('hidden');
  fileTabs.classList.add('hidden');
  filterBar.classList.add('hidden');
  tableContainer.classList.add('hidden');
  exportControls.classList.add('hidden');
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');
  uploadLabel.textContent = '选择日志文件';
  filterTypeEl.value = '';
  filterDirEl.value = '';
  filterSearchEl.value = '';
  filterActionEl.value = '';
  var tabs = fileTabs.querySelectorAll('.file-tab-item');
  tabs.forEach(function(el) { el.remove(); });
  tabSelectAll.checked = true;
  setPackets([]);
});

// Detail panel close button
document.getElementById('detail-close').addEventListener('click', function() {
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');
});

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    detailPanel.classList.add('hidden');
    document.body.classList.remove('detail-open');
  }
});

async function loadMultipleFiles(files) {
  for (var i = 0; i < files.length; i++) {
    await loadFile(files[i]);
  }
  updateUI();
  renderFileTabs();
  mergeAndRender();
}

async function loadFile(file) {
  // Skip if file with same name already loaded or currently loading
  if (fileEntries.some(function(e) { return e.name === file.name; })) return;
  if (pendingFiles.has(file.name)) return;
  pendingFiles.add(file.name);

  try {
    var result = await loadHCIFromFile(file);
    var packets = result.packets;

    // Re-assign global indices (loadHCIFromFile assigns per-file 1-based)
    packets.forEach(function(pkt) {
      pkt.index = ++globalIndex;
    });

    fileEntries.push({
      id: ++fileSeq,
      name: file.name,
      packets: packets,
      selected: true
    });

  } catch (err) {
    console.error('解析文件失败:', err);
    alert('解析文件失败 ' + file.name + ': ' + err.message);
  } finally {
    pendingFiles.delete(file.name);
  }
}

function updateUI() {
  document.body.classList.add('loaded');
  dropZone.classList.add('hidden');
  fileTabs.classList.remove('hidden');
  filterBar.classList.remove('hidden');
  tableContainer.classList.remove('hidden');
  exportControls.classList.remove('hidden');
  detailPanel.classList.add('hidden');
  document.body.classList.remove('detail-open');

  // Update upload label
  if (fileEntries.length === 1) {
    uploadLabel.textContent = fileEntries[0].name;
  } else {
    uploadLabel.textContent = fileEntries.length + ' 个文件';
  }

  // Reset filters
  filterTypeEl.value = '';
  filterDirEl.value = '';
  filterSearchEl.value = '';
  filterActionEl.value = '';
}

function renderFileTabs() {
  var existingTabs = fileTabs.querySelectorAll('.file-tab-item');
  existingTabs.forEach(function(el) { el.remove(); });

  // Count name occurrences for disambiguation
  var nameCount = {};
  fileEntries.forEach(function(e) {
    nameCount[e.name] = (nameCount[e.name] || 0) + 1;
  });
  var nameIdx = {};

  fileEntries.forEach(function(entry) {
    var label = document.createElement('label');
    label.className = 'file-tab file-tab-item' + (entry.selected ? ' active' : '');

    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = entry.selected;
    cb.addEventListener('change', function() {
      entry.selected = cb.checked;
      label.classList.toggle('active', entry.selected);
      syncSelectAll();
      mergeAndRender();
    });

    var span = document.createElement('span');
    if (nameCount[entry.name] > 1) {
      nameIdx[entry.name] = (nameIdx[entry.name] || 0) + 1;
      span.textContent = entry.name + ' #' + nameIdx[entry.name];
    } else {
      span.textContent = entry.name;
    }

    var count = document.createElement('span');
    count.className = 'pkt-count';
    count.textContent = '(' + entry.packets.length + ')';

    label.appendChild(cb);
    label.appendChild(span);
    label.appendChild(count);
    fileTabs.appendChild(label);
  });

  syncSelectAll();
}

function syncSelectAll() {
  if (fileEntries.length === 0) return;
  var allSelected = fileEntries.every(function(e) { return e.selected; });
  tabSelectAll.checked = allSelected;
}

function mergeAndRender() {
  var merged = [];
  fileEntries.forEach(function(entry) {
    if (entry.selected) {
      merged = merged.concat(entry.packets);
    }
  });

  // Sort by global index to maintain order
  merged.sort(function(a, b) { return a.index - b.index; });

  setPackets(merged);
}

function debounce(fn, delay) {
  var timer;
  return function() {
    var args = arguments;
    var self = this;
    clearTimeout(timer);
    timer = setTimeout(function() { fn.apply(self, args); }, delay);
  };
}
