#!/usr/bin/env node
// js/ble-diagnose.js — BLE advertising diagnosis tool
// Parses one or two HCI log files, auto-identifies roles,
// and outputs a structured JSON diagnostic report to stdout.

import { readFileSync } from 'fs';
import { resolve } from 'path';

import {
  loadHCI, filterScan, filterAdvertise, filterAdvReport,
  filterPackets, filterSoftbus, getPacketDetail, packetsToJSON,
  SCAN_OPCODES, ADV_OPCODES, ADV_REPORT_SUBEVENT,
  SOFTBUS_SERVICE_DATA_UUID, SOFTBUS_COMPANY_ID, SOFTBUS_SERVICE_UUID,
  SOFTBUS_SUB_TYPES
} from './hci-analyzer.js';

// ── CLI argument parsing ──

function parseArgs(argv) {
  const args = argv.slice(2);
  let configPath = null;
  const files = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--config' && i + 1 < args.length) {
      configPath = args[++i];
    } else if (args[i] === ':::') {
      files.push(':::');
    } else if (!args[i].startsWith('-')) {
      files.push(args[i]);
    }
  }

  if (files.length < 1) {
    console.error('Usage: node ble-diagnose.js [--config config.json] <files...> [::: <files...>]');
    console.error('');
    console.error('单端分析: node ble-diagnose.js file1.log [file2.log ...]');
    console.error('双端分析: node ble-diagnose.js sideA_1.log [sideA_2.log ...] ::: sideB_1.log [sideB_2.log ...]');
    process.exit(1);
  }

  return { files, configPath };
}

// ── File loading (Node.js) ──

function loadLogFile(filePath) {
  const absPath = resolve(filePath);
  const buffer = readFileSync(absPath);
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return loadHCI(arrayBuffer, absPath);
}

// ── Role identification ──

function identifyRole(packets) {
  const advReports = filterAdvReport(packets).length;
  const scanPkts = filterScan(packets).length;
  const advDataPkts = filterAdvertise(packets).length;
  const advEnablePkts = filterPackets(packets, { opcodes: [0x2025] }).length;

  const rxScore = advReports * 10 + scanPkts;
  const txScore = advDataPkts * 10 + advEnablePkts;

  if (rxScore === 0 && txScore === 0) return { role: 'unknown', score: 0 };

  const evidence = [
    advReports + ' Extended Advertising Reports',
    scanPkts + ' scan commands',
    advDataPkts + ' advertising data commands',
    advEnablePkts + ' advertising enable commands'
  ].join(', ');

  return {
    role: rxScore > txScore ? 'receiver' : 'transmitter',
    score: Math.max(rxScore, txScore),
    evidence
  };
}

// ── Time sync via connection events ──

function findConnectionEvents(packets) {
  return packets.filter(function(pkt) {
    if (pkt.type !== 'Event') return false;
    const d = pkt.decoded;
    // LE_Connection_Complete (subevent 0x01) or LE_Enhanced_Connection_Complete (subevent 0x0A)
    if (d.subeventCode === 0x01 || d.subeventCode === 0x0A) {
      const params = d.parameters || {};
      return params['Status'] === 'Success' || params['Status'] === undefined;
    }
    return false;
  }).map(function(pkt) {
    const params = pkt.decoded.parameters || {};
    return {
      index: pkt.index,
      time: pkt.absTime,
      relativeTime: pkt.relativeTime,
      timestamp: pkt.timestamp,
      handle: params['Connection Handle'] || '',
      peerAddress: params['Peer Address'] || '',
      role: params['Role'] || ''
    };
  });
}

function computeTimeSync(rxConns, txConns) {
  if (!rxConns.length || !txConns.length) {
    return { method: 'none', clockOffsetMs: null, connections: [] };
  }

  const matches = [];
  for (const rx of rxConns) {
    for (const tx of txConns) {
      if (rx.peerAddress && tx.peerAddress && rx.peerAddress === tx.peerAddress) {
        const deltaMs = Math.abs((rx.timestamp || 0) - (tx.timestamp || 0));
        matches.push({ rx, tx, deltaMs });
      }
    }
  }

  if (!matches.length) {
    return { method: 'no_matching_address', clockOffsetMs: null, connections: [] };
  }

  const best = matches[0];
  return {
    method: 'connection_event_match',
    clockOffsetMs: best.deltaMs,
    connections: matches.map(function(m) {
      return {
        handle: m.rx.handle || m.tx.handle,
        peerAddress: m.rx.peerAddress || m.tx.peerAddress,
        receiverTime: m.rx.time,
        transmitterTime: m.tx.time,
        deltaMs: m.deltaMs
      };
    })
  };
}

// ── Receiver analysis ──

