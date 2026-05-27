import { describe, it, expect } from 'vitest';
import {
  loadHCI, filterScan, filterAdvertise, filterAdvReport,
  filterPackets, filterSoftbus, getPacketDetail, packetsToJSON,
  SCAN_OPCODES, ADV_OPCODES, ADV_REPORT_SUBEVENT,
  SOFTBUS_SERVICE_DATA_UUID, SOFTBUS_COMPANY_ID, SOFTBUS_SERVICE_UUID,
  SOFTBUS_SUB_TYPES
} from '../js/hci-analyzer.js';
import { decodePacket } from '../js/hci-decoder.js';

// Helper: build a decoded packet
function makePacket(type, rawData, overrides) {
  const rawHex = Array.from(rawData).map(b => b.toString(16).padStart(2, '0')).join(' ');
  const pkt = {
    index: 1,
    timestamp: 1000,
    absTime: '2025-05-20 14:30:00.000000',
    relativeTime: '0.000000',
    type,
    direction: 'Send',
    length: rawData.length,
    rawData,
    summary: '',
    decoded: { name: '', parameters: {}, rawHex },
  };
  Object.assign(pkt, overrides || {});
  decodePacket(pkt);
  return pkt;
}

// Helper: build a receiver-like packet set
function makeReceiverPackets() {
  // APCF Enable command
  const apcfEnable = makePacket('Command', new Uint8Array([
    0x57, 0xFD, 0x02,  // opcode 0xFD57, length 2
    0x00, 0x01          // APCF Enable = ON
  ]), { index: 1, timestamp: 1000, absTime: '2025-05-20 14:30:00.000000', relativeTime: '0.000000' });

  // APCF Set Filtering Parameters
  const apcfFilter = makePacket('Command', new Uint8Array([
    0x57, 0xFD, 0x0A,
    0x01,              // sub-opcode: Set Filtering Parameters
    0x00,              // action: Add
    0x00,              // filter index: 0
    0x04, 0x00,        // feature selection: Service UUID
    0x00, 0x00,        // list logic
    0x01,              // filter logic: AND
    0x50,              // RSSI high: -80 dBm
    0x00               // delivery mode: Immediate
  ]), { index: 2, timestamp: 1100, absTime: '2025-05-20 14:30:00.100000', relativeTime: '0.100000' });

  // Extended Scan Enable
  const scanEnable = makePacket('Command', new Uint8Array([
    0x31, 0x20, 0x06,  // opcode 0x2031
    0x01,              // enable
    0x00, 0x00, 0x00, 0x00, 0x00  // filter duplicates, duration, period
  ]), { index: 3, timestamp: 1200, absTime: '2025-05-20 14:30:00.200000', relativeTime: '0.200000' });

  // Extended Advertising Report (LE Meta Event)
  // Event header: 0x3E (LE Meta), length, subevent 0x0D
  const advReport = makePacket('Event', new Uint8Array([
    0x3E,              // event code: LE Meta
    0x20,              // parameter total length
    0x0D,              // subevent: Extended Advertising Report
    0x01,              // num reports: 1
    0x01, 0x00,        // event type: Connectable
    0x01,              // address type: Random
    0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF, // peer address
    0x01,              // primary PHY: LE 1M
    0x01,              // secondary PHY: LE 1M
    0xFF,              // SID: N/A
    0xD5,              // TX power: -43 dBm
    0xB7,              // RSSI: -73 dBm
    0x00, 0x00,        // periodic adv interval: None
    0x00,              // direct address type
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // direct address
    0x07,              // data length: 7
    0x03, 0xFF, 0x59, 0x00, 0x01, 0x02, 0x03 // Manufacturer Data (Nordic)
  ]), { index: 4, direction: 'Receive', timestamp: 2000, absTime: '2025-05-20 14:30:01.000000', relativeTime: '1.000000' });

  // LE Connection Complete
  const connComplete = makePacket('Event', new Uint8Array([
    0x3E,              // LE Meta
    0x13,              // param length
    0x01,              // subevent: LE Connection Complete
    0x00,              // status: Success
    0x40, 0x00,        // connection handle
    0x00,              // role: Master
    0x01,              // peer address type: Random
    0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF, // peer address
    0x06, 0x00,        // connection interval
    0x00, 0x00,        // latency
    0x48, 0x00,        // supervision timeout
    0x00               // master clock accuracy
  ]), { index: 5, direction: 'Receive', timestamp: 3000, absTime: '2025-05-20 14:30:02.000000', relativeTime: '2.000000' });

  return [apcfEnable, apcfFilter, scanEnable, advReport, connComplete];
}

