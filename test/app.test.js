import { describe, it, expect, vi } from 'vitest';
import { parseBtsnoop, isBtsnoopFile } from '../js/btsnoop-parser.js';
import { parseHcidump, isHcidumpText } from '../js/hcidump-parser.js';
import { decodePacket } from '../js/hci-decoder.js';

// Helper: build a minimal BTSnoop ArrayBuffer
function buildBtsnoop(records) {
  const headerSize = 16;
  const recordHeaderSize = 24;
  let totalSize = headerSize;
  for (const r of records) {
    totalSize += recordHeaderSize + r.data.length;
  }
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  view.setBigUint64(0, 0x6274736e6f6f7000n, false);
  view.setUint32(8, 1, false);
  view.setUint32(12, 1002, false);
  let offset = headerSize;
  for (const r of records) {
    const len = r.data.length;
    view.setUint32(offset, len, false);
    view.setUint32(offset + 4, len, false);
    view.setUint32(offset + 8, r.flags || 0, false);
    view.setUint32(offset + 12, 0, false);
    view.setUint32(offset + 16, r.tsHigh || 0, false);
    view.setUint32(offset + 20, r.tsLow || 0, false);
    offset += recordHeaderSize;
    bytes.set(r.data, offset);
    offset += len;
  }
  return buf;
}

// Simulate a File-like object with arrayBuffer() and text()
function mockFile(content, name) {
  return {
    name,
    arrayBuffer: async () =>
      content instanceof ArrayBuffer ? content : new TextEncoder().encode(content).buffer,
    text: async () =>
      typeof content === 'string' ? content : new TextDecoder().decode(content),
  };
}

// Replicate the loadFile pipeline from app.js
async function simulateLoadFile(file) {
  var buffer = await file.arrayBuffer();
  var packets;

  if (isBtsnoopFile(buffer)) {
    packets = parseBtsnoop(buffer);
  } else {
    var text = await file.text();
    if (isHcidumpText(text)) {
      packets = parseHcidump(text);
    } else {
      throw new Error('无法识别的日志格式: ' + file.name);
    }
  }

  packets.forEach(function(pkt) {
    decodePacket(pkt);
  });

  return packets;
}

describe('loadFile pipeline', () => {
  it('parses a BTSnoop binary file via arrayBuffer', async () => {
    const hciData = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const buf = buildBtsnoop([{ data: hciData, flags: 0 }]);
    const file = mockFile(buf, 'hci.log');

    const packets = await simulateLoadFile(file);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('Command');
    expect(packets[0].direction).toBe('Send');
    expect(packets[0].decoded).toBeDefined();
  });

  it('falls back to hcidump text when not BTSnoop', async () => {
    const text = '> HCI Command: Reset (0x0C03)\n  03 0C 00';
    const file = mockFile(text, 'hcidump.txt');

    const packets = await simulateLoadFile(file);

    expect(packets.length).toBeGreaterThanOrEqual(1);
    expect(packets[0].type).toBe('Command');
  });

  it('throws for unrecognized format', async () => {
    const file = mockFile('this is not a log file at all', 'random.txt');

    await expect(simulateLoadFile(file)).rejects.toThrow('无法识别的日志格式');
  });

  it('calls file.arrayBuffer() before checking format (regression)', async () => {
    const hciData = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const buf = buildBtsnoop([{ data: hciData, flags: 0 }]);
    const file = mockFile(buf, 'test.log');

    let arrayBufferCalled = false;
    const originalArrayBuffer = file.arrayBuffer.bind(file);
    file.arrayBuffer = async () => {
      arrayBufferCalled = true;
      return originalArrayBuffer();
    };

    await simulateLoadFile(file);

    expect(arrayBufferCalled).toBe(true);
  });

  it('decodes all parsed packets', async () => {
    const hciData1 = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const hciData2 = new Uint8Array([0x01, 0x01, 0x04, 0x00]);
    const buf = buildBtsnoop([
      { data: hciData1, flags: 0 },
      { data: hciData2, flags: 0 },
    ]);
    const file = mockFile(buf, 'multi.log');

    const packets = await simulateLoadFile(file);

    expect(packets).toHaveLength(2);
    packets.forEach(function(pkt) {
      expect(pkt.decoded).toBeDefined();
      expect(pkt.decoded.rawHex).toBeDefined();
    });
  });
});