function analyzeReceiver(packets) {
  const result = {
    scanConfiguration: {
      apcfEnabled: false,
      filters: [],
      scanEnableEvents: [],
      scanParameters: []
    },
    advertisingReports: {
      totalCount: 0,
      uniqueAddresses: [],
      reports: [],
      firstReportTime: null,
      lastReportTime: null,
      gaps: []
    }
  };

  // Scan configuration
  const scanPkts = filterScan(packets);
  const apcfPkts = filterPackets(packets, { opcodes: [0xFD57], type: 'Command' });
  const scanEnablePkts = filterPackets(packets, { opcodes: [0x200B, 0x2031] });

  // Also check vendor-specific scan enable opcodes
  if (scanEnablePkts.length === 0) {
    const vendorScanEnable = filterPackets(packets, { opcodes: [0xFC67, 0xFC77, 0xFCAC, 0xFC90], type: 'Command' });
    vendorScanEnable.forEach(function(pkt) { scanEnablePkts.push(pkt); });
  }

  // APCF analysis
  if (apcfPkts.length > 0) {
    result.scanConfiguration.apcfEnabled = true;
    apcfPkts.forEach(function(pkt) {
      const params = pkt.decoded.parameters || {};
      result.scanConfiguration.filters.push({
        index: pkt.index,
        time: pkt.absTime,
        opcode: '0x' + (pkt.decoded.opcode || 0).toString(16).padStart(4, '0'),
        summary: pkt.summary || '',
        parameters: Object.assign({}, params)
      });
    });
  }

  // Scan enable/disable events
  scanEnablePkts.forEach(function(pkt) {
    const d = pkt.decoded;
    const fields = d.fields || [];
    let enabled = null;
    for (const f of fields) {
      if (f.name.includes('Enable') || f.name.includes('Scan Enable')) {
        const v = String(f.value);
        enabled = v.includes('Enabled') || v.includes('0x01');
        break;
      }
    }
    result.scanConfiguration.scanEnableEvents.push({
      index: pkt.index,
      time: pkt.absTime,
      opcode: '0x' + (d.opcode || 0).toString(16).padStart(4, '0'),
      name: d.name || '',
      enabled: enabled
    });
  });

  // Scan parameters
  scanPkts.forEach(function(pkt) {
    if (pkt.decoded.opcode !== 0xFD57) {
      result.scanConfiguration.scanParameters.push({
        index: pkt.index,
        time: pkt.absTime,
        opcode: '0x' + (pkt.decoded.opcode || 0).toString(16).padStart(4, '0'),
        name: pkt.decoded.name || '',
        summary: pkt.summary
      });
    }
  });

  // Advertising reports (subevent 0x0D and 0x02)
  const reports = filterAdvReport(packets);
  const legacyReports = filterPackets(packets, { subeventCode: 0x02 });
  const allReports = reports.concat(legacyReports);

  result.advertisingReports.totalCount = allReports.length;

  // If no scan enable found but reports exist, infer scan was active before logging
  if (scanEnablePkts.length === 0 && result.advertisingReports.totalCount > 0
      && result.scanConfiguration.scanEnableEvents.length === 0) {
    result.scanConfiguration.scanEnableEvents.push({
      index: 0,
      time: null,
      opcode: 'inferred',
      name: '扫描在日志开始前已启用',
      enabled: true,
      note: '未找到标准扫描启用命令，但存在广播上报，推断扫描在日志开始前已启用'
    });
  }

  if (allReports.length > 0) {
    const addresses = new Set();
    const reportDetails = [];

    allReports.forEach(function(pkt) {
      const d = pkt.decoded;
      const fields = d.fields || [];
      const params = d.parameters || {};
      const peerAddr = params['Peer Address'] || '';

      if (peerAddr) addresses.add(peerAddr);

      // Extract AD structures from fields
      const adStructures = extractADFromFields(fields);

      // Extract RSSI
      let rssi = null;
      for (const f of fields) {
        if (f.name.includes('RSSI') && !f.name.startsWith(' ')) {
          rssi = f.value;
          break;
        }
      }

      reportDetails.push({
        index: pkt.index,
        time: pkt.absTime,
        relativeTime: pkt.relativeTime,
        timestamp: pkt.timestamp,
        peerAddress: peerAddr,
        subeventCode: d.subeventCode,
        adStructures: adStructures,
        rssi: rssi,
        rawHex: d.rawHex || ''
      });
    });

    result.advertisingReports.uniqueAddresses = Array.from(addresses);
    result.advertisingReports.reports = reportDetails;

    // Timing analysis
    const sorted = allReports.slice().sort(function(a, b) {
      return (a.timestamp || 0) - (b.timestamp || 0);
    });
    result.advertisingReports.firstReportTime = sorted[0].absTime;
    result.advertisingReports.lastReportTime = sorted[sorted.length - 1].absTime;

    // Gaps between reports
    if (sorted.length > 1) {
      const gaps = [];
      for (let i = 1; i < sorted.length; i++) {
        const gapMs = (sorted[i].timestamp || 0) - (sorted[i - 1].timestamp || 0);
        if (gapMs > 5000) {
          gaps.push({
            afterIndex: sorted[i - 1].index,
            beforeIndex: sorted[i].index,
            gapMs: gapMs,
            from: sorted[i - 1].absTime,
            to: sorted[i].absTime
          });
        }
      }
      result.advertisingReports.gaps = gaps;
    }
  }

  return result;
}