// Helper: build a transmitter-like packet set
function makeTransmitterPackets() {
  // LE_Set_Extended_Advertising_Data (0x2037)
  const advData = makePacket('Command', new Uint8Array([
    0x37, 0x20,        // opcode 0x2037
    0x0B,              // param length
    0x04,              // advertising handle
    0x03,              // operation: Complete Data
    0x00,              // fragment preference
    0x07,              // data length
    0x03, 0xFF, 0x59, 0x00, 0x01, 0x02, 0x03 // Manufacturer Data (Nordic)
  ]), { index: 1, timestamp: 500, absTime: '2025-05-20 14:29:59.500000', relativeTime: '0.000000' });

  // LE_Set_Extended_Advertising_Enable (0x2025)
  const advEnable = makePacket('Command', new Uint8Array([
    0x25, 0x20,        // opcode 0x2025
    0x06,              // param length
    0x01,              // enable
    0x01,              // num sets
    0x04,              // handle
    0x00, 0x00, 0x00   // duration, max ext adv events
  ]), { index: 2, timestamp: 600, absTime: '2025-05-20 14:29:59.600000', relativeTime: '0.100000' });

  // LE Connection Complete (slave side)
  const connComplete = makePacket('Event', new Uint8Array([
    0x3E,
    0x13,
    0x01,              // LE Connection Complete
    0x00,              // Success
    0x40, 0x00,
    0x01,              // role: Slave
    0x01,              // address type
    0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF,
    0x06, 0x00,
    0x00, 0x00,
    0x48, 0x00,
    0x00
  ]), { index: 3, direction: 'Receive', timestamp: 3100, absTime: '2025-05-20 14:30:02.100000', relativeTime: '2.600000' });

  return [advData, advEnable, connComplete];
}

describe('hci-analyzer constants', () => {
  it('exports SCAN_OPCODES with expected entries', () => {
    expect(SCAN_OPCODES).toContain(0x200A);
    expect(SCAN_OPCODES).toContain(0x200B);
    expect(SCAN_OPCODES).toContain(0x2030);
    expect(SCAN_OPCODES).toContain(0xFD57);
  });

  it('exports ADV_OPCODES', () => {
    expect(ADV_OPCODES).toEqual([0x2037, 0x2038]);
  });

  it('exports ADV_REPORT_SUBEVENT', () => {
    expect(ADV_REPORT_SUBEVENT).toBe(0x0D);
  });
});

describe('loadHCI from text', () => {
  it('parses hcidump text format', () => {
    const text = '> HCI Command: Reset\n03 0c 00\n> HCI Event: Command Complete\n0e 04 01 03 0c 00';
    const result = loadHCI(text, 'test.log');
    expect(result.format).toBe('hcidump');
    expect(result.packets.length).toBe(2);
    expect(result.packets[0].decoded.name).toBe('Reset');
    expect(result.packets[0].fileName).toBe('test.log');
  });

  it('throws for unrecognized format', () => {
    expect(() => loadHCI('random text that is not a log')).toThrow();
  });
});

describe('filterScan', () => {
  it('filters scan-related packets', () => {
    const packets = makeReceiverPackets();
    const result = filterScan(packets);
    // Should find APCF command (0xFD57) and scan enable (0x2031)
    expect(result.length).toBeGreaterThanOrEqual(2);
    result.forEach(p => {
      expect(SCAN_OPCODES.includes(p.decoded.opcode)).toBe(true);
    });
  });
});

describe('filterAdvertise', () => {
  it('filters advertising data packets', () => {
    const packets = makeTransmitterPackets();
    const result = filterAdvertise(packets);
    expect(result.length).toBe(1);
    expect(result[0].decoded.opcode).toBe(0x2037);
  });
});

describe('filterAdvReport', () => {
  it('filters Extended Advertising Reports', () => {
    const packets = makeReceiverPackets();
    const result = filterAdvReport(packets);
    expect(result.length).toBe(1);
    expect(result[0].decoded.subeventCode).toBe(0x0D);
  });
});

