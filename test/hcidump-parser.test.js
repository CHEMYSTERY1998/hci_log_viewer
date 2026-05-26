import { describe, it, expect } from 'vitest';
import { parseHcidump, isHcidumpText } from '../js/hcidump-parser.js';

describe('isHcidumpText', () => {
  it('returns true for text starting with >', () => {
    expect(isHcidumpText('> HCI Command: Reset\n')).toBe(true);
  });

  it('returns true for text starting with <', () => {
    expect(isHcidumpText('< HCI Event: Command Complete\n')).toBe(true);
  });

  it('returns true for text containing HCI Command within first 10 lines', () => {
    const text = 'some header\nHCI Command: Reset\n';
    expect(isHcidumpText(text)).toBe(true);
  });

  it('returns true for text containing HCI Event within first 10 lines', () => {
    expect(isHcidumpText('header\nHCI Event: something\n')).toBe(true);
  });

  it('returns false for unrelated text', () => {
    expect(isHcidumpText('hello world\nthis is not hci\n')).toBe(false);
  });

  it('returns false for empty string', () => {
    expect(isHcidumpText('')).toBe(false);
  });
});

describe('parseHcidump', () => {
  it('parses a single HCI Command', () => {
    const text = `> HCI Command: Reset
03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('Command');
    expect(packets[0].direction).toBe('Send');
    expect(packets[0].index).toBe(1);
    expect(packets[0].decoded.rawHex).toBe('03 0c 00');
  });

  it('parses a single HCI Event (received)', () => {
    const text = `< HCI Event: Command Complete
0e 04 01 03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('Event');
    expect(packets[0].direction).toBe('Receive');
  });

  it('parses multiple packets', () => {
    const text = `> HCI Command: Reset
03 0c 00
< HCI Event: Command Complete
0e 04 01 03 0c 00
> HCI Command: LE Set Advertise Enable
01 20 01 01`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(3);
    expect(packets[0].direction).toBe('Send');
    expect(packets[0].type).toBe('Command');
    expect(packets[1].direction).toBe('Receive');
    expect(packets[1].type).toBe('Event');
    expect(packets[2].direction).toBe('Send');
    expect(packets[2].type).toBe('Command');
  });

  it('parses ACL data', () => {
    const text = `< ACL data:
02 00 04 00 04 00 01 02 03`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('ACL');
    expect(packets[0].direction).toBe('Receive');
  });

  it('parses SCO data', () => {
    const text = `> SCO data:
00 00 02 ab cd`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].type).toBe('SCO');
  });

  it('parses timestamp from header line', () => {
    const text = `> HCI Command: Reset 2025-05-20 14:30:00.123456
03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].absTime).toContain('2025-05-20');
    expect(packets[0].timestamp).toBeGreaterThan(0);
  });

  it('parses separate timestamp line', () => {
    const text = `> HCI Command: Reset
2025-05-20 14:30:00.123456
03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].absTime).toContain('2025-05-20');
  });

  it('calculates relativeTime from first packet', () => {
    const text = `> HCI Command: Reset 2025-05-20 14:30:00.000000
03 0c 00
< HCI Event: Command Complete 2025-05-20 14:30:01.500000
0e 04 01 03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(2);
    expect(packets[0].relativeTime).toBe('0.000000');
    expect(Number(packets[1].relativeTime)).toBeCloseTo(1.5, 4);
  });

  it('assigns sequential indices', () => {
    const text = `> HCI Command: Reset
03 0c 00
> HCI Command: Reset
03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets.map(p => p.index)).toEqual([1, 2]);
  });

  it('returns empty array for empty input', () => {
    expect(parseHcidump('')).toEqual([]);
  });

  it('handles multi-line hex data', () => {
    const text = `> HCI Command: Some Command
03 0c 00 ab cd ef
12 34 56`;
    const packets = parseHcidump(text);

    expect(packets).toHaveLength(1);
    expect(packets[0].length).toBe(9); // 9 bytes total (6+3)
  });

  it('sets summary from command/event name', () => {
    const text = `> HCI Command: Reset
03 0c 00`;
    const packets = parseHcidump(text);

    expect(packets[0].summary).toBe('Reset');
  });
});