// ── Transmitter analysis ──

function analyzeTransmitter(packets) {
  const result = {
    advertisingConfiguration: {
      advertisingData: [],
      scanResponseData: [],
      advertisingEnableEvents: []
    },
    firstAdvDataTime: null,
    advEnableTime: null,
    advDisableTime: null
  };

  // Advertising data (0x2037)
  const advDataPkts = filterPackets(packets, { opcodes: [0x2037] });
  advDataPkts.forEach(function(pkt) {
    const d = pkt.decoded;
    const fields = d.fields || [];
    const adStructures = extractADFromFields(fields);

    let handle = null, operation = null, rawDataHex = '';
    for (const f of fields) {
      if (f.name === 'Advertising Handle') handle = f.value;
      if (f.name === 'Operation') operation = f.value;
      if (f.name === 'Advertising Data') rawDataHex = f.raw || '';
    }

    result.advertisingConfiguration.advertisingData.push({
      index: pkt.index,
      time: pkt.absTime,
      relativeTime: pkt.relativeTime,
      timestamp: pkt.timestamp,
      opcode: '0x2037',
      handle: handle,
      operation: operation,
      adStructures: adStructures,
      rawDataHex: rawDataHex || (d.rawHex || '')
    });
  });

  // Scan response data (0x2038)
  const scanRspPkts = filterPackets(packets, { opcodes: [0x2038] });
  scanRspPkts.forEach(function(pkt) {
    const d = pkt.decoded;
    const fields = d.fields || [];
    const adStructures = extractADFromFields(fields);

    let handle = null, operation = null, rawDataHex = '';
    for (const f of fields) {
      if (f.name === 'Advertising Handle') handle = f.value;
      if (f.name === 'Operation') operation = f.value;
      if (f.name === 'Scan Response Data') rawDataHex = f.raw || '';
    }

    result.advertisingConfiguration.scanResponseData.push({
      index: pkt.index,
      time: pkt.absTime,
      relativeTime: pkt.relativeTime,
      timestamp: pkt.timestamp,
      opcode: '0x2038',
      handle: handle,
      operation: operation,
      adStructures: adStructures,
      rawDataHex: rawDataHex || (d.rawHex || '')
    });
  });

  // Advertising enable/disable (0x2025, 0x2009)
  const advEnablePkts = filterPackets(packets, { opcodes: [0x2025, 0x2009] });
  advEnablePkts.forEach(function(pkt) {
    const d = pkt.decoded;
    const fields = d.fields || [];
    let enabled = null;
    // For 0x2025 (generic decode): Parameters raw starts with enable byte
    // For 0x2009: Advertising Enable field
    for (const f of fields) {
      const n = f.name;
      if (n === 'Advertising Enable') {
        enabled = String(f.value).includes('Enabled') || String(f.value).includes('0x01');
        break;
      }
      if (n === 'Parameters' && pkt.decoded.opcode === 0x2025) {
        // Generic decode: first byte of Parameters is the Enable flag
        const v = String(f.value);
        enabled = v.startsWith('01') || v.startsWith('01 ');
        break;
      }
    }
    result.advertisingConfiguration.advertisingEnableEvents.push({
      index: pkt.index,
      time: pkt.absTime,
      relativeTime: pkt.relativeTime,
      timestamp: pkt.timestamp,
      opcode: '0x' + (d.opcode || 0).toString(16).padStart(4, '0'),
      name: d.name || '',
      enabled: enabled
    });
  });

  // Timing summary
  if (advDataPkts.length > 0) {
    result.firstAdvDataTime = advDataPkts[0].absTime;
  }
  const enableEvents = result.advertisingConfiguration.advertisingEnableEvents;
  const firstEnable = enableEvents.find(function(e) { return e.enabled === true; });
  const firstDisable = enableEvents.find(function(e) { return e.enabled === false; });
  if (firstEnable) result.advEnableTime = firstEnable.time;
  if (firstDisable) result.advDisableTime = firstDisable.time;

  return result;
}

// ── Extract AD structures from decoded fields ──

function extractADFromFields(fields) {
  const ads = [];
  for (const f of fields) {
    const name = f.name.trim();
    if (name.startsWith('AD:')) {
      ads.push({
        type: name.replace(/^AD:\s*/, ''),
        value: String(f.value),
        raw: f.raw || null
      });
    }
  }
  return ads;
}

// ── Cross-device correlation ──

