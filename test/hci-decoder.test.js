import { describe, it, expect } from 'vitest';
import { decodePacket } from '../js/hci-decoder.js';

function makePacket(type, rawData) {
  const rawHex = Array.from(rawData).map(b => b.toString(16).padStart(2, '0')).join(' ');
  return {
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
}

describe('decodePacket routing', () => {
  it('routes Command type to decodeCommand', () => {
    const pkt = makePacket('Command', new Uint8Array([0x03, 0x0C, 0x00]));
    decodePacket(pkt);
    expect(pkt.decoded.name).toBe('Reset');
  });

  it('routes Event type to decodeEvent', () => {
    const pkt = makePacket('Event', new Uint8Array([0x0E, 0x04, 0x01, 0x03, 0x0C, 0x00]));
    decodePacket(pkt);
    expect(pkt.decoded.name).toBe('Command_Complete');
  });

  it('routes ACL type to decodeACL', () => {
    const pkt = makePacket('ACL', new Uint8Array([0x00, 0x00, 0x04, 0x00, 0x04, 0x00, 0x01, 0x02]));
    decodePacket(pkt);
    expect(pkt.decoded.name).toBe('ACL Data');
  });

  it('routes SCO type to decodeSCO', () => {
    const pkt = makePacket('SCO', new Uint8Array([0x00, 0x00, 0x02, 0xAB, 0xCD]));
    decodePacket(pkt);
    expect(pkt.decoded.name).toBe('SCO Data');
  });

  it('handles unknown type gracefully', () => {
    const pkt = makePacket('Unknown', new Uint8Array([0x01]));
    decodePacket(pkt);
    expect(pkt.decoded.name).toContain('Unknown');
  });
});

describe('Command decoding', () => {
  it('decodes HCI Reset (0x0C03)', () => {
    const pkt = makePacket('Command', new Uint8Array([0x03, 0x0C, 0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Reset');
    expect(pkt.decoded.opcode).toBe(0x0C03);
    expect(pkt.decoded.ogf).toBe(0x03);
    expect(pkt.decoded.ocf).toBe(0x003);
    expect(pkt.summary).toContain('Reset');
  });

  it('decodes LE Set Advertise Enable (0x2009)', () => {
    const pkt = makePacket('Command', new Uint8Array([0x09, 0x20, 0x01, 0x01]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Set_Advertise_Enable');
    const fields = pkt.decoded.fields;
    const advEnable = fields.find(f => f.name === 'Advertising Enable');
    expect(advEnable).toBeDefined();
    expect(advEnable.value).toContain('Enabled');
  });

  it('decodes Disconnect (0x0406) with handle and reason', () => {
    const pkt = makePacket('Command', new Uint8Array([0x06, 0x04, 0x03, 0x40, 0x00, 0x13]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Disconnect');
    const fields = pkt.decoded.fields;
    const handle = fields.find(f => f.name === 'Connection Handle');
    expect(handle).toBeDefined();
    const reason = fields.find(f => f.name === 'Reason');
    expect(reason).toBeDefined();
  });

  it('decodes LE Create Connection (0x200C)', () => {
    const data = new Uint8Array(28);
    data[0] = 0x0C; data[1] = 0x20; // opcode
    data[2] = 25; // param len
    // params start at byte 3: scan_interval(2) + scan_window(2) + filter_policy(1) + addr_type(1) + addr(6) + ...
    // address at params[6-11] = data[9-14]
    data[9] = 0xAA; data[10] = 0xBB; data[11] = 0xCC; data[12] = 0xDD; data[13] = 0xEE; data[14] = 0xFF;
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Create_Connection');
    const fields = pkt.decoded.fields;
    const peerAddr = fields.find(f => f.name === 'Peer Address');
    expect(peerAddr).toBeDefined();
    expect(peerAddr.value).toContain('FF:EE:DD:CC:BB:AA');
  });

  it('extracts BD_ADDR for commands with address params', () => {
    const data = new Uint8Array([0x05, 0x04, 0x06, 0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF]);
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    expect(pkt.decoded.parameters['BD_ADDR']).toBe('FF:EE:DD:CC:BB:AA');
    expect(pkt.summary).toContain('FF:EE:DD:CC:BB:AA');
  });

  it('handles truncated command (less than 3 bytes)', () => {
    const pkt = makePacket('Command', new Uint8Array([0x03, 0x0C]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toContain('truncated');
  });

  it('handles unknown opcode', () => {
    const pkt = makePacket('Command', new Uint8Array([0xFF, 0xFF, 0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toContain('Unknown_Command');
  });

  it('decodes Broadcom vendor specific (OGF=0x3F)', () => {
    const pkt = makePacket('Command', new Uint8Array([0x00, 0xFC, 0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Write_BD_ADDR');
    expect(pkt.decoded.ogf).toBe(0x3F);
  });
});

describe('Event decoding', () => {
  it('decodes Command Complete (0x0E)', () => {
    // Event: 0x0E, param_len=4, num_pkts=1, opcode=0x0C03, status=0x00
    const pkt = makePacket('Event', new Uint8Array([0x0E, 0x04, 0x01, 0x03, 0x0C, 0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Command_Complete');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Num HCI Command Packets')).toBeDefined();
    expect(fields.find(f => f.name === 'Command Opcode')).toBeDefined();
    expect(fields.find(f => f.name === 'Return Parameters / Status')).toBeDefined();
  });

  it('decodes Command Complete with BD_ADDR (Read BD_ADDR)', () => {
    const data = new Uint8Array([0x0E, 0x0A, 0x01, 0x09, 0x10, 0x00,
      0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.decoded.parameters['BD_ADDR']).toBe('FF:EE:DD:CC:BB:AA');
  });

  it('decodes Command Status (0x0F)', () => {
    const pkt = makePacket('Event', new Uint8Array([0x0F, 0x04, 0x00, 0x01, 0x03, 0x0C]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Command_Status');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Status')).toBeDefined();
  });

  it('decodes Disconnection Complete (0x05)', () => {
    const data = new Uint8Array([0x05, 0x04, 0x00, 0x40, 0x00, 0x13]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('Disconnection_Complete');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Connection Handle')).toBeDefined();
    expect(fields.find(f => f.name === 'Reason')).toBeDefined();
  });

  it('handles truncated event', () => {
    const pkt = makePacket('Event', new Uint8Array([0x0E]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toContain('truncated');
  });
});

describe('LE Meta Event decoding', () => {
  it('decodes LE Connection Complete (subevent 0x01)', () => {
    // Event 0x3E, param_len, subevent=0x01, status, handle, role, addr_type, addr(6), ...
    const data = new Uint8Array(21);
    data[0] = 0x3E; // LE Meta
    data[1] = 19;   // param len
    data[2] = 0x01; // subevent: LE Connection Complete
    data[3] = 0x00; // status: success
    data[4] = 0x01; data[5] = 0x00; // handle
    data[6] = 0x00; // role: master
    data[7] = 0x00; // peer addr type
    // addr: AA:BB:CC:DD:EE:FF (little-endian reversed)
    data[8] = 0xFF; data[9] = 0xEE; data[10] = 0xDD; data[11] = 0xCC; data[12] = 0xBB; data[13] = 0xAA;
    data[14] = 0x06; data[15] = 0x00; // interval
    data[16] = 0x00; data[17] = 0x00; // latency
    data[18] = 0x48; data[19] = 0x00; // supervision timeout
    data[20] = 0x00; // master clock accuracy

    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Connection_Complete');
    expect(pkt.decoded.subeventCode).toBe(0x01);
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Subevent Code')).toBeDefined();
    expect(fields.find(f => f.value && typeof f.value === 'string' && f.value.includes('LE_Connection_Complete'))).toBeDefined();
    expect(pkt.decoded.parameters['Peer Address']).toBe('AA:BB:CC:DD:EE:FF');
  });

  it('decodes LE Advertising Report (subevent 0x02)', () => {
    const data = new Uint8Array([
      0x3E, // LE Meta event
      0x14, // param len (20)
      0x02, // subevent: LE Advertising Report
      0x01, // num reports
      0x00, // event type: ADV_IND
      0x00, // addr type: Public
      0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF, // addr
      0x02, // data len
      0x01, 0x02, // data
      0xC5, // RSSI (-59 dBm)
    ]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Advertising_Report');
    expect(pkt.decoded.subeventCode).toBe(0x02);
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name.includes('Peer Address'))).toBeDefined();
    expect(fields.find(f => f.name.includes('RSSI'))).toBeDefined();
  });

  it('decodes LE PHY Update Complete (subevent 0x0C)', () => {
    const data = new Uint8Array([
      0x3E, 0x05, 0x0C,
      0x00,       // status
      0x01, 0x00, // handle
      0x01,       // TX PHY: LE 1M
      0x02,       // RX PHY: LE 2M
    ]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    const fields = pkt.decoded.fields;
    const txPhy = fields.find(f => f.name === 'TX PHY');
    expect(txPhy).toBeDefined();
    expect(txPhy.value).toBe('LE 1M');
  });
  it('decodes LE Extended Advertising Report (subevent 0x0D) with direct address and AD data', () => {
    // Real packet: LE_Extended_Advertising_Report with Service Data (16-bit UUID)
    const data = new Uint8Array([
      0x3E, // LE Meta event
      0x39, // param len (57)
      0x0D, // subevent: LE Extended Advertising Report
      0x01, // num reports
      0x13, 0x00, // event type
      0x01, // addr type: Random
      0xAC, 0x5F, 0x10, 0xCB, 0xB5, 0x7B, // addr
      0x01, // primary PHY: LE 1M
      0x00, // secondary PHY
      0xFF, // advertising SID: N/A
      0x7F, // TX power: N/A
      0xBA, // RSSI: -70 dBm
      0x00, 0x00, // periodic adv interval
      0xFF, // direct addr type
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, // direct addr
      0x1F, // data length: 31
      // AD structures:
      0x02, 0x01, 0x02, // Flags: LE General Discoverable
      0x1B, // length 27
      0x16, // Service Data (16-bit UUID)
      0xEE, 0xFD, // UUID: 0xFDEE
      0x06, 0x05, 0xA8, 0x8E, 0x9A, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x02, 0x0E, 0x96, 0x16, 0x68, 0x12, 0x50, 0x86, 0x47, 0x79, 0x01, 0x0B, 0x17, 0x02,
    ]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Extended_Advertising_Report');
    expect(pkt.decoded.subeventCode).toBe(0x0D);
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name.includes('Peer Address'))).toBeDefined();
    expect(fields.find(f => f.name.includes('RSSI'))).toBeDefined();
    expect(fields.find(f => f.name.includes('Direct Address'))).toBeDefined();
    // AD: Flags
    expect(fields.find(f => f.name.includes('AD: Flags'))).toBeDefined();
    // AD: Service Data with UUID 0xFDEE
    const svcData = fields.find(f => f.name.includes('AD: Service Data'));
    expect(svcData).toBeDefined();
    expect(svcData.value.toLowerCase()).toContain('0xfdee');
  });

  it('decodes LE_Set_Extended_Advertising_Data command (0x2037) with AD parsing', () => {
    const data = new Uint8Array([
      0x37, 0x20, // opcode: 0x2037
      0x20, // param len: 32
      0x04, // advertising handle
      0x03, // operation: Complete Data
      0x01, // fragment preference: May Fragment
      0x1C, // data length: 28
      // AD structures:
      0x1B, // length 27
      0x16, // Service Data (16-bit UUID)
      0xEE, 0xFD, // UUID: 0xFDEE
      0x06, 0x05, 0xA9, 0x8E, 0x9A, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x0E, 0x5E, 0xAF, 0x98, 0x96, 0xC0, 0x25, 0x12, 0x7F, 0x81, 0x6F, 0x33, 0x00,
    ]);
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Advertising Handle')).toBeDefined();
    expect(fields.find(f => f.name === 'Operation')).toBeDefined();
    // AD: Service Data with UUID
    const svcData = fields.find(f => f.name.includes('AD: Service Data'));
    expect(svcData).toBeDefined();
    expect(svcData.value.toLowerCase()).toContain('0xfdee');
  });
});

describe('ACL decoding', () => {
  it('decodes ACL header with handle and PB flag', () => {
    const data = new Uint8Array([
      0x40, 0x00, // handle=0x0040, PB=0
      0x04, 0x00, // acl length=4
      0x04, 0x00, // L2CAP length=4 (wrong but won't crash)
      0x04, 0x00, // L2CAP CID=0x0004 (ATT)
      0x02, 0x00, 0x17, 0x00, // ATT Exchange MTU Request
    ]);
    const pkt = makePacket('ACL', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('ACL Data');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Connection Handle')).toBeDefined();
    expect(fields.find(f => f.name === 'PB Flag')).toBeDefined();
  });

  it('decodes ATT Exchange MTU Request inside ACL', () => {
    const data = new Uint8Array([
      0x40, 0x00, // handle
      0x07, 0x00, // acl length
      0x03, 0x00, // L2CAP length
      0x04, 0x00, // CID: ATT
      0x02,       // ATT: Exchange MTU Request
      0x00, 0x02, // MTU: 512
    ]);
    const pkt = makePacket('ACL', data);
    decodePacket(pkt);

    const fields = pkt.decoded.fields;
    const attOp = fields.find(f => f.name === 'ATT Opcode');
    expect(attOp).toBeDefined();
    expect(attOp.value).toContain('Exchange MTU Request');
    const mtu = fields.find(f => f.name === 'Client RX MTU');
    expect(mtu).toBeDefined();
  });

  it('handles truncated ACL', () => {
    const pkt = makePacket('ACL', new Uint8Array([0x00, 0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toContain('truncated');
  });
});

describe('SCO decoding', () => {
  it('decodes SCO with handle and data', () => {
    const data = new Uint8Array([0x40, 0x00, 0x02, 0xAB, 0xCD]);
    const pkt = makePacket('SCO', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('SCO Data');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name === 'Connection Handle')).toBeDefined();
    expect(fields.find(f => f.name === 'Data')).toBeDefined();
  });

  it('handles truncated SCO', () => {
    const pkt = makePacket('SCO', new Uint8Array([0x00]));
    decodePacket(pkt);

    expect(pkt.decoded.name).toContain('truncated');
  });
});

describe('AD Structure parsing', () => {
  it('parses advertising data with flags and local name', () => {
    // LE Set Advertising Data command with AD structures
    const adData = [
      0x02,       // AD len
      0x01,       // AD type: Flags
      0x06,       // Flags value
      0x05,       // AD len
      0x09,       // AD type: Complete Local Name
      0x48, 0x65, 0x6C, 0x6C, // "Hell"
    ];
    const data = new Uint8Array([
      0x07, 0x20, // opcode: LE_Set_Advertising_Data
      adData.length + 1, // param len
      adData.length,     // data len
      ...adData,
    ]);
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_Set_Advertising_Data');
    const fields = pkt.decoded.fields;
    expect(fields.find(f => f.name.includes('AD: Flags'))).toBeDefined();
    expect(fields.find(f => f.name.includes('AD: Complete Local Name'))).toBeDefined();
  });
});

describe('APCF vendor command decoding', () => {
  it('decodes APCF Enable subcommand', () => {
    const data = new Uint8Array([
      0x57, 0xFD, // opcode: LE_APCF_Command
      0x02,       // param len
      0x00,       // sub-opcode: Enable
      0x01,       // enable = true
    ]);
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    expect(pkt.decoded.name).toBe('LE_APCF_Command: Enable=ON');
    const fields = pkt.decoded.fields;
    const subOp = fields.find(f => f.name === 'APCF Sub-Opcode');
    expect(subOp).toBeDefined();
    expect(subOp.value).toContain('APCF_Enable');
    const enable = fields.find(f => f.name === 'APCF Enable');
    expect(enable).toBeDefined();
  });
});

describe('Summary generation', () => {
  it('includes BD_ADDR in summary when present', () => {
    const data = new Uint8Array([0x05, 0x04, 0x06, 0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF]);
    const pkt = makePacket('Command', data);
    decodePacket(pkt);

    expect(pkt.summary).toContain('[');
    expect(pkt.summary).toContain('FF:EE:DD:CC:BB:AA');
  });

  it('prefers address over Connection Handle in summary', () => {
    // Connection Complete event has both BD_ADDR and Connection Handle in parameters
    const data = new Uint8Array([
      0x03,       // event code: Connection Complete
      0x0B,       // param len
      0x00,       // status: success
      0x40, 0x00, // connection handle
      0xAA, 0xBB, 0xCC, 0xDD, 0xEE, 0xFF, // BD_ADDR
      0x01,       // link type: ACL
      0x00,       // encryption: disabled
    ]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    expect(pkt.summary).toContain('[');
    expect(pkt.summary).toContain('FF:EE:DD:CC:BB:AA');
    // Connection Handle exists in parameters but address takes priority in summary
    expect(pkt.decoded.parameters['Connection Handle']).toBeDefined();
  });
});

describe('Error codes', () => {
  it('maps known error codes to names', () => {
    const data = new Uint8Array([0x0E, 0x04, 0x01, 0x03, 0x0C, 0x00]);
    const pkt = makePacket('Event', data);
    decodePacket(pkt);

    const fields = pkt.decoded.fields;
    const status = fields.find(f => f.name === 'Return Parameters / Status');
    expect(status.value).toContain('Success');
  });
});
