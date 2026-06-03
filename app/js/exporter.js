// js/exporter.js

export function exportJSON(packets) {
  const data = packets.map(function(pkt) {
    const d = pkt.decoded || {};
    const fields = (d.fields || []).map(function(f) {
      const obj = { name: f.name.trim(), value: f.value };
      if (f.raw) obj.raw = f.raw;
      return obj;
    });

    return {
      index: pkt.index,
      absTime: pkt.absTime || '',
      relativeTime: pkt.relativeTime,
      type: pkt.type,
      direction: pkt.direction,
      length: pkt.length,
      summary: pkt.summary,
      fileName: pkt.fileName || '',
      decoded: {
        name: d.name || '',
        opcode: d.opcode !== undefined ? '0x' + d.opcode.toString(16).padStart(4, '0') : undefined,
        ogf: d.ogf,
        ocf: d.ocf !== undefined ? '0x' + d.ocf.toString(16).padStart(4, '0') : undefined,
        eventCode: d.eventCode !== undefined ? '0x' + d.eventCode.toString(16).padStart(2, '0') : undefined,
        parameters: d.parameters || {},
        fields: fields,
        rawHex: d.rawHex || ''
      }
    };
  });

  var json = JSON.stringify(data, null, 2);
  download(json, 'hci-log.json', 'application/json');
}

export function exportCSV(packets) {
  var headers = ['Index', 'Absolute Time', 'Time', 'Type', 'Direction', 'Length', 'Summary', 'Opcode', 'Address', 'Handle', 'Raw Hex'];
  var rows = packets.map(function(pkt) {
    const d = pkt.decoded || {};
    const params = d.parameters || {};
    return [
      pkt.index,
      pkt.absTime || '',
      pkt.relativeTime,
      pkt.type,
      pkt.direction,
      pkt.length,
      '"' + pkt.summary.replace(/"/g, '""') + '"',
      d.opcode !== undefined ? '0x' + d.opcode.toString(16).padStart(4, '0') : '',
      params['BD_ADDR'] || params['Peer Address'] || '',
      params['Connection Handle'] || '',
      '"' + (d.rawHex || '') + '"'
    ];
  });

  var csv = [headers.join(',')].concat(rows.map(function(r) { return r.join(','); })).join('\n');
  download(csv, 'hci-log.csv', 'text/csv');
}

function download(content, filename, mimeType) {
  var blob = new Blob([content], { type: mimeType });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