function correlateDevices(txAnalysis, rxAnalysis) {
  const result = {
    dataMatch: [],
    timingGaps: [],
    unmatchedTransmitterData: [],
    unmatchedReceiverReports: []
  };

  const txData = txAnalysis.advertisingConfiguration.advertisingData.concat(
    txAnalysis.advertisingConfiguration.scanResponseData
  );
  const rxReports = rxAnalysis.advertisingReports.reports;

  // Match by raw data hex
  const matchedTxIndices = new Set();
  const matchedRxIndices = new Set();

  for (let ti = 0; ti < txData.length; ti++) {
    const tx = txData[ti];
    const txRaw = (tx.rawDataHex || '').replace(/\s+/g, '').toLowerCase();

    for (let ri = 0; ri < rxReports.length; ri++) {
      if (matchedRxIndices.has(ri)) continue;
      const rx = rxReports[ri];
      const rxRaw = (rx.rawHex || '').replace(/\s+/g, '').toLowerCase();

      // Exact data match
      if (txRaw && rxRaw && (txRaw.includes(rxRaw) || rxRaw.includes(txRaw))) {
        matchedTxIndices.add(ti);
        matchedRxIndices.add(ri);
        const delayMs = (rx.timestamp || 0) - (tx.timestamp || 0);
        result.dataMatch.push({
          transmitterIndex: tx.index,
          transmitterTime: tx.time,
          transmitterOpcode: tx.opcode,
          matchedReportIndex: rx.index,
          matchedReportTime: rx.time,
          delayMs: delayMs,
          matchMethod: 'raw_data',
          peerAddress: rx.peerAddress
        });
        break;
      }
    }
  }

  // Match by Service UUID / Manufacturer Data (business identifiers)
  if (result.dataMatch.length === 0) {
    const txUUIDs = extractBusinessIds(txData);
    const rxUUIDs = extractBusinessIds(rxReports);

    for (const txId of txUUIDs) {
      for (const rxId of rxUUIDs) {
        if (txId.type === rxId.type && txId.value === rxId.value) {
          result.dataMatch.push({
            matchMethod: txId.type,
            matchValue: txId.value,
            transmitterIndices: txId.sourceIndices,
            receiverIndices: rxId.sourceIndices,
            description: 'Matched by ' + txId.type + ': ' + txId.value
          });
        }
      }
    }
  }

  // Unmatched data
  txData.forEach(function(tx, i) {
    if (!matchedTxIndices.has(i)) {
      result.unmatchedTransmitterData.push({ index: tx.index, time: tx.time, opcode: tx.opcode });
    }
  });
  rxReports.forEach(function(rx, i) {
    if (!matchedRxIndices.has(i)) {
      result.unmatchedReceiverReports.push({ index: rx.index, time: rx.time, peerAddress: rx.peerAddress });
    }
  });

  // Timing gaps
  if (txAnalysis.advEnableTime && rxAnalysis.advertisingReports.firstReportTime) {
    result.timingGaps.push({
      description: 'Advertising enabled at ' + txAnalysis.advEnableTime + ' but first report at ' + rxAnalysis.advertisingReports.firstReportTime,
      type: 'enable_to_first_report'
    });
  }

  return result;
}

function extractBusinessIds(items) {
  const ids = [];
  for (const item of items) {
    const ads = item.adStructures || [];
    const sourceIndex = item.index;
    for (const ad of ads) {
      const type = ad.type || '';
      const value = ad.value || '';
      if (type.includes('Service Data')) {
        const uuidMatch = value.match(/UUID:\s*(0x[0-9a-fA-F]+)/i);
        if (uuidMatch) {
          ids.push({ type: 'service_data', value: uuidMatch[1].toLowerCase(), sourceIndices: [sourceIndex] });
        }
      } else if (type.includes('Manufacturer Specific')) {
        const companyMatch = value.match(/Company:\s*(0x[0-9a-fA-F]+)/i);
        if (companyMatch) {
          ids.push({ type: 'manufacturer_data', value: companyMatch[1].toLowerCase(), sourceIndices: [sourceIndex] });
        }
      } else if (type.includes('Service UUID') && !type.includes('Data') && !type.includes('Solicitation')) {
        ids.push({ type: 'service_uuid', value: value.toLowerCase(), sourceIndices: [sourceIndex] });
      }
    }
  }
  return ids;
}

// ── Business identifiers detection ──

function detectBusinessFormats(txAnalysis, rxAnalysis) {
  const allItems = [].concat(
    txAnalysis.advertisingConfiguration.advertisingData,
    txAnalysis.advertisingConfiguration.scanResponseData,
    rxAnalysis.advertisingReports.reports
  );

  const ids = extractBusinessIds(allItems);
  const aggregated = {};
  for (const id of ids) {
    const key = id.type + ':' + id.value;
    if (!aggregated[key]) {
      aggregated[key] = { method: id.type, value: id.value, count: 0 };
    }
    aggregated[key].count++;
  }

  return {
    configFile: null,
    detectedFormats: Object.values(aggregated)
  };
}

