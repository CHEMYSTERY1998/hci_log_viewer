// js/hcidump-parser.js

export function parseHcidump(text) {
  const lines = text.split('\n');
  const packets = [];
  let index = 0;
  let firstTimestamp = null;

  let currentRecord = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Pattern: "> HCI Command:" or "< HCI Event:" etc.
    const stdMatch = line.match(/^([><])\s+(.*)/);
    if (stdMatch) {
      // Save previous record
      if (currentRecord) {
        packets.push(finalizeRecord(currentRecord, firstTimestamp, ++index));
        if (firstTimestamp === null && currentRecord.timestamp) {
          firstTimestamp = currentRecord.timestamp;
        }
      }

      const direction = stdMatch[1] === '>' ? 'Send' : 'Receive';
      const rest = stdMatch[2];

      let type = 'Unknown';
      let name = '';

      if (/HCI\s+Command/i.test(rest)) {
        type = 'Command';
        name = rest.replace(/HCI\s+Command:\s*/i, '');
      } else if (/HCI\s+Event/i.test(rest)) {
        type = 'Event';
        name = rest.replace(/HCI\s+Event:\s*/i, '');
      } else if (/ACL\s+data/i.test(rest)) {
        type = 'ACL';
        name = rest.replace(/ACL\s+data:\s*/i, '');
      } else if (/SCO\s+data/i.test(rest)) {
        type = 'SCO';
        name = rest.replace(/SCO\s+data:\s*/i, '');
      }

      currentRecord = {
        direction: direction,
        type: type,
        name: name,
        hexLines: [],
        timestamp: null,
        timeStr: ''
      };

      // Try to extract timestamp
      const tsMatch = rest.match(/(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2}\.\d+)/);
      if (tsMatch) {
        currentRecord.timestamp = new Date(tsMatch[1] + 'T' + tsMatch[2] + 'Z').getTime();
        currentRecord.timeStr = tsMatch[0];
      }

      continue;
    }

    // Date timestamp line
    const dateMatch = line.match(/^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}\.\d+)/);
    if (dateMatch && currentRecord && currentRecord.hexLines.length === 0) {
      currentRecord.timestamp = new Date(dateMatch[1] + 'Z').getTime();
      currentRecord.timeStr = dateMatch[1];
      continue;
    }

    // Hex data line
    const hexMatch = line.match(/^([0-9a-fA-F]{2}(\s+[0-9a-fA-F]{2})*)/);
    if (hexMatch && currentRecord) {
      currentRecord.hexLines.push(hexMatch[1].trim());
      continue;
    }

    // Simple "Event 0x0e plen 4" format
    const simpleMatch = line.match(/^(Command|Event|ACL|SCO)\s+(?:0x([0-9a-fA-F]+)|opcode\s+0x([0-9a-fA-F]+))\s+(?:plen\s+)?(\d+)/i);
    if (simpleMatch) {
      if (currentRecord) {
        packets.push(finalizeRecord(currentRecord, firstTimestamp, ++index));
        if (firstTimestamp === null && currentRecord.timestamp) {
          firstTimestamp = currentRecord.timestamp;
        }
      }

      const typeMap = { 'Command': 'Command', 'Event': 'Event', 'ACL': 'ACL', 'SCO': 'SCO' };
      currentRecord = {
        direction: 'Send',
        type: typeMap[simpleMatch[1]] || 'Unknown',
        name: '',
        hexLines: [],
        timestamp: null,
        timeStr: ''
      };
      continue;
    }
  }

  // Finalize last record
  if (currentRecord) {
    packets.push(finalizeRecord(currentRecord, firstTimestamp, ++index));
  }

  // Recalculate relative times
  if (packets.length > 0 && packets[0].timestamp > 0) {
    const base = packets[0].timestamp;
    packets.forEach(function(p) {
      p.relativeTime = ((p.timestamp - base) / 1000).toFixed(6);
    });
  }

  return packets;
}

function finalizeRecord(record, firstTimestamp, idx) {
  const hexStr = record.hexLines.join(' ');
  const bytes = hexStr.split(/\s+/).filter(function(h) { return h.length === 2; }).map(function(h) { return parseInt(h, 16); });
  const rawData = new Uint8Array(bytes);
  const rawHex = Array.from(rawData).map(function(b) { return b.toString(16).padStart(2, '0'); }).join(' ');

  var absTime = '';
  if (record.timestamp) {
    var d = new Date(record.timestamp);
    absTime = d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0') + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' +
      String(d.getMinutes()).padStart(2, '0') + ':' +
      String(d.getSeconds()).padStart(2, '0') + '.' +
      String(d.getMilliseconds()).padStart(3, '0');
  }

  return {
    index: idx,
    timestamp: record.timestamp || 0,
    absTime: absTime,
    relativeTime: firstTimestamp && record.timestamp
      ? ((record.timestamp - firstTimestamp) / 1000).toFixed(3)
      : idx === 1 ? '0.000' : '...',
    type: record.type,
    direction: record.direction === 'Unknown' ? 'Send' : record.direction,
    length: rawData.length,
    rawData: rawData,
    summary: record.name || '',
    decoded: {
      name: record.name || '',
      parameters: {},
      rawHex: rawHex
    }
  };
}

export function isHcidumpText(text) {
  const firstLines = text.split('\n').slice(0, 10).join('\n');
  return /^[><]/m.test(firstLines) || /HCI\s+(Command|Event)/im.test(firstLines);
}
