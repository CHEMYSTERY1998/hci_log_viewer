import { describe, it, expect, vi } from 'vitest';
import { exportJSON, exportCSV } from '../js/exporter.js';

// Mock Blob and URL.createObjectURL for Node environment
vi.stubGlobal('Blob', class Blob {
  constructor(parts, options) {
    this.parts = parts;
    this.type = options?.type || '';
  }
  text() { return Promise.resolve(this.parts.join('')); }
});
vi.stubGlobal('URL', {
  createObjectURL: vi.fn(() => 'blob:test-url'),
  revokeObjectURL: vi.fn(),
});

function makePacket(overrides = {}) {
  return {
    index: 1,
    relativeTime: '0.000000',
    type: 'Command',
    direction: 'Send',
    length: 3,
    summary: 'Reset',
    decoded: {
      name: 'Reset',
      parameters: {},
      rawHex: '03 0c 00',
    },
    ...overrides,
  };
}

describe('exportJSON', () => {
  it('produces valid JSON array', () => {
    const packets = [makePacket()];
    // Mock document.createElement for download
    const clickMock = vi.fn();
    vi.stubGlobal('document', {
      createElement: () => ({ click: clickMock, href: '', download: '' }),
    });

    exportJSON(packets);

    // The function calls download internally - verify it doesn't throw
    expect(clickMock).toHaveBeenCalled();
  });
});

describe('exportCSV', () => {
  it('produces CSV with correct headers', () => {
    const packets = [makePacket()];
    const clickMock = vi.fn();
    vi.stubGlobal('document', {
      createElement: () => ({ click: clickMock, href: '', download: '' }),
    });

    exportCSV(packets);

    expect(clickMock).toHaveBeenCalled();
  });
});

describe('exportJSON output structure', () => {
  it('includes expected fields per packet', () => {
    const packets = [makePacket({
      index: 5,
      relativeTime: '1.234567',
      type: 'Event',
      direction: 'Receive',
      length: 7,
      summary: 'Command_Complete',
      decoded: {
        name: 'Command_Complete',
        parameters: { Status: 'Success (0x00)' },
        rawHex: '0e 04 01 03 0c 00',
      },
    })];

    // Capture the JSON by intercepting Blob
    let capturedJson = '';
    const OrigBlob = Blob;
    vi.stubGlobal('Blob', class {
      constructor(parts) {
        capturedJson = parts.join('');
      }
    });

    exportJSON(packets);

    const data = JSON.parse(capturedJson);
    expect(data).toHaveLength(1);
    expect(data[0].index).toBe(5);
    expect(data[0].relativeTime).toBe('1.234567');
    expect(data[0].type).toBe('Event');
    expect(data[0].direction).toBe('Receive');
    expect(data[0].summary).toBe('Command_Complete');
    expect(data[0].decoded.name).toBe('Command_Complete');
    expect(data[0].decoded.parameters.Status).toBe('Success (0x00)');
  });
});

describe('exportCSV output format', () => {
  it('handles summary with quotes by escaping', () => {
    const packets = [makePacket({ summary: 'Test "quoted" value' })];

    let capturedCsv = '';
    vi.stubGlobal('Blob', class {
      constructor(parts) { capturedCsv = parts.join(''); }
    });

    exportCSV(packets);

    // Double quotes should be escaped as ""
    expect(capturedCsv).toContain('""quoted""');
  });

  it('includes headers as first line', () => {
    const packets = [makePacket()];

    let capturedCsv = '';
    vi.stubGlobal('Blob', class {
      constructor(parts) { capturedCsv = parts.join(''); }
    });

    exportCSV(packets);

    const firstLine = capturedCsv.split('\n')[0];
    expect(firstLine).toBe('Index,Absolute Time,Time,Type,Direction,Length,Summary,Opcode,Address,Handle,Raw Hex');
  });
});