describe('filterPackets generic', () => {
  it('filters by type', () => {
    const packets = makeReceiverPackets();
    const commands = filterPackets(packets, { type: 'Command' });
    commands.forEach(p => expect(p.type).toBe('Command'));
    expect(commands.length).toBeGreaterThan(0);
  });

  it('filters by direction', () => {
    const packets = makeReceiverPackets();
    const received = filterPackets(packets, { direction: 'Receive' });
    received.forEach(p => expect(p.direction).toBe('Receive'));
  });

  it('filters by opcodes', () => {
    const packets = makeTransmitterPackets();
    const result = filterPackets(packets, { opcodes: [0x2037, 0x2038] });
    expect(result.length).toBe(1);
  });

  it('filters by subeventCode', () => {
    const packets = makeReceiverPackets();
    const result = filterPackets(packets, { subeventCode: 0x0D });
    expect(result.length).toBe(1);
  });

  it('filters by search text', () => {
    const packets = makeReceiverPackets();
    const result = filterPackets(packets, { search: 'APCF' });
    expect(result.length).toBeGreaterThan(0);
  });

  it('combined filters', () => {
    const packets = makeReceiverPackets();
    const result = filterPackets(packets, { type: 'Event', subeventCode: 0x0D });
    expect(result.length).toBe(1);
    expect(result[0].type).toBe('Event');
  });
});

describe('getPacketDetail', () => {
  it('returns structured detail', () => {
    const packets = makeTransmitterPackets();
    const detail = getPacketDetail(packets[0]);
    expect(detail.index).toBe(1);
    expect(detail.type).toBe('Command');
    expect(detail.opcode).toBe(0x2037);
    expect(detail.name).toBe('LE_Set_Extended_Advertising_Data');
    expect(detail.fields).toBeInstanceOf(Array);
    expect(detail.rawHex).toBeTruthy();
  });
});

describe('packetsToJSON', () => {
  it('converts packet array to JSON', () => {
    const packets = makeTransmitterPackets();
    const json = packetsToJSON(packets);
    expect(json.length).toBe(packets.length);
    json.forEach(item => {
      expect(item).toHaveProperty('index');
      expect(item).toHaveProperty('name');
      expect(item).toHaveProperty('fields');
    });
  });
});

describe('role identification', () => {
  it('identifies receiver by advertising reports', () => {
    const rxPackets = makeReceiverPackets();
    const advReports = filterAdvReport(rxPackets).length;
    expect(advReports).toBeGreaterThan(0);
  });

  it('identifies transmitter by advertising data', () => {
    const txPackets = makeTransmitterPackets();
    const advData = filterAdvertise(txPackets).length;
    expect(advData).toBeGreaterThan(0);
  });
});

describe('time sync via connection events', () => {
  it('finds connection events in receiver packets', () => {
    const rxPackets = makeReceiverPackets();
    const connEvents = rxPackets.filter(p => {
      return p.type === 'Event' && (p.decoded.subeventCode === 0x01 || p.decoded.subeventCode === 0x0A);
    });
    expect(connEvents.length).toBe(1);
    expect(connEvents[0].decoded.parameters['Peer Address']).toBeTruthy();
  });

  it('finds connection events in transmitter packets', () => {
    const txPackets = makeTransmitterPackets();
    const connEvents = txPackets.filter(p => {
      return p.type === 'Event' && (p.decoded.subeventCode === 0x01 || p.decoded.subeventCode === 0x0A);
    });
    expect(connEvents.length).toBe(1);
  });
});

// ── SoftBus tests ──

function makeSoftbusAdvDataPkt(subBizBytes) {
  // LE_Set_Extended_Advertising_Data with Service Data UUID 0xFDEE
  const adData = [0xEE, 0xFD, ...subBizBytes, 0x00, 0x00];
  const adStruct = [adData.length + 1, 0x16, ...adData]; // type 0x16 = Service Data
  return makePacket('Command', new Uint8Array([
    0x37, 0x20,                        // opcode 0x2037
    adStruct.length + 4,               // param length
    0x04,                              // advertising handle
    0x03,                              // operation: Complete Data
    0x00,                              // fragment preference
    adStruct.length,                   // data length
    ...adStruct
  ]), { index: 10, timestamp: 5000, absTime: '2025-05-20 14:30:05.000000', relativeTime: '5.000000' });
}

function makeSoftbusAdvReportPkt(subBizBytes) {
  const adData = [0xEE, 0xFD, ...subBizBytes, 0x00, 0x00];
  const adStruct = [adData.length + 1, 0x16, ...adData];
  return makePacket('Event', new Uint8Array([
    0x3E,
    0x20 + adStruct.length,
    0x0D,                              // subevent: Extended Advertising Report
    0x01,
    0x01, 0x00,
    0x01,
    0x11, 0x22, 0x33, 0x44, 0x55, 0x66,
    0x01, 0x01, 0xFF, 0xD5, 0xB7,
    0x00, 0x00,
    0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    adStruct.length,
    ...adStruct
  ]), { index: 11, direction: 'Receive', timestamp: 6000, absTime: '2025-05-20 14:30:06.000000', relativeTime: '6.000000' });
}

