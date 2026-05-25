// js/exporter.js

export function exportJSON(packets) {
  const data = packets.map(function(pkt) {
    return {
      index: pkt.index,
      time: pkt.relativeTime,
      type: pkt.type,
      direction: pkt.direction,
      length: pkt.length,
      summary: pkt.summary,
      decoded: {
        name: pkt.decoded.name,
        parameters: pkt.decoded.parameters,
        rawHex: pkt.decoded.rawHex
      }
    };
  });

  var json = JSON.stringify(data, null, 2);
  download(json, 'hci-log.json', 'application/json');
}

export function exportCSV(packets) {
  var headers = ['Index', 'Time', 'Type', 'Direction', 'Length', 'Summary', 'Raw Hex'];
  var rows = packets.map(function(pkt) {
    return [
      pkt.index,
      pkt.relativeTime,
      pkt.type,
      pkt.direction,
      pkt.length,
      '"' + pkt.summary.replace(/"/g, '""') + '"',
      '"' + pkt.decoded.rawHex + '"'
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