describe('loadMultipleFiles dedup', () => {
  it('skips files with duplicate names', async () => {
    var loaded = [];
    var entries = [];

    async function loadOne(file) {
      if (entries.some(function(e) { return e.name === file.name; })) return;
      var packets = await simulateLoadFile(file);
      entries.push({ name: file.name, packets: packets });
      loaded.push(file.name);
    }

    const hciData = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const buf = buildBtsnoop([{ data: hciData, flags: 0 }]);
    const file1 = mockFile(buf, 'a.log');
    const file2 = mockFile(buf, 'a.log');
    const file3 = mockFile(buf, 'b.log');

    await loadOne(file1);
    await loadOne(file2);
    await loadOne(file3);

    expect(loaded).toEqual(['a.log', 'b.log']);
    expect(entries).toHaveLength(2);
  });

  it('skips same-name file when concurrent loads race (drop event bubbling bug)', async () => {
    // Simulates the bug: dropZone and body both fire loadMultipleFiles simultaneously.
    // Before the fix, both calls passed the dedup check because fileEntries was empty
    // when both started their async loadFile.
    var fileEntries = [];
    var globalIndex = 0;
    var fileSeq = 0;
    var pendingFiles = new Set();

    async function loadFile(file) {
      if (fileEntries.some(function(e) { return e.name === file.name; })) return;
      if (pendingFiles.has(file.name)) return;
      pendingFiles.add(file.name);
      try {
        var buffer = await file.arrayBuffer();
        var packets = parseBtsnoop(buffer);
        packets.forEach(function(pkt) {
          pkt.index = ++globalIndex;
          pkt.fileName = file.name;
          decodePacket(pkt);
        });
        fileEntries.push({
          id: ++fileSeq,
          name: file.name,
          packets: packets,
          selected: true,
        });
      } finally {
        pendingFiles.delete(file.name);
      }
    }

    async function loadMultipleFiles(files) {
      for (var i = 0; i < files.length; i++) {
        await loadFile(files[i]);
      }
    }

    const hciData = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const buf = buildBtsnoop([{ data: hciData, flags: 0 }]);
    const file = mockFile(buf, 'test.log');
    const files = [file];

    // Simulate two concurrent calls (dropZone + body both firing)
    var p1 = loadMultipleFiles(files);
    var p2 = loadMultipleFiles(files);
    await Promise.all([p1, p2]);

    expect(fileEntries).toHaveLength(1);
    expect(fileEntries[0].name).toBe('test.log');
  });

  it('loads different files concurrently without dedup', async () => {
    var fileEntries = [];
    var globalIndex = 0;
    var fileSeq = 0;

    async function loadFile(file) {
      if (fileEntries.some(function(e) { return e.name === file.name; })) return;
      var buffer = await file.arrayBuffer();
      var packets = parseBtsnoop(buffer);
      packets.forEach(function(pkt) {
        pkt.index = ++globalIndex;
        pkt.fileName = file.name;
        decodePacket(pkt);
      });
      fileEntries.push({
        id: ++fileSeq,
        name: file.name,
        packets: packets,
        selected: true,
      });
    }

    async function loadMultipleFiles(files) {
      for (var i = 0; i < files.length; i++) {
        await loadFile(files[i]);
      }
    }

    const hciData = new Uint8Array([0x01, 0x03, 0x0c, 0x00]);
    const buf = buildBtsnoop([{ data: hciData, flags: 0 }]);
    const file1 = mockFile(buf, 'a.log');
    const file2 = mockFile(buf, 'b.log');

    var p1 = loadMultipleFiles([file1]);
    var p2 = loadMultipleFiles([file2]);
    await Promise.all([p1, p2]);

    expect(fileEntries).toHaveLength(2);
    expect(fileEntries.map(function(e) { return e.name; }).sort()).toEqual(['a.log', 'b.log']);
  });
});