// ── SoftBus analysis ──

function analyzeSoftbus(packets) {
  const softbusPkts = filterSoftbus(packets);
  if (softbusPkts.length === 0) return null;

  const subTypeCounts = {};
  const addressSet = new Set();
  let firstTime = null, lastTime = null;

  softbusPkts.forEach(function(pkt) {
    const params = pkt.decoded.parameters || {};
    const fields = pkt.decoded.fields || [];

    // Extract sub-business type
    const bizName = params._softbusType || null;
    if (bizName) {
      subTypeCounts[bizName] = (subTypeCounts[bizName] || 0) + 1;
    }

    // Extract peer address from reports
    const peerAddr = params['Peer Address'] || params['BD_ADDR'] || '';
    if (peerAddr) addressSet.add(peerAddr);

    // Track time range
    const t = pkt.absTime;
    if (t) {
      if (!firstTime || t < firstTime) firstTime = t;
      if (!lastTime || t > lastTime) lastTime = t;
    }
  });

  // Extract detailed AD structures from each softbus packet
  const details = softbusPkts.map(function(pkt) {
    const params = pkt.decoded.parameters || {};
    const fields = pkt.decoded.fields || [];
    const adStructures = [];

    for (const f of fields) {
      const name = (f.name || '').trim();
      if (name.startsWith('AD:')) {
        adStructures.push({ type: name.replace(/^AD:\s*/, ''), value: String(f.value), raw: f.raw || null });
      }
    }

    return {
      index: pkt.index,
      time: pkt.absTime,
      relativeTime: pkt.relativeTime,
      type: pkt.type,
      direction: pkt.direction,
      name: pkt.decoded.name || '',
      summary: pkt.summary || '',
      softbusType: params._softbusType || null,
      peerAddress: params['Peer Address'] || params['BD_ADDR'] || '',
      adStructures: adStructures,
      rssi: fields.find(function(f) { return f.name && f.name.includes('RSSI') && !f.name.startsWith(' '); })?.value || null
    };
  });

  return {
    totalCount: softbusPkts.length,
    uniqueAddresses: Array.from(addressSet),
    firstTime: firstTime,
    lastTime: lastTime,
    subTypeDistribution: subTypeCounts,
    details: details
  };
}

// ── Diagnosis generation ──

function generateDiagnosis(roleResult, rxAnalysis, txAnalysis, correlation) {
  const issues = [];
  const warnings = [];

  // Check transmitter
  if (txAnalysis.advertisingConfiguration.advertisingData.length === 0) {
    issues.push('Transmitter did not send any advertising data (no LE_Set_Extended_Advertising_Data commands found)');
  }
  if (txAnalysis.advEnableTime === null && txAnalysis.advertisingConfiguration.advertisingData.length > 0) {
    issues.push('Transmitter set advertising data but never enabled advertising');
  }
  if (txAnalysis.advDisableTime && txAnalysis.advEnableTime) {
    warnings.push('Advertising was disabled at ' + txAnalysis.advDisableTime);
  }

  // Check receiver
  if (rxAnalysis.advertisingReports.totalCount === 0) {
    if (!rxAnalysis.scanConfiguration.apcfEnabled) {
      issues.push('No advertising reports received, and no APCF scan filter was configured');
    } else {
      issues.push('No advertising reports received despite APCF filter being configured');
    }
    if (rxAnalysis.scanConfiguration.scanEnableEvents.length === 0) {
      issues.push('No scan enable commands found - scanning may not have been started');
    }
  }

  // Check correlation
  if (correlation.unmatchedTransmitterData.length > 0 && correlation.dataMatch.length === 0) {
    issues.push('Transmitter sent advertising data but no matching reports were found on receiver');
  }

  // Report gaps
  if (rxAnalysis.advertisingReports.gaps.length > 0) {
    for (const gap of rxAnalysis.advertisingReports.gaps) {
      warnings.push('Gap of ' + gap.gapMs + 'ms between reports #' + gap.afterIndex + ' and #' + gap.beforeIndex);
    }
  }

  let summary;
  if (issues.length === 0 && correlation.dataMatch.length > 0) {
    summary = 'Advertising communication appears to be working. Found ' + correlation.dataMatch.length + ' matched data transfer(s) between transmitter and receiver.';
  } else if (issues.length > 0) {
    summary = 'Issues detected: ' + issues.join('; ');
  } else {
    summary = 'Analysis complete. ' + rxAnalysis.advertisingReports.totalCount + ' advertising reports received, ' + txAnalysis.advertisingConfiguration.advertisingData.length + ' advertising data commands sent.';
  }

  return { summary, issues, warnings };
}

// ── Single file analysis ──

