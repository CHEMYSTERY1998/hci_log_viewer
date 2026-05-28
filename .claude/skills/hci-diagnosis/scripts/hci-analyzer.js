// js/hci-analyzer.js — Pure-logic API for HCI log analysis
// No DOM dependencies. Can be imported by external tools/skills.

import { parseBtsnoop, isBtsnoopFile } from './btsnoop-parser.js';
import { parseHcidump, isHcidumpText } from './hcidump-parser.js';
import { decodePacket } from './hci-decoder.js';

// ── Opcode constants ──

export const SCAN_OPCODES = [
  0x200A, 0x200B,           // LE_Set_Scan_Parameters, LE_Set_Scan_Enable
  0x2030, 0x2031,           // LE_Set_Extended_Scan_Parameters, LE_Set_Extended_Scan_Enable
  0xFC67, 0xFC69,           // LE_Write_Scan_Parameters, LE_Read_Scan_Parameters
  0xFC77, 0xFC78,           // LE_Write/Read_Extended_Scan_Parameters
  0xFCAC, 0xFCAD,           // LE_Write/Read_Scan_Parameters_Extended
  0xFC90,                   // LE_Write_SCAN_Parameters_Extended
  0xFD57,                   // LE_APCF_Command
];

export const ADV_OPCODES = [
  0x2037,                   // LE_Set_Extended_Advertising_Data
  0x2038,                   // LE_Set_Extended_Scan_Response_Data
];

export const ADV_REPORT_SUBEVENT = 0x0D; // LE_Extended_Advertising_Report

// ── SoftBus constants ──

export const SOFTBUS_SERVICE_DATA_UUID = 0xFDEE;
export const SOFTBUS_COMPANY_ID = 0x027D;
export const SOFTBUS_SERVICE_UUID = 0xFE35;

export const SOFTBUS_SUB_TYPES = {
  '0x0605': '组网心跳',
  '0x0620': 'Burst广播',
  '0x0405': '分布式发现',
  '0x0101': '靠近发现',
  '0x0102': '虚连接',
  '0x0103': 'HMS NearBy',
  '0x0104': '扫描发现',
  '0x0105': '分布式发现',
  '0x0106': '碰一碰',
  '0x0115': '事件广播',
};

export const NAME_OPCODES = [
  0x0052,  // Write_Local_Name (vendor)
  0x0C0D,  // Write_Local_Name
  0x0C0E,  // Read_Local_Name
  0x0419,  // Remote_Name_Request
  0x041A,  // Remote_Name_Request_Cancel
];

export const NAME_EVENT_CODE = 0x07; // Remote_Name_Request_Complete

// ── Load & parse ──

/**
 * Parse raw data (ArrayBuffer or string) into decoded HCI packets.
 * @param {ArrayBuffer|string} data - Raw file content
 * @param {string} [fileName] - Optional file name for metadata
 * @returns {{ packets: Array, format: string }}
 */
export function loadHCI(data, fileName) {
  let packets;
  let format;

  if (typeof data === 'string') {
    if (!isHcidumpText(data)) {
      throw new Error('无法识别的文本日志格式');
    }
    packets = parseHcidump(data);
    format = 'hcidump';
  } else {
    // ArrayBuffer
    if (isBtsnoopFile(data)) {
      packets = parseBtsnoop(data);
      format = 'btsnoop';
    } else {
      // Try as hcidump text
      const text = new TextDecoder().decode(data);
      if (isHcidumpText(text)) {
        packets = parseHcidump(text);
        format = 'hcidump';
      } else {
        throw new Error('无法识别的日志格式');
      }
    }
  }

  // Assign indices and decode
  packets.forEach(function(pkt, i) {
    pkt.index = i + 1;
    if (fileName) pkt.fileName = fileName;
    decodePacket(pkt);
  });

  return { packets, format };
}

/**
 * Parse from a File object (browser only).
 * @param {File} file
 * @returns {Promise<{ packets: Array, format: string }>}
 */
export async function loadHCIFromFile(file) {
  const buffer = await file.arrayBuffer();

  if (isBtsnoopFile(buffer)) {
    const result = loadHCI(buffer, file.name);
    return result;
  }

  const text = await file.text();
  if (isHcidumpText(text)) {
    return loadHCI(text, file.name);
  }

  throw new Error('无法识别的日志格式: ' + file.name);
}

// ── Filter functions ──

/**
 * Filter packets to scan-related operations.
 * @param {Array} packets
 * @returns {Array}
 */
export function filterScan(packets) {
  return packets.filter(p => SCAN_OPCODES.includes(p.decoded.opcode));
}

