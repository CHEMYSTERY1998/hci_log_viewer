// js/btsnoop-parser.js

const BTSNOOP_MAGIC = 0x6274736e6f6f7000n; // "btsnoop\0"
const BTSNOOP_HEADER_SIZE = 16;
const RECORD_HEADER_SIZE = 24;
const BTSNOOP_EPOCH_US = 62168256000000000n; // Microseconds from 0000-01-01 to 1970-01-01 (Unix epoch)

const H4_TYPE_MAP = {
  1: 'Command',
  2: 'ACL',
  3: 'SCO',
  4: 'Event'
};

export function parseBtsnoop(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // Parse file header (16 bytes)
  const magic = view.getBigUint64(0, false); // big-endian
  if (magic !== BTSNOOP_MAGIC) {
    throw new Error('Not a valid BTSnoop file: invalid magic');
  }

  const version = view.getUint32(8, false);
  const datalinkType = view.getUint32(12, false);

  const isH4Framed = (datalinkType === 1002 || datalinkType === 1003);

  const packets = [];
  let offset = BTSNOOP_HEADER_SIZE;
  let index = 0;
  let firstTimestampUsNum = 0;

  while (offset + RECORD_HEADER_SIZE <= buffer.byteLength) {
    // Parse record header
    const originalLength = view.getUint32(offset, false);
    const includedLength = view.getUint32(offset + 4, false);
    const flags = view.getUint32(offset + 8, false);
    const drops = view.getUint32(offset + 12, false);
    const timestampHigh = view.getUint32(offset + 16, false);
    const timestampLow = view.getUint32(offset + 20, false);

    offset += RECORD_HEADER_SIZE;

    if (offset + includedLength > buffer.byteLength) break;

    // Extract packet data
    const packetBytes = bytes.slice(offset, offset + includedLength);
    offset += includedLength;

    // Decode timestamp (microseconds since 0000-01-01, big-endian 64-bit)
    const timestampUs = (BigInt(timestampHigh) << 32n) | BigInt(timestampLow);
    const unixUs = timestampUs - BTSNOOP_EPOCH_US;
    const timestampMs = Number(unixUs / 1000n);
    const timestampUsNum = Number(unixUs);

    if (firstTimestampUsNum === 0) firstTimestampUsNum = timestampUsNum;
    const relativeUs = timestampUsNum - firstTimestampUsNum;
    const relativeTime = (relativeUs / 1000000).toFixed(6);

    // Decode direction and type
    const isReceived = (flags & 0x01) === 1;
    const direction = isReceived ? 'Receive' : 'Send';

    let type;
    let hciData;

    if (isH4Framed && includedLength > 0) {
      // Datalink 1002/1003: first byte is H4 type indicator
      const h4Type = packetBytes[0];
      type = H4_TYPE_MAP[h4Type] || 'Unknown';
      hciData = packetBytes.slice(1);
    } else {
      // Datalink 1001: type from flags bits 1-2
      const typeBits = (flags >> 1) & 0x03;
      const typeMap = ['Command', 'Event', 'ACL', 'SCO'];
      type = typeMap[typeBits] || 'Unknown';
      hciData = packetBytes;
    }

    index++;

    const rawHex = Array.from(hciData).map(b => b.toString(16).padStart(2, '0')).join(' ');

    const date = new Date(timestampMs);
    const usInMs = Number(unixUs % 1000n);
    const absTime = date.getFullYear() + '-' +
      String(date.getMonth() + 1).padStart(2, '0') + '-' +
      String(date.getDate()).padStart(2, '0') + ' ' +
      String(date.getHours()).padStart(2, '0') + ':' +
      String(date.getMinutes()).padStart(2, '0') + ':' +
      String(date.getSeconds()).padStart(2, '0') + '.' +
      String(date.getMilliseconds()).padStart(3, '0') +
      String(usInMs).padStart(3, '0');

    packets.push({
      index,
      timestamp: timestampMs,
      absTime,
      relativeTime,
      type,
      direction,
      length: hciData.length,
      rawData: hciData,
      summary: '',
      decoded: {
        name: '',
        parameters: {},
        rawHex
      }
    });
  }

  return packets;
}

export function isBtsnoopFile(buffer) {
  if (buffer.byteLength < 16) return false;
  const view = new DataView(buffer);
  const magic = view.getBigUint64(0, false);
  return magic === BTSNOOP_MAGIC;
}