function analyzeSingleFile(logData) {
  const packets = logData.packets;
  const role = identifyRole(packets);

  // Single file can contain both receiver and transmitter behavior
  const rxAnalysis = analyzeReceiver(packets);
  const txAnalysis = analyzeTransmitter(packets);
  const connEvents = findConnectionEvents(packets);
  const businessIdentifiers = detectBusinessFormats(txAnalysis, rxAnalysis);

  // Self-correlation: match own advertising data with own received reports
  const correlation = correlateDevices(txAnalysis, rxAnalysis);

  // Generate diagnosis
  const issues = [];
  const warnings = [];

  const hasRxBehavior = rxAnalysis.advertisingReports.totalCount > 0 || rxAnalysis.scanConfiguration.apcfEnabled || rxAnalysis.scanConfiguration.scanEnableEvents.length > 0;
  const hasTxBehavior = txAnalysis.advertisingConfiguration.advertisingData.length > 0 || txAnalysis.advertisingConfiguration.advertisingEnableEvents.length > 0;

  // Transmitter checks
  if (hasTxBehavior) {
    if (txAnalysis.advertisingConfiguration.advertisingData.length === 0) {
      issues.push('未发送任何广播数据（未找到 LE_Set_Extended_Advertising_Data 命令）');
    }
    if (txAnalysis.advEnableTime === null && txAnalysis.advertisingConfiguration.advertisingData.length > 0) {
      issues.push('设置了广播数据但从未启用广播');
    }
    if (txAnalysis.advDisableTime) {
      warnings.push('广播在 ' + txAnalysis.advDisableTime + ' 被停止');
    }
  }

  // Receiver checks
  if (hasRxBehavior) {
    if (rxAnalysis.advertisingReports.totalCount === 0) {
      if (!rxAnalysis.scanConfiguration.apcfEnabled) {
        issues.push('未收到广播上报，且未配置 APCF 扫描过滤器');
      } else {
        issues.push('已配置 APCF 过滤器但未收到广播上报');
      }
      if (rxAnalysis.scanConfiguration.scanEnableEvents.length === 0) {
        issues.push('未找到扫描启用命令 — 可能未启动扫描');
      }
    }
    if (rxAnalysis.advertisingReports.gaps.length > 0) {
      for (const gap of rxAnalysis.advertisingReports.gaps) {
        warnings.push('#' + gap.afterIndex + ' 与 #' + gap.beforeIndex + ' 之间有 ' + gap.gapMs + 'ms 间隔');
      }
    }
  }

  // Correlation checks (self)
  if (hasRxBehavior && hasTxBehavior && correlation.unmatchedTransmitterData.length > 0 && correlation.dataMatch.length === 0) {
    warnings.push('本设备发送了广播数据但自身未收到匹配的广播上报');
  }

  // Determine device role description
  let roleDescription;
  if (hasRxBehavior && hasTxBehavior) {
    roleDescription = 'dual';  // 同时收发
  } else if (hasRxBehavior) {
    roleDescription = 'receiver';
  } else if (hasTxBehavior) {
    roleDescription = 'transmitter';
  } else {
    roleDescription = 'unknown';
  }

  let summary;
  if (issues.length > 0) {
    summary = '发现以下问题: ' + issues.join('; ');
  } else if (roleDescription === 'unknown') {
    summary = '未检测到广播相关活动';
  } else {
    const parts = [];
    if (hasRxBehavior) parts.push('收到 ' + rxAnalysis.advertisingReports.totalCount + ' 个广播上报');
    if (hasTxBehavior) parts.push('发送 ' + txAnalysis.advertisingConfiguration.advertisingData.length + ' 次广播数据');
    summary = '分析完成: ' + parts.join('，');
    if (issues.length === 0 && (hasRxBehavior || hasTxBehavior)) {
      summary += '，未发现明显问题';
    }
  }

  return {
    mode: 'single',
    role: roleDescription,
    roleEvidence: role.evidence || '无广播相关活动',
    hasReceiverBehavior: hasRxBehavior,
    hasTransmitterBehavior: hasTxBehavior,
    fileInfo: {
      path: logData.packets[0] && logData.packets[0].fileName || '',
      packetCount: packets.length,
      format: logData.format,
      timeRange: getTimeRange(packets)
    },
    connectionEvents: connEvents,
    receiver: hasRxBehavior ? rxAnalysis : null,
    transmitter: hasTxBehavior ? txAnalysis : null,
    correlation: correlation,
    businessIdentifiers: businessIdentifiers,
    diagnosis: {
      summary: summary,
      issues: issues,
      warnings: warnings
    }
  };
}

// ── Merge multiple log files into one packet array ──

