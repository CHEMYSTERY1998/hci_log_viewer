// js/app.js

import { parseBtsnoop, isBtsnoopFile } from './btsnoop-parser.js';
import { parseHcidump, isHcidumpText } from './hcidump-parser.js';
import { decodePacket } from './hci-decoder.js';
import { setPackets, applyFilter, getFilteredPackets } from './renderer.js';
import { exportJSON, exportCSV } from './exporter.js';

// DOM elements
var fileInput = document.getElementById('file-input');
var uploadLabel = document.getElementById('upload-label');
var dropZone = document.getElementById('drop-zone');
var filterBar = document.getElementById('filter-bar');
var tableContainer = document.getElementById('table-container');
var exportControls = document.getElementById('export-controls');
var filterTypeEl = document.getElementById('filter-type');
var filterDirEl = document.getElementById('filter-direction');
var filterSearchEl = document.getElementById('filter-search');
var btnExportJson = document.getElementById('btn-export-json');
var btnExportCsv = document.getElementById('btn-export-csv');
var detailPanel = document.getElementById('detail-panel');

// File handling
fileInput.addEventListener('change', function(e) {
  if (e.target.files.length > 0) {
    loadFile(e.target.files[0]);
  }
});

// Drag and drop on drop zone
dropZone.addEventListener('dragover', function(e) {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', function() {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', function(e) {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer.files.length > 0) {
    loadFile(e.dataTransfer.files[0]);
  }
});

// Also allow drop on whole page when file is loaded
document.body.addEventListener('dragover', function(e) {
  e.preventDefault();
});

document.body.addEventListener('drop', function(e) {
  e.preventDefault();
  if (e.dataTransfer.files.length > 0) {
    loadFile(e.dataTransfer.files[0]);
  }
});

// Filters
filterTypeEl.addEventListener('change', applyFilter);
filterDirEl.addEventListener('change', applyFilter);
filterSearchEl.addEventListener('input', debounce(applyFilter, 200));

// Export
btnExportJson.addEventListener('click', function() {
  exportJSON(getFilteredPackets());
});

btnExportCsv.addEventListener('click', function() {
  exportCSV(getFilteredPackets());
});

// Keyboard shortcuts
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') {
    detailPanel.classList.add('hidden');
    document.body.classList.remove('detail-open');
  }
});

async function loadFile(file) {
  var packets;

  try {
    var buffer = await file.arrayBuffer();

    if (isBtsnoopFile(buffer)) {
      packets = parseBtsnoop(buffer);
    } else {
      var text = await file.text();
      if (isHcidumpText(text)) {
        packets = parseHcidump(text);
      } else {
        alert('无法识别的日志格式。请提供 BTSnoop 或 hcidump 格式的文件。');
        return;
      }
    }

    // Decode all packets
    packets.forEach(function(pkt) { decodePacket(pkt); });

    // Update UI
    uploadLabel.textContent = file.name;
    document.body.classList.add('loaded');
    dropZone.classList.add('hidden');
    filterBar.classList.remove('hidden');
    tableContainer.classList.remove('hidden');
    exportControls.classList.remove('hidden');
    detailPanel.classList.add('hidden');
    document.body.classList.remove('detail-open');

    // Reset filters
    filterTypeEl.value = '';
    filterDirEl.value = '';
    filterSearchEl.value = '';

    // Render
    setPackets(packets);

  } catch (err) {
    console.error('解析文件失败:', err);
    alert('解析文件失败: ' + err.message);
  }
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
