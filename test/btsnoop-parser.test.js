import { describe, it, expect } from 'vitest';
import { parseBtsnoop, isBtsnoopFile } from '../js/btsnoop-parser.js';

// Helper: build a minimal btsnoop ArrayBuffer
function buildBtsnoop(records, datalinkType = 1002) {
  // File header: magic(8) + version(4) + datalink(4) = 16 bytes
  const headerSize = 16;
  const recordHeaderSize = 24;
  let totalSize = headerSize;
  for (const r of records) {
    totalSize += recordHeaderSize + r.data.length;
  }

  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // Magic: "btsnoop\0" = 0x6274736e6f6f7000
  view.setBigUint64(0, 0x6274736e6f6f7000n, false);
  // Version = 1
  view.setUint32(8, 1, false);
  // Datalink type
  view.setUint32(12, datalinkType, false);

  let offset = headerSize;
  for (const r of records) {
    const len = r.data.length;
    view.setUint32(offset, len, false);      // original_length
    view.setUint32(offset + 4, len, false);  // included_length
    view.setUint32(offset + 8, r.flags || 0, false); // flags
    view.setUint32(offset + 12, 0, false);   // drops
    view.setUint32(offset + 16, r.tsHigh || 0, false);
    view.setUint32(offset + 20, r.tsLow || 0, false);
    offset += recordHeaderSize;
    bytes.set(r.data, offset);
    offset += len;
  }

  return buf;
}

// BTSnoop epoch: microseconds from 0000-01-01 to 1970-01-01
const BTSNOOP_EPOCH_US = 62168256000000000n;

// Convert a Unix timestamp in ms to btsnoop high/low uint32
function btsnoopTimestamp(unixMs) {
  const us = BigInt(unixMs) * 1000n + BTSNOOP_EPOCH_US;
  return {
    tsHigh: Number(us >> 32n),
    tsLow: Number(us & 0xFFFFFFFFn),
  };
}

describe('isBtsnoopFile', () => {
  it('returns true for valid btsnoop magic', () => {
    const buf = buildBtsnoop([]);
    expect(isBtsnoopFile(buf)).toBe(true);
  });

  it('returns false for invalid magic', () => {
    const buf = new ArrayBuffer(16);
    const view = new DataView(buf);
    view.setBigUint64(0, 0x0000000000000000n, false);
    expect(isBtsnoopFile(buf)).toBe(false);
  });

  it('returns false for buffer smaller than 16 bytes', () => {
    const buf = new ArrayBuffer(8);
    expect(isBtsnoopFile(buf)).toBe(false);
  });
});

describe('parseBtsnoop', () => {
  it('throws on invalid magic', () => {
    const buf = new ArrayBuffer(16);
    expect(() => parseBtsnoop(buf)).toThrow('Not a valid BTSnoop file');
  });

  it('parses an empty file (no records)', () => {
    const buf = buildBtsnoop([]);
    const packets = parseBtsnoop(buf);
    expect(packets).toEqual([]);
  });

  it('parses a single H4 Command packet (type=1)', () => {
    // HCI Reset: opcode 0x0C03, no params
    // H4 frame: [0x01, 0x03, 0x0C, 0x00]
    const hciData = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 0, ...ts }]);
    const packets = parseBtsnoop(buf);

    expect(packets).toHaveLength(1);
    const p = packets[0];
    expect(p.type).toBe('Command');
    expect(p.direction).toBe('Send');
    expect(p.index).toBe(1);
    expect(p.length).toBe(3); // H4 type byte stripped
    expect(p.relativeTime).toBe('0.000000');
  });

  it('parses a received H4 Event packet (type=4, flags=1)', () => {
    // H4 Event: [0x04, event_code, param_len, ...params]
    const hciData = new Uint8Array([0x04, 0x0E, 0x04, 0x01, 0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 1, ...ts }]);
    const packets = parseBtsnoop(buf);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('Event');
    expect(packets[0].direction).toBe('Receive');
  });

  it('parses H4 ACL packet (type=2)', () => {
    const hciData = new Uint8Array([0x02, 0x00, 0x00, 0x04, 0x00, 0x01, 0x02, 0x03]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 0, ...ts }]);
    const packets = parseBtsnoop(buf);

    expect(packets[0].type).toBe('ACL');
  });

  it('parses H4 SCO packet (type=3)', () => {
    const hciData = new Uint8Array([0x03, 0x00, 0x00, 0x02, 0xAB, 0xCD]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 0, ...ts }]);
    const packets = parseBtsnoop(buf);

    expect(packets[0].type).toBe('SCO');
  });

  it('calculates relativeTime between packets', () => {
    const hciData1 = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const hciData2 = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const ts1 = btsnoopTimestamp(1000);
    const ts2 = btsnoopTimestamp(2500); // 1.5s later

    const buf = buildBtsnoop([
      { data: hciData1, flags: 0, ...ts1 },
      { data: hciData2, flags: 0, ...ts2 },
    ]);
    const packets = parseBtsnoop(buf);

    expect(packets).toHaveLength(2);
    expect(packets[0].relativeTime).toBe('0.000000');
    expect(packets[1].relativeTime).toBe('1.500000');
  });

  it('assigns sequential indices', () => {
    const hciData = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([
      { data: hciData, flags: 0, ...ts },
      { data: hciData, flags: 0, ...ts },
      { data: hciData, flags: 0, ...ts },
    ]);
    const packets = parseBtsnoop(buf);

    expect(packets.map(p => p.index)).toEqual([1, 2, 3]);
  });

  it('includes absTime with date and time', () => {
    const hciData = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 0, ...ts }]);
    const packets = parseBtsnoop(buf);

    expect(packets[0].absTime).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/);
  });

  it('produces correct rawHex', () => {
    const hciData = new Uint8Array([0x01, 0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    const buf = buildBtsnoop([{ data: hciData, flags: 0, ...ts }]);
    const packets = parseBtsnoop(buf);

    // rawHex should be the HCI data without H4 type byte
    expect(packets[0].decoded.rawHex).toBe('03 0c 00');
  });

  it('handles datalink 1001 (no H4 framing)', () => {
    // datalink 1001: no H4 type byte, type from flags bits 1-2
    const data = new Uint8Array([0x03, 0x0C, 0x00]);
    const ts = btsnoopTimestamp(1000);
    // flags bits 1-2: 00=Command, 01=Event, 10=ACL, 11=SCO
    const buf = buildBtsnoop([{ data, flags: 0b000, ...ts }], 1001);
    const packets = parseBtsnoop(buf);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('Command');
    expect(packets[0].length).toBe(3);
  });
});