function loadAndMergeFiles(files) {
  let allPackets = [];
  let format = 'unknown';
  const fileInfos = [];

  for (const f of files) {
    const logData = loadLogFile(f);
    const info = {
      path: resolve(f),
      packetCount: logData.packets.length,
      format: logData.format,
      timeRange: getTimeRange(logData.packets)
    };
    fileInfos.push(info);
    if (format === 'unknown') format = logData.format;

    // Re-index to avoid collisions across files
    logData.packets.forEach(function(pkt) {
      pkt.index = allPackets.length + 1;
    });
    allPackets = allPackets.concat(logData.packets);
  }

  // Sort by timestamp to get correct chronological order
  allPackets.sort(function(a, b) { return (a.timestamp || 0) - (b.timestamp || 0); });

  // Re-index after sort
  allPackets.forEach(function(pkt, i) { pkt.index = i + 1; });

  // Recalculate relative times
  if (allPackets.length > 0) {
    const baseTs = allPackets[0].timestamp || 0;
    allPackets.forEach(function(pkt) {
      pkt.relativeTime = ((pkt.timestamp || 0) - baseTs) / 1000000;
      pkt.relativeTime = pkt.relativeTime.toFixed(6);
    });
  }

  return { packets: allPackets, format, fileInfos };
}

// ── Single-side analysis (one device, possibly multiple files) ──

function analyzeSingleSide(mergedData) {
  const packets = mergedData.packets;
  const role = identifyRole(packets);

  const rxAnalysis = analyzeReceiver(packets);
  const txAnalysis = analyzeTransmitter(packets);
  const connEvents = findConnectionEvents(packets);
  const businessIdentifiers = detectBusinessFormats(txAnalysis, rxAnalysis);
  const correlation = correlateDevices(txAnalysis, rxAnalysis);
  const softbusAnalysis = analyzeSoftbus(packets);

  const issues = [];
  const warnings = [];

  const hasRxBehavior = rxAnalysis.advertisingReports.totalCount > 0 || rxAnalysis.scanConfiguration.apcfEnabled || rxAnalysis.scanConfiguration.scanEnableEvents.length > 0;
  const hasTxBehavior = txAnalysis.advertisingConfiguration.advertisingData.length > 0 || txAnalysis.advertisingConfiguration.advertisingEnableEvents.length > 0;

  if (hasTxBehavior) {
    if (txAnalysis.advertisingConfiguration.advertisingData.length === 0) {
      issues.push('未发送任何广播数据（未找到 LE_Set_Extended_Advertising_Data 命令）');
    }
    if (txAnalysis.advEnableTime === null && txAnalysis.advertisingConfiguration.advertisingData.length > 0) {
      issues.push('设置了广播数据但从未启用广播');
    }
    if (txAnalysis.advDisableTime) {
      warnings.push('广播在 ' + txAnalysis.advDisableTime + ' 被停止');
    }
  }

  if (hasRxBehavior) {
    if (rxAnalysis.advertisingReports.totalCount === 0) {
      if (!rxAnalysis.scanConfiguration.apcfEnabled) {
        issues.push('未收到广播上报，且未配置 APCF 扫描过滤器');
      } else {
        issues.push('已配置 APCF 过滤器但未收到广播上报');
      }
      if (rxAnalysis.scanConfiguration.scanEnableEvents.length === 0) {
        issues.push('未找到扫描启用命令 — 可能未启动扫描');
      }
    }
    if (rxAnalysis.advertisingReports.gaps.length > 0) {
      for (const gap of rxAnalysis.advertisingReports.gaps) {
        warnings.push('#' + gap.afterIndex + ' 与 #' + gap.beforeIndex + ' 之间有 ' + gap.gapMs + 'ms 间隔');
      }
    }
  }

  if (hasRxBehavior && hasTxBehavior && correlation.unmatchedTransmitterData.length > 0 && correlation.dataMatch.length === 0) {
    warnings.push('本设备发送了广播数据但自身未收到匹配的广播上报');
  }

  let roleDescription;
  if (hasRxBehavior && hasTxBehavior) roleDescription = 'dual';
  else if (hasRxBehavior) roleDescription = 'receiver';
  else if (hasTxBehavior) roleDescription = 'transmitter';
  else roleDescription = 'unknown';

  let summary;
  if (issues.length > 0) {
    summary = '发现以下问题: ' + issues.join('; ');
  } else if (roleDescription === 'unknown') {
    summary = '未检测到广播相关活动';
  } else {
    const parts = [];
    if (hasRxBehavior) parts.push('收到 ' + rxAnalysis.advertisingReports.totalCount + ' 个广播上报');
    if (hasTxBehavior) parts.push('发送 ' + txAnalysis.advertisingConfiguration.advertisingData.length + ' 次广播数据');
    summary = '分析完成: ' + parts.join('，') + '，未发现明显问题';
  }

  return {
    mode: 'single-side',
    role: roleDescription,
    roleEvidence: role.evidence || '无广播相关活动',
    hasReceiverBehavior: hasRxBehavior,
    hasTransmitterBehavior: hasTxBehavior,
    files: mergedData.fileInfos,
    packetCount: packets.length,
    format: mergedData.format,
    timeRange: getTimeRange(packets),
    connectionEvents: connEvents,
    receiver: hasRxBehavior ? rxAnalysis : null,
    transmitter: hasTxBehavior ? txAnalysis : null,
    correlation: correlation,
    businessIdentifiers: businessIdentifiers,
    softbus: softbusAnalysis,
    diagnosis: { summary, issues, warnings }
  };
}