/**
 * Filter packets to advertising operations.
 * @param {Array} packets
 * @returns {Array}
 */
export function filterAdvertise(packets) {
  return packets.filter(p => ADV_OPCODES.includes(p.decoded.opcode));
}

/**
 * Filter packets to Extended Advertising Reports (LE Meta subevent 0x0D).
 * @param {Array} packets
 * @returns {Array}
 */
export function filterAdvReport(packets) {
  return packets.filter(p => p.decoded.subeventCode === ADV_REPORT_SUBEVENT);
}

/**
 * Filter packets containing SoftBus AD structures.
 * Matches: Service Data UUID 0xFDEE, Manufacturer Data company 0x027D, Service UUID 0xFE35.
 * @param {Array} packets
 * @returns {Array}
 */
export function filterSoftbus(packets) {
  return packets.filter(function(pkt) {
    const fields = pkt.decoded.fields || [];
    const params = pkt.decoded.parameters || {};
    if (params._softbusType) return true;
    return fields.some(function(f) {
      const name = f.name || '';
      const value = f.value || '';
      return name.includes('AD: 软总线业务') ||
             (name.includes('Service Data') && value.toLowerCase().includes('0xfdee')) ||
             (name.includes('Manufacturer') && value.toLowerCase().includes('0x027d')) ||
             (name.includes('Service UUID') && value.toLowerCase().includes('0xfe35'));
    });
  });
}

/**
 * Filter packets related to device name operations.
 * Matches: Write/Read Local Name commands, Remote Name Request commands and response events.
 * @param {Array} packets
 * @returns {Array}
 */
export function filterName(packets) {
  return packets.filter(function(pkt) {
    if (NAME_OPCODES.includes(pkt.decoded.opcode)) return true;
    if (pkt.type === 'Event' && pkt.decoded.eventCode === NAME_EVENT_CODE) return true;
    return false;
  });
}

/**
 * Generic filter with multiple criteria.
 * @param {Array} packets
 * @param {Object} opts
 * @param {string} [opts.type] - Packet type: 'Command', 'Event', 'ACL', 'SCO'
 * @param {string} [opts.direction] - 'Send' or 'Receive'
 * @param {number[]} [opts.opcodes] - Filter by opcode list
 * @param {number} [opts.subeventCode] - Filter by LE Meta subevent code
 * @param {string} [opts.search] - Text search (regex, ignores spaces)
 * @returns {Array}
 */
export function filterPackets(packets, opts) {
  const { type, direction, opcodes, subeventCode, search } = opts || {};

  let regex = null;
  if (search) {
    try {
      regex = new RegExp(search, 'gi');
    } catch (e) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      regex = new RegExp(escaped, 'gi');
    }
  }

  return packets.filter(function(pkt) {
    if (type && pkt.type !== type) return false;
    if (direction && pkt.direction !== direction) return false;
    if (opcodes && !opcodes.includes(pkt.decoded.opcode)) return false;
    if (subeventCode !== undefined && pkt.decoded.subeventCode !== subeventCode) return false;
    if (regex) {
      const haystack = stripSpaces(
        pkt.summary + ' ' + pkt.decoded.rawHex + ' ' + pkt.type + ' ' + pkt.index
      );
      const needle = stripSpaces(search);
      try {
        const strippedRegex = new RegExp(needle, 'gi');
        if (!strippedRegex.test(haystack)) return false;
      } catch (e) {
        return false;
      }
    }
    return true;
  });
}

// ── Packet detail ──

/**
 * Get structured detail for a packet.
 * @param {Object} pkt
 * @returns {Object}
 */
export function getPacketDetail(pkt) {
  const d = pkt.decoded || {};
  return {
    index: pkt.index,
    relativeTime: pkt.relativeTime,
    absTime: pkt.absTime || null,
    type: pkt.type,
    direction: pkt.direction,
    length: pkt.length,
    fileName: pkt.fileName || null,
    name: d.name || '',
    summary: pkt.summary || '',
    opcode: d.opcode,
    ogf: d.ogf,
    ocf: d.ocf,
    eventCode: d.eventCode,
    subeventCode: d.subeventCode,
    parameters: d.parameters || {},
    fields: (d.fields || []).map(f => ({
      name: f.name.trim(),
      value: f.value,
      raw: f.raw || null
    })),
    rawHex: d.rawHex || ''
  };
}

/**
 * Convert packets to a plain JSON-serializable array.
 * @param {Array} packets
 * @returns {Array}
 */
export function packetsToJSON(packets) {
  return packets.map(getPacketDetail);
}

function stripSpaces(str) {
  return str.replace(/\s+/g, '');
}