function makeNonSoftbusPkt() {
  return makePacket('Command', new Uint8Array([
    0x37, 0x20,
    0x0B,
    0x04, 0x03, 0x00,
    0x07,
    0x03, 0xFF, 0x59, 0x00, 0x01, 0x02, 0x03
  ]), { index: 12, timestamp: 7000, absTime: '2025-05-20 14:30:07.000000', relativeTime: '7.000000' });
}

describe('SoftBus constants', () => {
  it('exports expected constants', () => {
    expect(SOFTBUS_SERVICE_DATA_UUID).toBe(0xFDEE);
    expect(SOFTBUS_COMPANY_ID).toBe(0x027D);
    expect(SOFTBUS_SERVICE_UUID).toBe(0xFE35);
  });

  it('exports sub-type map with known entries', () => {
    expect(SOFTBUS_SUB_TYPES['0x0605']).toBe('组网心跳');
    expect(SOFTBUS_SUB_TYPES['0x0102']).toBe('虚连接');
    expect(SOFTBUS_SUB_TYPES['0x0106']).toBe('碰一碰');
    expect(Object.keys(SOFTBUS_SUB_TYPES).length).toBeGreaterThanOrEqual(9);
  });
});

describe('SoftBus AD structure detection', () => {
  it('detects SoftBus Service Data in Command packet', () => {
    const pkt = makeSoftbusAdvDataPkt([0x06, 0x05]); // bytes [0x06, 0x05] → big-endian 0x0605 (组网心跳)
    const softbusFields = pkt.decoded.fields.filter(f => f.name && f.name.includes('软总线业务'));
    expect(softbusFields.length).toBeGreaterThan(0);
    expect(softbusFields[0].value).toContain('组网心跳');
  });

  it('detects SoftBus Service Data in Event report', () => {
    const pkt = makeSoftbusAdvReportPkt([0x01, 0x01]); // bytes [0x01, 0x01] → big-endian 0x0101 (靠近发现)
    const softbusFields = pkt.decoded.fields.filter(f => f.name && f.name.includes('软总线业务'));
    expect(softbusFields.length).toBeGreaterThan(0);
    expect(softbusFields[0].value).toContain('靠近发现');
  });

  it('sets _softbusType in decoded parameters', () => {
    const pkt = makeSoftbusAdvDataPkt([0x06, 0x05]);
    expect(pkt.decoded.parameters._softbusType).toBe('组网心跳');
  });

  it('appends business name to summary', () => {
    const pkt = makeSoftbusAdvDataPkt([0x06, 0x05]);
    expect(pkt.summary).toContain('组网心跳');
  });

  it('handles unknown sub-type code', () => {
    const pkt = makeSoftbusAdvDataPkt([0xAA, 0xBB]);
    const softbusFields = pkt.decoded.fields.filter(f => f.name && f.name.includes('软总线业务'));
    expect(softbusFields.length).toBeGreaterThan(0);
    expect(softbusFields[0].value).toContain('0xaabb');
  });

  it('does not detect softbus in non-softbus packet', () => {
    const pkt = makeNonSoftbusPkt();
    const softbusFields = pkt.decoded.fields.filter(f => f.name && f.name.includes('软总线业务'));
    expect(softbusFields.length).toBe(0);
    expect(pkt.decoded.parameters._softbusType).toBeUndefined();
  });
});

describe('filterSoftbus', () => {
  it('filters softbus packets from mixed set', () => {
    const packets = [
      makeSoftbusAdvDataPkt([0x05, 0x06]),
      makeNonSoftbusPkt(),
      makeSoftbusAdvReportPkt([0x01, 0x01]),
    ];
    const result = filterSoftbus(packets);
    expect(result.length).toBe(2);
    expect(result.every(p => p.decoded.parameters._softbusType || p.decoded.fields.some(f => f.name && f.name.includes('软总线业务')))).toBe(true);
  });

  it('returns empty array for non-softbus packets', () => {
    const packets = makeReceiverPackets();
    const result = filterSoftbus(packets);
    expect(result.length).toBe(0);
  });
});