// ── Dual-side analysis (two devices, each possibly multiple files) ──

function analyzeDualSide(sideA, sideB) {
  const roleA = identifyRole(sideA.packets);
  const roleB = identifyRole(sideB.packets);

  let receiverPackets, transmitterPackets, receiverLabel, transmitterLabel;
  let receiverFiles, transmitterFiles;

  if (roleA.role === 'receiver' || (roleA.role !== 'transmitter' && roleA.score >= roleB.score)) {
    receiverPackets = sideA.packets;
    transmitterPackets = sideB.packets;
    receiverLabel = 'sideA';
    transmitterLabel = 'sideB';
    receiverFiles = sideA.fileInfos;
    transmitterFiles = sideB.fileInfos;
  } else {
    receiverPackets = sideB.packets;
    transmitterPackets = sideA.packets;
    receiverLabel = 'sideB';
    transmitterLabel = 'sideA';
    receiverFiles = sideB.fileInfos;
    transmitterFiles = sideA.fileInfos;
  }

  const rxConns = findConnectionEvents(receiverPackets);
  const txConns = findConnectionEvents(transmitterPackets);
  const timeSync = computeTimeSync(rxConns, txConns);

  const rxAnalysis = analyzeReceiver(receiverPackets);
  const txAnalysis = analyzeTransmitter(transmitterPackets);
  const correlation = correlateDevices(txAnalysis, rxAnalysis);
  const businessIdentifiers = detectBusinessFormats(txAnalysis, rxAnalysis);
  const softbusRx = analyzeSoftbus(receiverPackets);
  const softbusTx = analyzeSoftbus(transmitterPackets);
  const diagnosis = generateDiagnosis(
    { receiver: receiverLabel, transmitter: transmitterLabel },
    rxAnalysis, txAnalysis, correlation
  );

  const evidence = 'sideA: ' + roleA.evidence + '; sideB: ' + roleB.evidence;

  return {
    mode: 'dual-side',
    version: 1,
    sides: {
      sideA: { files: sideA.fileInfos, packetCount: sideA.packets.length, format: sideA.format, timeRange: getTimeRange(sideA.packets) },
      sideB: { files: sideB.fileInfos, packetCount: sideB.packets.length, format: sideB.format, timeRange: getTimeRange(sideB.packets) }
    },
    roleAssignment: {
      receiver: receiverLabel,
      transmitter: transmitterLabel,
      receiverFiles: receiverFiles.map(f => f.path),
      transmitterFiles: transmitterFiles.map(f => f.path),
      confidence: roleA.role !== 'unknown' || roleB.role !== 'unknown' ? 'high' : 'low',
      evidence: evidence
    },
    timeSync: timeSync,
    receiver: rxAnalysis,
    transmitter: txAnalysis,
    correlation: correlation,
    businessIdentifiers: businessIdentifiers,
    softbus: { receiver: softbusRx, transmitter: softbusTx },
    diagnosis: diagnosis
  };
}

// ── Main ──

function main() {
  const { files, configPath } = parseArgs(process.argv);

  // Find the separator: ":::" splits files into two groups (side A and side B)
  const sepIdx = files.indexOf(':::');

  if (sepIdx === -1) {
    // No separator: all files belong to one side (single-side mode)
    const merged = loadAndMergeFiles(files);
    const report = analyzeSingleSide(merged);
    console.log(JSON.stringify(report, null, 2));
  } else {
    // "--" separator: files before it = side A, files after it = side B
    const sideAFiles = files.slice(0, sepIdx);
    const sideBFiles = files.slice(sepIdx + 1);

    if (sideAFiles.length === 0 || sideBFiles.length === 0) {
      console.error('Error: ":::" 分隔符两侧都需要至少一个文件');
      console.error('Usage: node ble-diagnose.js <sideA_files...> ::: <sideB_files...>');
      console.error('       node ble-diagnose.js <single_side_files...>');
      process.exit(1);
    }

    const sideA = loadAndMergeFiles(sideAFiles);
    const sideB = loadAndMergeFiles(sideBFiles);
    const report = analyzeDualSide(sideA, sideB);
    console.log(JSON.stringify(report, null, 2));
  }
}

function getTimeRange(packets) {
  if (!packets.length) return { start: null, end: null, durationMs: 0 };
  const first = packets[0];
  const last = packets[packets.length - 1];
  return {
    start: first.absTime || null,
    end: last.absTime || null,
    durationMs: (last.timestamp || 0) - (first.timestamp || 0)
  };
}

main();
