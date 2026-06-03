// js/hci-decoder.js — Enhanced HCI protocol decoder (Ellisys-style)

// ── OGF Names ──
const OGF_NAMES = {
  0x01: 'Link Control',
  0x02: 'Link Policy',
  0x03: 'Host Controller',
  0x04: 'Info Parameter',
  0x05: 'Status Parameter',
  0x06: 'Testing',
  0x08: 'LE Controller',
  0x3f: 'Vendor Specific'
};

// ── HCI Commands ──
const HCI_COMMANDS = {
  '0401': 'Inquiry', '0402': 'Inquiry_Cancel', '0405': 'Create_Connection',
  '0406': 'Disconnect', '0408': 'Create_Connection_Cancel',
  '0409': 'Accept_Connection_Request', '040A': 'Reject_Connection_Request',
  '040B': 'Link_Key_Request_Reply', '040C': 'Link_Key_Request_Negative_Reply',
  '040E': 'PIN_Code_Request_Reply', '040F': 'PIN_Code_Request_Negative_Reply',
  '0413': 'Authentication_Requested', '0415': 'Set_Connection_Encryption',
  '0419': 'Remote_Name_Request', '041A': 'Remote_Name_Request_Cancel',
  '041B': 'Read_Remote_Supported_Features', '041C': 'Read_Remote_Extended_Features',
  '041F': 'IO_Capability_Request_Reply', '0420': 'User_Confirmation_Request_Reply',
  '0421': 'User_Confirmation_Request_Negative_Reply',
  '0422': 'User_Passkey_Request_Reply',
  '0424': 'Remote_OOB_Data_Request_Reply',
  '0428': 'IO_Capability_Request_Negative_Reply',
  '0801': 'Hold_Mode', '0803': 'Exit_Park_Mode', '0805': 'QoS_Setup',
  '0802': 'Sniff_Mode', '0804': 'Exit_Sniff_Mode',
  '080D': 'Sniff_Subrating',
  '0C01': 'Set_Event_Mask', '0C03': 'Reset', '0C05': 'Set_Event_Filter',
  '0C08': 'Read_PIN_Type', '0C0A': 'Delete_Stored_Link_Key',
  '0C0D': 'Write_Local_Name', '0C0E': 'Read_Local_Name',
  '0052': 'Write_Local_Name',
  '0C13': 'Read_Page_Timeout', '0C14': 'Write_Page_Timeout',
  '0C24': 'Write_Inquiry_Mode', '0C2B': 'Write_Simple_Pairing_Mode',
  '0C45': 'Read_LE_Host_Support', '0C46': 'Write_LE_Host_Support',
  '1001': 'Read_Local_Version_Information', '1002': 'Read_Local_Supported_Commands',
  '1003': 'Read_Local_Supported_Features', '1005': 'Read_Buffer_Size',
  '1009': 'Read_BD_ADDR',
  '1401': 'Read_Failed_Contact_Counter', '1405': 'Get_Link_Quality',
  '1406': 'Read_RSSI', '1408': 'Read_Clock',
  '2001': 'LE_Set_Event_Mask', '2002': 'LE_Read_Buffer_Size',
  '2003': 'Read_Local_Supported_Features',
  '2004': 'LE_Set_Random_Address',
  '2005': 'LE_Set_Advertising_Parameters',
  '2006': 'LE_Read_Advertising_Channel_TX_Power',
  '2007': 'LE_Set_Advertising_Data', '2008': 'LE_Set_Scan_Response_Data',
  '2009': 'LE_Set_Advertise_Enable', '200A': 'LE_Set_Scan_Parameters',
  '200B': 'LE_Set_Scan_Enable', '200C': 'LE_Create_Connection',
  '200D': 'LE_Create_Connection_Cancel',
  '200F': 'LE_Clear_White_List', '2010': 'LE_Add_Device_To_White_List',
  '2012': 'LE_Connection_Update', '2016': 'LE_Encrypt', '2017': 'LE_Rand',
  '2018': 'LE_Start_Encryption',
  '201B': 'LE_Read_Supported_States',
  '2020': 'LE_Set_Advertising_Set_Random_Address',
  '2021': 'LE_Set_Extended_Advertising_Parameters',
  '2023': 'LE_Set_Extended_Scan_Response_Data',
  '2025': 'LE_Set_Extended_Advertising_Enable',
  '2030': 'LE_Set_Extended_Scan_Parameters',
  '2031': 'LE_Set_Extended_Scan_Enable',
  '2032': 'LE_Extended_Create_Connection',
  '2037': 'LE_Set_Extended_Advertising_Data', '2038': 'LE_Set_Extended_Scan_Response_Data', '2039': 'LE_Set_PHY',
  '2042': 'LE_Set_Privacy_Mode',
  '204D': 'LE_Add_Device_To_Resolving_List',
  '204F': 'LE_Clear_Resolving_List',
  '2053': 'LE_Set_Address_Resolution_Enable',
  '2056': 'LE_Read_Suggested_Default_Data_Length',
  '2058': 'Read_Local_P-256_Public_Key', '2059': 'LE_Generate_DHKey',
  '2062': 'LE_Set_Data_Length',
  '2063': 'LE_Read_Suggested_Default_Data_Length',
  '2064': 'LE_Write_Suggested_Default_Data_Length',
  // Broadcom Vendor Specific (OGF=0x3F)
  'FC00': 'Write_BD_ADDR',
  'FC01': 'Write_SCO_Preamble',
  'FC02': 'Sleep_Mode',
  'FC04': 'Set_Local_BD_ADDR',
  'FC06': '_Set_Patch_RAM',
  'FC07': '_Write_RAM',
  'FC08': 'Read_RAM',
  'FC09': 'Download_Minidriver',
  'FC0B': 'Reset',
  'FC0C': 'Write_UART_Baud_Rate',
  'FC0D': 'Enable_USB_HID_Emulation',
  'FC0E': 'Write_I2SPCM_Interface',
  'FC0F': 'Enable_WBS',
  'FC11': 'Write_RAM_Start_Addr',
  'FC13': 'Set_Event_Mask_Page_2',
  'FC14': 'Write_SCO_PCM_Int_Param',
  'FC15': 'Set_VS_SCO_PCM_Sample_Rate',
  'FC18': 'Write_Pcm_Data_Format',
  'FC1A': 'Set_ACL_Fragmentation',
  'FC1B': 'Set_USB_PID_VID',
  'FC1D': 'Set_Encryption_Mode',
  'FC27': 'BSC_Write',
  'FC2C': 'Write_HCI_Preamble',
  'FC2E': 'Set_Coex_Config',
  'FC32': 'Write_Feature_Sel',
  'FC33': 'Write_Sub_Feature_Sel',
  'FC37': 'Set_Radio_Config',
  'FC38': 'Set_LE_Coex_Coding',
  'FC3A': 'Set_Tx_Power',
  'FC3B': 'Set_PLC_Configuration',
  'FC3C': 'Set_MWS_Signaling',
  'FC3D': 'Set_PCM_Data_Route',
  'FC4C': 'Write_Controller_Configuration',
  'FC4D': 'Write_SCO_Data_Format',
  'FC4E': 'Set_Audio_Config',
  'FC52': 'Enable_Dynamic_SCO_Routing',
  'FC56': 'Set_Correlation_Configuration',
  'FD57': 'LE_APCF_Command',
  'FD58': 'LE_APCF_Result',
  'FC5A': 'LE_Set_Random_Address_With_Options',
  'FC5B': 'LE_Set_Advertising_Parameters_Dual',
  'FC5C': 'LE_Write_SSP_Debug_Parameters',
  'FC5D': 'LE_Write_ADVERTISING_Parameters_Extended',
  'FC5E': 'LE_Read_ADVERTISING_Channel_Transmit_Power_Extended',
  'FC60': 'LE_Read_ADVERTISING_Filter_Settings',
  'FC62': 'LE_Write_Address_Resolution_Database',
  'FC63': 'LE_Read_Address_Resolution_Database',
  'FC66': 'LE_Subrate',
  'FC67': 'LE_Write_Scan_Parameters',
  'FC69': 'LE_Read_Scan_Parameters',
  'FC6A': 'Write_LE_Host_Support',
  'FC6C': 'LE_Write_Connection_Parameters',
  'FC6D': 'LE_Connection_Parameters_Update',
  'FC73': 'Set_Vendor_CAP',
  'FC74': 'LE_Write_Page_Scan_Parameters',
  'FC75': 'LE_Write_Extended_Advertising_Parameters',
  'FC76': 'LE_Read_Extended_Advertising_Parameters',
  'FC77': 'LE_Write_Extended_Scan_Parameters',
  'FC78': 'LE_Read_Extended_Scan_Parameters',
  'FC79': 'LE_Write_Extended_Connection_Parameters',
  'FC7A': 'LE_Read_Extended_Connection_Parameters',
  'FC7B': 'LE_Write_Extended_Peer_Supported_Features',
  'FC80': 'Controller_DEBUG_LOG',
  'FC85': 'LE_Set_CIS_CIG_Parameters',
  'FC86': 'LE_Read_CIG_Supported_Info',
  'FC88': 'LE_Write_BIS_BIG_Parameters',
  'FC89': 'LE_Read_ISO_TX_Sync',
  'FC8B': 'LE_Write_ISO_Data_Path',
  'FC8D': 'LE_Setup_ISO_Data_Path',
  'FC8F': 'LE_Set_CIS_Test_Parameters',
  'FC90': 'LE_Write_SCAN_Parameters_Extended',
  'FCA0': 'Write_Feature_Set',
  'FCA1': 'Read_Feature_Set',
  'FCA4': 'Read_Controller_Transmit_Power',
  'FCA5': 'LE_Set_Channel_Selection_Algorithm',
  'FCA6': 'LE_Set_Random_Address_Extended',
  'FCA7': 'LE_Set_Advertising_Parameters_Extended',
  'FCA8': 'LE_Write_Connection_Parameters_Extended',
  'FCA9': 'LE_Read_Connection_Parameters_Extended',
  'FCAA': 'LE_Write_Connection_Specific_Parameters',
  'FCAB': 'LE_Read_Connection_Specific_Parameters',
  'FCAC': 'LE_Write_Scan_Parameters_Extended',
  'FCAD': 'LE_Read_Scan_Parameters_Extended',
  'FCC1': 'LE_Write_Local_Supported_Features',
  'FCC2': 'LE_Read_Local_Supported_Features',
  'FCE9': 'Set_Controller_SSP_Debug_Parameters',
  'FCEA': 'Read_Controller_SSP_Debug_Parameters',
  'FCED': 'LE_APSC_Command',
};

// ── HCI Events ──
const HCI_EVENTS = {
  0x01: 'Inquiry_Complete', 0x02: 'Inquiry_Result',
  0x03: 'Connection_Complete', 0x04: 'Connection_Request',
  0x05: 'Disconnection_Complete', 0x06: 'Authentication_Complete',
  0x07: 'Remote_Name_Request_Complete', 0x08: 'Encryption_Change',
  0x0B: 'Read_Remote_Supported_Features_Complete',
  0x0C: 'Read_Remote_Version_Information_Complete',
  0x0E: 'Command_Complete', 0x0F: 'Command_Status',
  0x10: 'Hardware_Error', 0x12: 'Role_Change',
  0x13: 'Number_Of_Completed_Packets', 0x14: 'Mode_Change',
  0x16: 'PIN_Code_Request', 0x17: 'Link_Key_Request',
  0x18: 'Link_Key_Notification', 0x1B: 'Max_Slots_Change',
  0x1C: 'Read_Clock_Offset_Complete',
  0x22: 'Inquiry_Result_With_RSSI',
  0x23: 'Read_Remote_Extended_Features_Complete',
  0x2C: 'IO_Capability_Request', 0x2D: 'IO_Capability_Response',
  0x2E: 'User_Confirmation_Request', 0x2F: 'User_Passkey_Request',
  0x31: 'Simple_Pairing_Complete',
  0x3C: 'LE_Meta', 0x3E: 'LE_Meta',
  0xFF: 'Vendor_Specific',
};

const LE_META_SUBEVENTS = {
  0x01: 'LE_Connection_Complete',
  0x02: 'LE_Advertising_Report',
  0x03: 'LE_Connection_Update_Complete',
  0x04: 'LE_Read_Remote_Features_Complete',
  0x05: 'LE_Long_Term_Key_Request',
  0x06: 'LE_Remote_Connection_Parameter_Request',
  0x07: 'LE_Data_Length_Change',
  0x0A: 'LE_Enhanced_Connection_Complete',
  0x0C: 'LE_PHY_Update_Complete',
  0x0D: 'LE_Extended_Advertising_Report',
  0x12: 'LE_Periodic_Advertising_Report',
  0x13: 'LE_Periodic_Advertising_Sync_Established',
};

const HCI_ERROR_CODES = {
  0x00: 'Success', 0x01: 'Unknown HCI Command', 0x02: 'Unknown Connection Identifier',
  0x03: 'Hardware Failure', 0x04: 'Page Timeout', 0x05: 'Authentication Failure',
  0x06: 'PIN or Key Missing', 0x07: 'Memory Capacity Exceeded',
  0x08: 'Connection Timeout', 0x09: 'Connection Limit Exceeded',
  0x0C: 'Command Disallowed', 0x0D: 'Connection Rejected Limited Resources',
  0x0E: 'Connection Rejected Security Reasons',
  0x11: 'Unsupported Feature or Parameter',
  0x12: 'Invalid HCI Command Parameters',
  0x13: 'Remote User Terminated Connection',
  0x16: 'Connection Terminated by Local Host',
  0x1A: 'Unsupported Remote Feature',
  0x1F: 'Unspecified Error',
  0x22: 'LMP Response Timeout',
  0x25: 'Encryption Mode Not Acceptable',
  0x26: 'Link Key Cannot be Changed',
  0x2F: 'Insufficient Security',
  0x3A: 'Controller Busy',
  0x3B: 'Unacceptable Connection Parameters',
  0x3D: 'Connection Failed to be Established',
};

const ADDR_TYPES = ['Public', 'Random', 'Resolved Public', 'Resolved Random'];
const ADV_TYPES = ['ADV_IND', 'ADV_DIRECT_IND', 'ADV_SCAN_IND', 'ADV_NONCONN_IND', 'SCAN_RSP'];
const PHY_NAMES = { 1: 'LE 1M', 2: 'LE 2M', 4: 'LE Coded' };

// ── Helper: format address ──
function fmtAddr(bytes, offset) {
  return Array.from(bytes.slice(offset, offset + 6)).reverse()
    .map(b => b.toString(16).padStart(2, '0')).join(':').toUpperCase();
}

function fmtHex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join(' ').toUpperCase();
}

function fmtStatus(b) {
  return '0x' + b.toString(16).padStart(2, '0') + ' (' + (HCI_ERROR_CODES[b] || 'Unknown') + ')';
}

function fmtHandle(bytes, off) {
  const h = bytes[off] | ((bytes[off + 1] & 0x0F) << 8);
  return '0x' + h.toString(16).padStart(4, '0');
}

function getHandleVal(bytes, off) {
  return bytes[off] | ((bytes[off + 1] & 0x0F) << 8);
}

// ── Field builder ──
function field(name, value, rawBytes) {
  const f = { name, value };
  if (rawBytes) f.raw = fmtHex(rawBytes);
  return f;
}

// Extract UTF-8 strings from raw parameter data
function extractUtf8Strings(data) {
  const results = [];
  let i = 0;
  while (i < data.length) {
    // Look for a length byte followed by printable ASCII/UTF-8 content
    if (i + 2 < data.length) {
      const len = data[i];
      if (len >= 4 && i + 1 + len <= data.length) {
        const slice = data.slice(i + 1, i + 1 + len);
        let printable = 0;
        for (let j = 0; j < slice.length; j++) {
          const b = slice[j];
          if ((b >= 0x20 && b <= 0x7E) || b === 0x0A || b === 0x0D) printable++;
        }
        // At least 60% printable and minimum 4 chars
        if (printable >= 4 && printable / slice.length >= 0.6) {
          let text = '';
          for (let j = 0; j < slice.length; j++) {
            if (slice[j] === 0) break;
            text += String.fromCharCode(slice[j]);
          }
          text = text.trim();
          if (text.length >= 4) {
            const label = 'String @[' + i + '] (len=' + len + ')';
            results.push({ label, text });
            i += 1 + len;
            continue;
          }
        }
      }
    }
    i++;
  }
  return results.length > 0 ? results : null;
}

// ── Decode Command ──
function decodeCommand(data) {
  if (data.length < 3) return { name: 'Command (truncated)', fields: [], parameters: {} };
  const opcode = data[0] | (data[1] << 8);
  const paramLen = data[2];
  const ogf = (opcode >> 10) & 0x3f;
  const ocf = opcode & 0x3ff;
  const key = opcode.toString(16).toUpperCase().padStart(4, '0');
  let name = HCI_COMMANDS[key] || 'Unknown_Command (OGF=' + ogf + ', OCF=0x' + ocf.toString(16).padStart(4, '0') + ')';

  const fields = [
    field('Opcode', '0x' + opcode.toString(16).padStart(4, '0') + ' (' + name + ')', data.slice(0, 2)),
    field('OGF', ogf + ' (' + (OGF_NAMES[ogf] || 'Reserved') + ')'),
    field('OCF', '0x' + ocf.toString(16).padStart(4, '0')),
    field('Parameter Total Length', paramLen, data.slice(2, 3)),
  ];

  const params = data.slice(3);
  const parameters = {};

  // Command-specific parameter decoding
  switch (key) {
    case '0405': // Create_Connection
    case '0408': // Create_Connection_Cancel
    case '0409': // Accept_Connection_Request
    case '040A': // Reject_Connection_Request
    case '040B': // Link_Key_Request_Reply
    case '040C': // Link_Key_Request_Negative_Reply
    case '040E': // PIN_Code_Request_Reply
    case '0419': // Remote_Name_Request
      if (params.length >= 6) {
        const addr = fmtAddr(params, 0);
        fields.push(field('BD_ADDR', addr, params.slice(0, 6)));
        parameters['BD_ADDR'] = addr;
      }
      break;

    case '0406': // Disconnect
      if (params.length >= 3) {
        fields.push(field('Connection Handle', fmtHandle(params, 0), params.slice(0, 2)));
        fields.push(field('Reason', fmtStatus(params[2]), params.slice(2, 3)));
      }
      break;

    case '2004': // LE_Set_Random_Address
      if (params.length >= 6) {
        const addr = fmtAddr(params, 0);
        fields.push(field('Random Address', addr, params.slice(0, 6)));
        parameters['BD_ADDR'] = addr;
      }
      break;

    case '2005': // LE_Set_Advertising_Parameters
      if (params.length >= 15) {
        fields.push(field('Advertising Interval Min', (params[0] | (params[1] << 8)) + ' (0x' + (params[0] | (params[1] << 8)).toString(16) + ')', params.slice(0, 2)));
        fields.push(field('Advertising Interval Max', (params[2] | (params[3] << 8)) + ' (0x' + (params[2] | (params[3] << 8)).toString(16) + ')', params.slice(2, 4)));
        const advType = params[4];
        const advTypeNames = ['ADV_IND', 'ADV_DIRECT_IND', 'ADV_SCAN_IND', 'ADV_NONCONN_IND'];
        fields.push(field('Advertising Type', advTypeNames[advType] || advType, params.slice(4, 5)));
        fields.push(field('Own Address Type', ADDR_TYPES[params[5]] || params[5], params.slice(5, 6)));
        fields.push(field('Peer Address Type', ADDR_TYPES[params[6]] || params[6], params.slice(6, 7)));
        const peerAddr = fmtAddr(params, 7);
        fields.push(field('Peer Address', peerAddr, params.slice(7, 13)));
        fields.push(field('Advertising Channel Map', '0x' + params[13].toString(16), params.slice(13, 14)));
        const filterPolicy = params[14];
        const filterNames = ['Allow Scan/Connect from Any', 'Allow Scan from White List Only', 'Allow Connect from White List Only', 'White List for Both'];
        fields.push(field('Advertising Filter Policy', filterNames[filterPolicy] || filterPolicy, params.slice(14, 15)));
        parameters['Peer Address'] = peerAddr;
      }
      break;

    case '2007': // LE_Set_Advertising_Data
      if (params.length >= 1) {
        const dataLen = params[0];
        fields.push(field('Data Length', dataLen, params.slice(0, 1)));
        if (params.length > 1) {
          fields.push(field('Advertising Data', fmtHex(params.slice(1, 1 + dataLen)), params.slice(1, 1 + dataLen)));
          // Parse AD structures
          parseADStructures(params.slice(1, 1 + dataLen), fields);
        }
      }
      break;

    case '2008': // LE_Set_Scan_Response_Data
      if (params.length >= 1) {
        const dataLen = params[0];
        fields.push(field('Data Length', dataLen, params.slice(0, 1)));
        if (params.length > 1) {
          fields.push(field('Scan Response Data', fmtHex(params.slice(1, 1 + dataLen)), params.slice(1, 1 + dataLen)));
          parseADStructures(params.slice(1, 1 + dataLen), fields);
        }
      }
      break;

    case '2009': // LE_Set_Advertise_Enable
      if (params.length >= 1) {
        fields.push(field('Advertising Enable', params[0] ? 'Enabled (0x01)' : 'Disabled (0x00)', params.slice(0, 1)));
      }
      break;

    case '200A': // LE_Set_Scan_Parameters
      if (params.length >= 7) {
        fields.push(field('Scan Type', params[0] ? 'Active Scan' : 'Passive Scan', params.slice(0, 1)));
        fields.push(field('Scan Interval', (params[1] | (params[2] << 8)) + ' (0x' + (params[1] | (params[2] << 8)).toString(16) + ')', params.slice(1, 3)));
        fields.push(field('Scan Window', (params[3] | (params[4] << 8)) + ' (0x' + (params[3] | (params[4] << 8)).toString(16) + ')', params.slice(3, 5)));
        fields.push(field('Own Address Type', ADDR_TYPES[params[5]] || params[5], params.slice(5, 6)));
        fields.push(field('Scanning Filter Policy', params[6] === 0 ? 'Accept All' : 'Ignore Not in White List', params.slice(6, 7)));
      }
      break;

    case '200B': // LE_Set_Scan_Enable
      if (params.length >= 2) {
        fields.push(field('Scan Enable', params[0] ? 'Enabled (0x01)' : 'Disabled (0x00)', params.slice(0, 1)));
        fields.push(field('Filter Duplicates', params[1] ? 'Enabled (0x01)' : 'Disabled (0x00)', params.slice(1, 2)));
      }
      break;

    case '200C': // LE_Create_Connection
      if (params.length >= 25) {
        fields.push(field('Scan Interval', (params[0] | (params[1] << 8)), params.slice(0, 2)));
        fields.push(field('Scan Window', (params[2] | (params[3] << 8)), params.slice(2, 4)));
        fields.push(field('Filter Policy', params[4], params.slice(4, 5)));
        fields.push(field('Peer Address Type', ADDR_TYPES[params[5]] || params[5], params.slice(5, 6)));
        const peerAddr = fmtAddr(params, 6);
        fields.push(field('Peer Address', peerAddr, params.slice(6, 12)));
        fields.push(field('Own Address Type', ADDR_TYPES[params[12]] || params[12], params.slice(12, 13)));
        fields.push(field('Connection Interval Min', (params[13] | (params[14] << 8)), params.slice(13, 15)));
        fields.push(field('Connection Interval Max', (params[15] | (params[16] << 8)), params.slice(15, 17)));
        fields.push(field('Connection Latency', (params[17] | (params[18] << 8)), params.slice(17, 19)));
        fields.push(field('Supervision Timeout', (params[19] | (params[20] << 8)), params.slice(19, 21)));
        fields.push(field('Minimum CE Length', (params[21] | (params[22] << 8)), params.slice(21, 23)));
        fields.push(field('Maximum CE Length', (params[23] | (params[24] << 8)), params.slice(23, 25)));
        parameters['Peer Address'] = peerAddr;
      }
      break;

    case '2012': // LE_Connection_Update
      if (params.length >= 14) {
        fields.push(field('Connection Handle', fmtHandle(params, 0), params.slice(0, 2)));
        fields.push(field('Connection Interval Min', (params[2] | (params[3] << 8)), params.slice(2, 4)));
        fields.push(field('Connection Interval Max', (params[4] | (params[5] << 8)), params.slice(4, 6)));
        fields.push(field('Connection Latency', (params[6] | (params[7] << 8)), params.slice(6, 8)));
        fields.push(field('Supervision Timeout', (params[8] | (params[9] << 8)), params.slice(8, 10)));
        fields.push(field('Minimum CE Length', (params[10] | (params[11] << 8)), params.slice(10, 12)));
        fields.push(field('Maximum CE Length', (params[12] | (params[13] << 8)), params.slice(12, 14)));
      }
      break;

    case '2032': // LE_Extended_Create_Connection
      if (params.length >= 3) {
        fields.push(field('Filter Policy', params[0], params.slice(0, 1)));
        fields.push(field('Own Address Type', ADDR_TYPES[params[1]] || params[1], params.slice(1, 2)));
        fields.push(field('Peer Address Type', ADDR_TYPES[params[2]] || params[2], params.slice(2, 3)));
        if (params.length >= 9) {
          const peerAddr = fmtAddr(params, 3);
          fields.push(field('Peer Address', peerAddr, params.slice(3, 9)));
          parameters['Peer Address'] = peerAddr;
        }
        if (params.length >= 10) {
          const initiatingPHYs = params[9];
          fields.push(field('Initiating PHYs', '0x' + initiatingPHYs.toString(16), params.slice(9, 10)));
        }
      }
      break;

    case '2062': // LE_Set_Data_Length
      if (params.length >= 6) {
        fields.push(field('Connection Handle', fmtHandle(params, 0), params.slice(0, 2)));
        fields.push(field('Tx Octets', (params[2] | (params[3] << 8)), params.slice(2, 4)));
        fields.push(field('Tx Time', (params[4] | (params[5] << 8)), params.slice(4, 6)));
      }
      break;

    case '2037': // LE_Set_Extended_Advertising_Data
      if (params.length >= 4) {
        const advHandle = params[0];
        const operation = params[1];
        const fragPref = params[2];
        const dataLen = params[3];
        const operationNames = ['Intermediate Fragment', 'First Fragment', 'Last Fragment', 'Complete Data'];
        const fragPrefNames = ['Should Not Fragment', 'May Fragment'];

        fields.push(field('Advertising Handle', advHandle, params.slice(0, 1)));
        fields.push(field('Operation', (operationNames[operation] || 'Reserved (' + operation + ')'), params.slice(1, 2)));
        fields.push(field('Fragment Preference', (fragPrefNames[fragPref] || 'Reserved (' + fragPref + ')'), params.slice(2, 3)));
        fields.push(field('Advertising Data Length', dataLen, params.slice(3, 4)));

        if (params.length > 4 && dataLen > 0) {
          const advData = params.slice(4, 4 + dataLen);
          fields.push(field('Advertising Data', fmtHex(advData), advData));
          parseADStructures(advData, fields);
        }
      }
      break;

    case '2038': // LE_Set_Extended_Scan_Response_Data
      if (params.length >= 4) {
        const advHandle = params[0];
        const operation = params[1];
        const fragPref = params[2];
        const dataLen = params[3];
        const operationNames = ['Intermediate Fragment', 'First Fragment', 'Last Fragment', 'Complete Data'];
        const fragPrefNames = ['Should Not Fragment', 'May Fragment'];

        fields.push(field('Advertising Handle', advHandle, params.slice(0, 1)));
        fields.push(field('Operation', (operationNames[operation] || 'Reserved (' + operation + ')'), params.slice(1, 2)));
        fields.push(field('Fragment Preference', (fragPrefNames[fragPref] || 'Reserved (' + fragPref + ')'), params.slice(2, 3)));
        fields.push(field('Scan Response Data Length', dataLen, params.slice(3, 4)));

        if (params.length > 4 && dataLen > 0) {
          const scanRspData = params.slice(4, 4 + dataLen);
          fields.push(field('Scan Response Data', fmtHex(scanRspData), scanRspData));
          parseADStructures(scanRspData, fields);
        }
      }
      break;

    case '0401': // Inquiry
      if (params.length >= 5) {
        fields.push(field('LAP', '0x' + ((params[0]) | (params[1] << 8) | (params[2] << 16)).toString(16).padStart(6, '0'), params.slice(0, 3)));
        fields.push(field('Inquiry Length', params[3] + ' * 1.28s', params.slice(3, 4)));
        fields.push(field('Num Responses', params[4], params.slice(4, 5)));
      }
      break;

    case 'FD57': // LE_APCF_Command
      decodeAPCF(params, fields, parameters);
      // Build detailed summary from parsed APCF fields
      if (parameters._apcfSummary) {
        name = 'LE_APCF_Command: ' + parameters._apcfSummary;
        delete parameters._apcfSummary;
      }
      break;

    default:
      if (params.length > 0) {
        fields.push(field('Parameters', fmtHex(params), params));
        const decoded = extractUtf8Strings(params);
        if (decoded) {
          decoded.forEach(function(s) {
            fields.push(field('  Decoded: ' + s.label, s.text));
          });
          name = name + ': ' + decoded[0].text;
        }
      }
      break;
  }

  return { name, opcode, ogf, ocf, fields, parameters };
}

// ── Decode Event ──
function decodeEvent(data) {
  if (data.length < 2) return { name: 'Event (truncated)', fields: [], parameters: {} };
  const eventCode = data[0];
  const paramLen = data[1];
  const name = HCI_EVENTS[eventCode] || 'Unknown_Event (0x' + eventCode.toString(16).padStart(2, '0') + ')';
  const params = data.slice(2);

  const fields = [
    field('Event Code', '0x' + eventCode.toString(16).padStart(2, '0') + ' (' + name + ')', data.slice(0, 1)),
    field('Parameter Total Length', paramLen, data.slice(1, 2)),
  ];
  const parameters = {};
  const result = { name, eventCode, fields, parameters };

  switch (eventCode) {
    case 0x02: // Inquiry Result
      if (params.length >= 7) {
        const num = params[0];
        fields.push(field('Num Responses', num, params.slice(0, 1)));
        for (let i = 0; i < num && (1 + i * 14 + 13) <= params.length; i++) {
          const off = 1 + i * 14;
          const addr = fmtAddr(params, off);
          fields.push(field('BD_ADDR [' + i + ']', addr, params.slice(off, off + 6)));
          fields.push(field('Page Scan Repetition Mode [' + i + ']', params[off + 6], params.slice(off + 6, off + 7)));
          if (i === 0) parameters['BD_ADDR'] = addr;
        }
      }
      break;

    case 0x03: // Connection Complete
      if (params.length >= 11) {
        fields.push(field('Status', fmtStatus(params[0]), params.slice(0, 1)));
        fields.push(field('Connection Handle', fmtHandle(params, 1), params.slice(1, 3)));
        const addr = fmtAddr(params, 3);
        fields.push(field('BD_ADDR', addr, params.slice(3, 9)));
        fields.push(field('Link Type', params[9] === 0 ? 'SCO' : params[9] === 1 ? 'ACL' : 'ESCO', params.slice(9, 10)));
        fields.push(field('Encryption', params[10] ? 'Enabled' : 'Disabled', params.slice(10, 11)));
        parameters['BD_ADDR'] = addr;
        parameters['Connection Handle'] = fmtHandle(params, 1);
      }
      break;

    case 0x04: // Connection Request
      if (params.length >= 10) {
        const addr = fmtAddr(params, 0);
        fields.push(field('BD_ADDR', addr, params.slice(0, 6)));
        fields.push(field('Class of Device', fmtHex(params.slice(6, 9)), params.slice(6, 9)));
        const linkTypes = ['SCO', 'ACL', 'eSCO'];
        fields.push(field('Link Type', linkTypes[params[9]] || params[9], params.slice(9, 10)));
        parameters['BD_ADDR'] = addr;
      }
      break;

    case 0x05: // Disconnection Complete
      if (params.length >= 4) {
        fields.push(field('Status', fmtStatus(params[0]), params.slice(0, 1)));
        fields.push(field('Connection Handle', fmtHandle(params, 1), params.slice(1, 3)));
        fields.push(field('Reason', fmtStatus(params[3]), params.slice(3, 4)));
      }
      break;

    case 0x07: // Remote Name Request Complete
      if (params.length >= 7) {
        fields.push(field('Status', fmtStatus(params[0]), params.slice(0, 1)));
        const addr = fmtAddr(params, 1);
        fields.push(field('BD_ADDR', addr, params.slice(1, 7)));
        let nameEnd = params.indexOf(0, 7);
        if (nameEnd === -1) nameEnd = params.length;
        const nameStr = String.fromCharCode.apply(null, params.slice(7, nameEnd));
        fields.push(field('Remote Name', nameStr, params.slice(7, Math.min(nameEnd + 1, params.length))));
        parameters['BD_ADDR'] = addr;
      }
      break;

    case 0x08: // Encryption Change
      if (params.length >= 4) {
        fields.push(field('Status', fmtStatus(params[0]), params.slice(0, 1)));
        fields.push(field('Connection Handle', fmtHandle(params, 1), params.slice(1, 3)));
        fields.push(field('Encryption Enabled', params[3] ? 'Enabled' : 'Disabled', params.slice(3, 4)));
      }
      break;

    case 0x0E: // Command Complete
      if (params.length >= 4) {
        fields.push(field('Num HCI Command Packets', params[0], params.slice(0, 1)));
        const opcode = params[1] | (params[2] << 8);
        const ogf = (opcode >> 10) & 0x3f;
        const ocf = opcode & 0x3ff;
        const cmdKey = opcode.toString(16).toUpperCase().padStart(4, '0');
        const cmdName = HCI_COMMANDS[cmdKey] || 'Unknown';
        fields.push(field('Command Opcode', '0x' + opcode.toString(16).toUpperCase().padStart(4, '0') + ' (' + cmdName + ')', params.slice(1, 3)));
        fields.push(field('Return Parameters / Status', fmtStatus(params[3]), params.slice(3, 4)));
        result.opcode = opcode;
        result.ogf = ogf;
        result.ocf = ocf;
        parameters['_cmdCompleteName'] = cmdName;
        parameters['_cmdCompleteStatus'] = fmtStatus(params[3]);

        // Decode known return parameters
        if (cmdKey === '1009' && params.length >= 10) { // Read BD_ADDR
          const addr = fmtAddr(params, 4);
          fields.push(field('BD_ADDR', addr, params.slice(4, 10)));
          parameters['BD_ADDR'] = addr;
        } else if (cmdKey === '2003' && params.length >= 10) { // Read Local Supported Features
          const features = params.slice(4, 12);
          fields.push(field('Features', fmtHex(features), features));
          decodeLEFeatures(features, fields);
        } else if (cmdKey === '2002' && params.length >= 7) { // Read Buffer Size
          fields.push(field('LE ACL Data Packet Length', (params[4] | (params[5] << 8)), params.slice(4, 6)));
          fields.push(field('Total Num LE ACL Data Packets', params[6], params.slice(6, 7)));
        } else if (cmdKey === '2037' && params.length >= 5) { // LE_Set_Extended_Advertising_Data response
          fields.push(field('Advertising Handle', params[4], params.slice(4, 5)));
        } else if (params.length > 4) {
          fields.push(field('Return Data', fmtHex(params.slice(4)), params.slice(4)));
        }
      }
      break;

    case 0x0F: // Command Status
      if (params.length >= 4) {
        fields.push(field('Status', fmtStatus(params[0]), params.slice(0, 1)));
        fields.push(field('Num HCI Command Packets', params[1], params.slice(1, 2)));
        const opcode = params[2] | (params[3] << 8);
        const ogf = (opcode >> 10) & 0x3f;
        const ocf = opcode & 0x3ff;
        const cmdKey = opcode.toString(16).toUpperCase().padStart(4, '0');
        const cmdName = HCI_COMMANDS[cmdKey] || 'Unknown';
        fields.push(field('Command Opcode', '0x' + opcode.toString(16).toUpperCase().padStart(4, '0') + ' (' + cmdName + ')', params.slice(2, 4)));
        result.opcode = opcode;
        result.ogf = ogf;
        result.ocf = ocf;
        parameters['_cmdStatusName'] = cmdName;
        parameters['_cmdStatusValue'] = fmtStatus(params[0]);
      }
      break;

    case 0x13: // Number Of Completed Packets
      if (params.length >= 1) {
        const numH = params[0];
        fields.push(field('Number of Handles', numH, params.slice(0, 1)));
        let off = 1;
        for (let i = 0; i < numH && off + 3 < params.length; i++) {
          const h = getHandleVal(params, off);
          const completed = params[off + 2] | (params[off + 3] << 8);
          fields.push(field('Handle 0x' + h.toString(16).padStart(4, '0'), completed + ' completed', params.slice(off, off + 4)));
          off += 4;
        }
      }
      break;

    case 0x22: // Inquiry Result With RSSI
      if (params.length >= 1) {
        const num = params[0];
        fields.push(field('Num Responses', num, params.slice(0, 1)));
        for (let i = 0; i < num && (1 + i * 14 + 13) <= params.length; i++) {
          const off = 1 + i * 14;
          const addr = fmtAddr(params, off);
          fields.push(field('BD_ADDR [' + i + ']', addr));
          fields.push(field('RSSI [' + i + ']', (params[off + 13] > 127 ? params[off + 13] - 256 : params[off + 13]) + ' dBm'));
          if (i === 0) parameters['BD_ADDR'] = addr;
        }
      }
      break;

    case 0x3C: // LE Meta
    case 0x3E:
      result.subeventCode = params.length >= 1 ? params[0] : undefined;
      decodeLEMetaEvent(params, fields, parameters);
      if (params.length >= 1 && LE_META_SUBEVENTS[params[0]]) {
        result.name = LE_META_SUBEVENTS[params[0]];
      }
      break;

    default:
      if (params.length > 0) {
        fields.push(field('Parameters', fmtHex(params), params));
      }
      break;
  }

  return result;
}

// ── LE Meta Event decoder ──
function decodeLEMetaEvent(params, fields, parameters) {
  if (params.length < 1) return;
  const subEvent = params[0];
  const subName = LE_META_SUBEVENTS[subEvent] || 'Unknown LE Sub-Event (0x' + subEvent.toString(16).padStart(2, '0') + ')';
  fields.push(field('Subevent Code', '0x' + subEvent.toString(16).padStart(2, '0') + ' (' + subName + ')', params.slice(0, 1)));

  const sp = params.slice(1);

  switch (subEvent) {
    case 0x01: // LE Connection Complete
      if (sp.length >= 18) {
        fields.push(field('Status', fmtStatus(sp[0]), sp.slice(0, 1)));
        fields.push(field('Connection Handle', '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0'), sp.slice(1, 3)));
        fields.push(field('Role', sp[3] ? 'Slave' : 'Master', sp.slice(3, 4)));
        fields.push(field('Peer Address Type', ADDR_TYPES[sp[4]] || sp[4], sp.slice(4, 5)));
        const addr = fmtAddr(sp, 5);
        fields.push(field('Peer Address', addr, sp.slice(5, 11)));
        fields.push(field('Connection Interval', (sp[11] | (sp[12] << 8)) + ' (0x' + (sp[11] | (sp[12] << 8)).toString(16) + ')', sp.slice(11, 13)));
        fields.push(field('Connection Latency', sp[13] | (sp[14] << 8), sp.slice(13, 15)));
        fields.push(field('Supervision Timeout', (sp[15] | (sp[16] << 8)) + ' ms', sp.slice(15, 17)));
        fields.push(field('Master Clock Accuracy', sp[17], sp.slice(17, 18)));
        parameters['Peer Address'] = addr;
        parameters['Connection Handle'] = '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0');
      }
      break;

    case 0x02: // LE Advertising Report
      if (sp.length >= 10) {
        const num = sp[0];
        fields.push(field('Num Reports', num, sp.slice(0, 1)));
        let off = 1;
        for (let i = 0; i < num && off + 9 <= sp.length; i++) {
          fields.push(field('Event Type [' + i + ']', ADV_TYPES[sp[off]] || sp[off]));
          fields.push(field('Address Type [' + i + ']', ADDR_TYPES[sp[off + 1]] || sp[off + 1]));
          const addr = fmtAddr(sp, off + 2);
          fields.push(field('Peer Address [' + i + ']', addr, sp.slice(off + 2, off + 8)));
          const dataLen = sp[off + 8];
          fields.push(field('Data Length [' + i + ']', dataLen));
          if (dataLen > 0 && off + 9 + dataLen <= sp.length) {
            fields.push(field('Data [' + i + ']', fmtHex(sp.slice(off + 9, off + 9 + dataLen))));
            parseADStructures(sp.slice(off + 9, off + 9 + dataLen), fields);
          }
          if (off + 9 + dataLen < sp.length) {
            const rssi = sp[off + 9 + dataLen];
            fields.push(field('RSSI [' + i + ']', (rssi > 127 ? rssi - 256 : rssi) + ' dBm'));
          }
          off += 9 + dataLen + 1;
          if (i === 0) parameters['Peer Address'] = addr;
        }
      }
      break;

    case 0x03: // LE Connection Update Complete
      if (sp.length >= 9) {
        fields.push(field('Status', fmtStatus(sp[0]), sp.slice(0, 1)));
        fields.push(field('Connection Handle', '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0'), sp.slice(1, 3)));
        fields.push(field('Connection Interval', (sp[3] | (sp[4] << 8)), sp.slice(3, 5)));
        fields.push(field('Connection Latency', sp[5] | (sp[6] << 8), sp.slice(5, 7)));
        fields.push(field('Supervision Timeout', (sp[7] | (sp[8] << 8)) + ' ms', sp.slice(7, 9)));
      }
      break;

    case 0x04: // LE Read Remote Features Complete
      if (sp.length >= 12) {
        fields.push(field('Status', fmtStatus(sp[0]), sp.slice(0, 1)));
        fields.push(field('Connection Handle', '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0'), sp.slice(1, 3)));
        const features = sp.slice(3, 11);
        fields.push(field('LE Features', fmtHex(features), features));
        decodeLEFeatures(features, fields);
      }
      break;

    case 0x07: // LE Data Length Change
      if (sp.length >= 11) {
        fields.push(field('Connection Handle', '0x' + (sp[0] | (sp[1] << 8)).toString(16).padStart(4, '0'), sp.slice(0, 2)));
        fields.push(field('Max Tx Octets', sp[2] | (sp[3] << 8), sp.slice(2, 4)));
        fields.push(field('Max Tx Time', sp[4] | (sp[5] << 8), sp.slice(4, 6)));
        fields.push(field('Max Rx Octets', sp[6] | (sp[7] << 8), sp.slice(6, 8)));
        fields.push(field('Max Rx Time', sp[8] | (sp[9] << 8), sp.slice(8, 10)));
      }
      break;

    case 0x0A: // LE Enhanced Connection Complete
      if (sp.length >= 30) {
        fields.push(field('Status', fmtStatus(sp[0]), sp.slice(0, 1)));
        fields.push(field('Connection Handle', '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0'), sp.slice(1, 3)));
        fields.push(field('Role', sp[3] ? 'Slave' : 'Master', sp.slice(3, 4)));
        fields.push(field('Peer Address Type', ADDR_TYPES[sp[4]] || sp[4], sp.slice(4, 5)));
        const addr = fmtAddr(sp, 5);
        fields.push(field('Peer Address', addr, sp.slice(5, 11)));
        fields.push(field('Local Resolvable Private Address', fmtAddr(sp, 11), sp.slice(11, 17)));
        fields.push(field('Peer Resolvable Private Address', fmtAddr(sp, 17), sp.slice(17, 23)));
        fields.push(field('Connection Interval', (sp[23] | (sp[24] << 8)), sp.slice(23, 25)));
        fields.push(field('Connection Latency', sp[25] | (sp[26] << 8), sp.slice(25, 27)));
        fields.push(field('Supervision Timeout', (sp[27] | (sp[28] << 8)) + ' ms', sp.slice(27, 29)));
        parameters['Peer Address'] = addr;
      }
      break;

    case 0x0C: // LE PHY Update Complete
      if (sp.length >= 5) {
        fields.push(field('Status', fmtStatus(sp[0]), sp.slice(0, 1)));
        fields.push(field('Connection Handle', '0x' + (sp[1] | (sp[2] << 8)).toString(16).padStart(4, '0'), sp.slice(1, 3)));
        fields.push(field('TX PHY', PHY_NAMES[sp[3]] || sp[3], sp.slice(3, 4)));
        fields.push(field('RX PHY', PHY_NAMES[sp[4]] || sp[4], sp.slice(4, 5)));
      }
      break;

    case 0x0D: // LE Extended Advertising Report
      if (sp.length >= 6) {
        const num = sp[0];
        fields.push(field('Num Reports', num, sp.slice(0, 1)));
        let off = 1;
        for (let i = 0; i < num && off + 6 <= sp.length; i++) {
          const eventType = sp[off] | (sp[off + 1] << 8);
          const advProps = [];
          if (eventType & 0x01) advProps.push('Connectable');
          if (eventType & 0x02) advProps.push('Scannable');
          if (eventType & 0x04) advProps.push('Directed');
          if (eventType & 0x08) advProps.push('Scan Response');
          if (eventType & 0x10) advProps.push('Legacy');
          fields.push(field('Event Type [' + i + ']', advProps.join(', ') || '0x' + eventType.toString(16)));
          const addrType = sp[off + 2];
          fields.push(field('Address Type [' + i + ']', ADDR_TYPES[addrType] || addrType));
          const addr = fmtAddr(sp, off + 3);
          fields.push(field('Peer Address [' + i + ']', addr, sp.slice(off + 3, off + 9)));
          off += 9;
          if (off + 1 <= sp.length) {
            const priPhy = sp[off++];
            fields.push(field('Primary PHY [' + i + ']', PHY_NAMES[priPhy] || priPhy));
          }
          if (off + 1 <= sp.length) {
            const secPhy = sp[off++];
            fields.push(field('Secondary PHY [' + i + ']', PHY_NAMES[secPhy] || secPhy));
          }
          if (off + 1 <= sp.length) {
            const sid = sp[off++];
            fields.push(field('Advertising SID [' + i + ']', sid === 0xFF ? 'Not Available' : sid));
          }
          if (off + 1 <= sp.length) {
            const txPower = sp[off++];
            fields.push(field('TX Power [' + i + ']', (txPower > 127 ? txPower - 256 : txPower) + ' dBm'));
          }
          if (off + 1 <= sp.length) {
            const rssi = sp[off++];
            fields.push(field('RSSI [' + i + ']', (rssi > 127 ? rssi - 256 : rssi) + ' dBm'));
          }
          if (off + 2 <= sp.length) {
            const perAdvInt = sp[off] | (sp[off + 1] << 8);
            fields.push(field('Periodic Adv Interval [' + i + ']', perAdvInt === 0 ? 'None' : perAdvInt * 1.25 + ' ms', sp.slice(off, off + 2)));
            off += 2;
          }
          if (off + 7 <= sp.length) {
            fields.push(field('Direct Address Type [' + i + ']', ADDR_TYPES[sp[off]] || sp[off], sp.slice(off, off + 1)));
            const dirAddr = fmtAddr(sp, off + 1);
            fields.push(field('Direct Address [' + i + ']', dirAddr, sp.slice(off + 1, off + 7)));
            off += 7;
          }
          if (off + 1 <= sp.length) {
            const dataLen = sp[off++];
            if (dataLen > 0 && off + dataLen <= sp.length) {
              fields.push(field('Data [' + i + ']', fmtHex(sp.slice(off, off + dataLen))));
              parseADStructures(sp.slice(off, off + dataLen), fields);
              off += dataLen;
            }
          }
          if (i === 0) parameters['Peer Address'] = addr;
        }
      }
      break;

    default:
      if (sp.length > 0) {
        fields.push(field('Subevent Data', fmtHex(sp), sp));
      }
      break;
  }
}

// ── LE Features decoder ──
function decodeLEFeatures(features, fields) {
  const featureNames = [
    'LE Encryption', 'Connection Parameters Request',
    'Extended Reject Indication', 'Slave-Initiated Feature Exchange',
    'LE Ping', 'LE Data Packet Length Extension',
    'LL Privacy', 'Extended Scanner Filter Policies',
    'LE 2M PHY', 'Stable Modulation Index - TX',
    'Stable Modulation Index - RX', 'LE Coded PHY',
    'LE Extended Advertising', 'LE Periodic Advertising',
    'Channel Selection Algorithm #2', 'LE Power Class 1',
    'Minimum Number of Used Channels', 'Connection CTE Request',
    'Connection CTE Response', 'Antenna Switching during CTE RX',
    'Antenna Switching during CTE TX', 'RX CTE',
    'Periodic Advertising Sync TX', 'Periodic Advertising Sync Transfer - Recv',
  ];
  for (let i = 0; i < featureNames.length && i < features.length * 8; i++) {
    if (features[i >> 3] & (1 << (i & 7))) {
      fields.push(field('  ' + featureNames[i], 'Supported'));
    }
  }
}

// ── AD Structure parser ──
function parseADStructures(data, fields) {
  let off = 0;
  while (off + 2 <= data.length) {
    const len = data[off];
    if (len === 0 || off + 1 + len > data.length) break;
    const type = data[off + 1];
    const adData = data.slice(off + 2, off + 1 + len);
    const AD_TYPES = {
      0x01: 'Flags', 0x02: 'Incomplete List of 16-bit Service UUIDs',
      0x03: 'Complete List of 16-bit Service UUIDs',
      0x04: 'Incomplete List of 32-bit Service UUIDs',
      0x05: 'Complete List of 32-bit Service UUIDs',
      0x06: 'Incomplete List of 128-bit Service UUIDs',
      0x07: 'Complete List of 128-bit Service UUIDs',
      0x08: 'Shortened Local Name', 0x09: 'Complete Local Name',
      0x0A: 'TX Power Level', 0x0D: 'Class of Device',
      0x10: 'Device ID', 0x16: 'Service Data (16-bit UUID)',
      0x19: 'Appearance', 0x20: 'Service Data (32-bit UUID)',
      0x21: 'Service Data (128-bit UUID)', 0x24: 'URI',
      0xFF: 'Manufacturer Specific Data',
    };
    const typeName = AD_TYPES[type] || 'Unknown (0x' + type.toString(16) + ')';
    let val = fmtHex(adData);
    if (type === 0x09 || type === 0x08) {
      val = String.fromCharCode.apply(null, adData);
    } else if (type === 0x0A && adData.length >= 1) {
      val = (adData[0] > 127 ? adData[0] - 256 : adData[0]) + ' dBm';
    } else if (type === 0x01 && adData.length >= 1) {
      const flags = [];
      if (adData[0] & 0x01) flags.push('LE Limited Discoverable');
      if (adData[0] & 0x02) flags.push('LE General Discoverable');
      if (adData[0] & 0x04) flags.push('BR/EDR Not Supported');
      if (adData[0] & 0x08) flags.push('Simultaneous LE + BR/EDR');
      val = flags.join(', ') || 'None';
    } else if (type === 0x19 && adData.length >= 2) {
      val = '0x' + (adData[0] | (adData[1] << 8)).toString(16).padStart(4, '0');
    } else if ((type === 0x02 || type === 0x03) && adData.length >= 2) {
      // 16-bit Service UUID list
      const uuids = [];
      for (let i = 0; i + 2 <= adData.length; i += 2) {
        uuids.push('0x' + (adData[i] | (adData[i + 1] << 8)).toString(16).padStart(4, '0'));
      }
      val = uuids.join(', ');
    } else if ((type === 0x04 || type === 0x05) && adData.length >= 4) {
      // 32-bit Service UUID list
      const uuids = [];
      for (let i = 0; i + 4 <= adData.length; i += 4) {
        uuids.push('0x' + ((adData[i] | (adData[i + 1] << 8) | (adData[i + 2] << 16) | (adData[i + 3] << 24)) >>> 0).toString(16).padStart(8, '0'));
      }
      val = uuids.join(', ');
    } else if ((type === 0x06 || type === 0x07) && adData.length >= 16) {
      // 128-bit Service UUID list
      const uuids = [];
      for (let i = 0; i + 16 <= adData.length; i += 16) {
        const parts = [];
        for (let j = 15; j >= 0; j--) parts.push(adData[i + j].toString(16).padStart(2, '0'));
        uuids.push(parts.join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5'));
      }
      val = uuids.join(', ');
    } else if (type === 0x16 && adData.length >= 2) {
      // Service Data - 16-bit UUID
      const svcUuid = '0x' + (adData[0] | (adData[1] << 8)).toString(16).padStart(4, '0');
      val = 'UUID: ' + svcUuid + ' Data: ' + fmtHex(adData.slice(2));
      // SoftBus service data (0xFDEE) - parse sub-business type
      if ((adData[0] | (adData[1] << 8)) === 0xFDEE && adData.length >= 4) {
        const subBiz = '0x' + ((adData[2] << 8) | adData[3]).toString(16).padStart(4, '0');
        const bizNames = {
          '0x0605': '组网心跳', '0x0620': 'Burst广播', '0x0405': '分布式发现',
          '0x0101': '靠近发现', '0x0102': '虚连接', '0x0103': 'HMS NearBy',
          '0x0104': '扫描发现', '0x0105': '分布式发现', '0x0106': '碰一碰',
          '0x0015': '事件广播',
        };
        const bizName = bizNames[subBiz] || '软总线(' + subBiz + ')';
        fields.push(field('  AD: 软总线业务', bizName + ' (' + subBiz + ')', adData.slice(2, 4)));
      }
    } else if (type === 0x20 && adData.length >= 4) {
      // Service Data - 32-bit UUID
      const svcUuid = '0x' + ((adData[0] | (adData[1] << 8) | (adData[2] << 16) | (adData[3] << 24)) >>> 0).toString(16).padStart(8, '0');
      val = 'UUID: ' + svcUuid + ' Data: ' + fmtHex(adData.slice(4));
    } else if (type === 0x21 && adData.length >= 16) {
      // Service Data - 128-bit UUID
      const parts = [];
      for (let j = 15; j >= 0; j--) parts.push(adData[j].toString(16).padStart(2, '0'));
      const svcUuid = parts.join('').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
      val = 'UUID: ' + svcUuid + ' Data: ' + fmtHex(adData.slice(16));
    } else if (type === 0xFF && adData.length >= 2) {
      // Manufacturer Specific Data
      const companyId = adData[0] | (adData[1] << 8);
      const companyNames = {
        0x0006: 'Microsoft', 0x004C: 'Apple', 0x0059: 'Nordic Semi',
        0x0078: 'Nordic Semi', 0x0087: 'Garmin', 0x00E0: 'Google',
        0x0171: 'Rivian', 0x019B: 'Tile', 0x01A8: 'GMC',
        0x0215: 'Amazon', 0x0301: 'Qualcomm',
      };
      const cName = companyNames[companyId] || 'Unknown';
      val = 'Company: ' + cName + ' (0x' + companyId.toString(16).padStart(4, '0') + ') Data: ' + fmtHex(adData.slice(2));
      // SoftBus manufacturer data (0x027D)
      if (companyId === 0x027D) {
        fields.push(field('  AD: 软总线业务', '厂商数据 0x027D', adData.slice(0, 2)));
      }
    }
    fields.push(field('  AD: ' + typeName, val, data.slice(off, off + 1 + len)));
    off += 1 + len;
  }
}

// ── Decode ACL ──
function decodeACL(data) {
  if (data.length < 4) return { name: 'ACL (truncated)', fields: [], parameters: {} };

  const handle = getHandleVal(data, 0);
  const pbFlag = (data[1] >> 4) & 0x03;
  const bcFlag = (data[1] >> 6) & 0x03;
  const aclLen = data[2] | (data[3] << 8);
  const pbNames = ['First Non-flushable', 'Continuing', 'First Flushable', 'Complete'];

  const fields = [
    field('Connection Handle', '0x' + handle.toString(16).padStart(4, '0'), data.slice(0, 2)),
    field('PB Flag', pbFlag + ' (' + pbNames[pbFlag] + ')'),
    field('BC Flag', bcFlag),
    field('Data Total Length', aclLen, data.slice(2, 4)),
  ];
  const parameters = { 'Connection Handle': '0x' + handle.toString(16).padStart(4, '0') };

  const payload = data.slice(4);

  // L2CAP decode
  if (pbFlag === 0 || pbFlag === 2) { // First packet
    if (payload.length >= 4) {
      const l2capLen = payload[0] | (payload[1] << 8);
      const l2capCid = payload[2] | (payload[3] << 8);
      const cidNames = { 0x0001: 'Signaling', 0x0004: 'Attribute (ATT)', 0x0005: 'Signaling (LE)', 0x0006: 'SMP', 0x0007: 'SMP (BR/EDR)' };
      fields.push(field('L2CAP Length', l2capLen, payload.slice(0, 2)));
      fields.push(field('L2CAP Channel ID', l2capCid + ' (' + (cidNames[l2capCid] || 'Data') + ')', payload.slice(2, 4)));

      const l2capPayload = payload.slice(4);

      // ATT Protocol decode
      if (l2capCid === 0x0004 && l2capPayload.length >= 1) {
        decodeATT(l2capPayload, fields);
      }
      // SMP decode
      else if ((l2capCid === 0x0006 || l2capCid === 0x0007) && l2capPayload.length >= 1) {
        decodeSMP(l2capPayload, fields);
      }
      // LE Signaling
      else if (l2capCid === 0x0005 && l2capPayload.length >= 4) {
        const sigCode = l2capPayload[0];
        const sigId = l2capPayload[1];
        const sigLen = l2capPayload[2] | (l2capPayload[3] << 8);
        const SIG_CODES = {
          0x01: 'Connection Parameter Update Request',
          0x02: 'Connection Parameter Update Response',
          0x04: 'LE Credit Based Connection Request',
          0x05: 'LE Credit Based Connection Response',
          0x14: 'Command Reject',
        };
        fields.push(field('Signaling Code', '0x' + sigCode.toString(16) + ' (' + (SIG_CODES[sigCode] || 'Unknown') + ')'));
        fields.push(field('Identifier', '0x' + sigId.toString(16).padStart(2, '0')));
        fields.push(field('Data Length', sigLen));
        if (sigCode === 0x01 && l2capPayload.length >= 12) {
          fields.push(field('Interval Min', (l2capPayload[4] | (l2capPayload[5] << 8))));
          fields.push(field('Interval Max', (l2capPayload[6] | (l2capPayload[7] << 8))));
          fields.push(field('Slave Latency', (l2capPayload[8] | (l2capPayload[9] << 8))));
          fields.push(field('Timeout Multiplier', (l2capPayload[10] | (l2capPayload[11] << 8))));
        } else if (sigCode === 0x02 && l2capPayload.length >= 6) {
          fields.push(field('Result', l2capPayload[4] | (l2capPayload[5] << 8) === 0 ? 'Accepted' : 'Rejected'));
        }
      }

      if (l2capPayload.length > 0) {
        fields.push(field('L2CAP Payload', fmtHex(l2capPayload), l2capPayload));
      }
    }
  } else {
    // Continuing fragment
    if (payload.length > 0) {
      fields.push(field('Continuation Data', fmtHex(payload), payload));
    }
  }

  return { name: 'ACL Data', fields, parameters };
}

// ── ATT Protocol decoder ──
function decodeATT(data, fields) {
  const opcode = data[0];
  const ATT_OPS = {
    0x01: 'Error Response', 0x02: 'Exchange MTU Request',
    0x03: 'Exchange MTU Response', 0x04: 'Find Information Request',
    0x05: 'Find Information Response', 0x06: 'Find By Type Value Request',
    0x07: 'Find By Type Value Response',
    0x08: 'Read By Type Request', 0x09: 'Read By Type Response',
    0x0A: 'Read Request', 0x0B: 'Read Response',
    0x0C: 'Read Blob Request', 0x0D: 'Read Blob Response',
    0x0E: 'Read Multiple Request', 0x0F: 'Read Multiple Response',
    0x10: 'Read By Group Type Request', 0x11: 'Read By Group Type Response',
    0x12: 'Write Request', 0x13: 'Write Response',
    0x16: 'Prepare Write Request', 0x17: 'Prepare Write Response',
    0x18: 'Execute Write Request', 0x19: 'Execute Write Response',
    0x1B: 'Handle Value Notification', 0x1D: 'Handle Value Indication',
    0x52: 'Write Command',
  };
  const opName = ATT_OPS[opcode] || 'Unknown (0x' + opcode.toString(16) + ')';
  fields.push(field('ATT Opcode', '0x' + opcode.toString(16).padStart(2, '0') + ' (' + opName + ')', data.slice(0, 1)));

  switch (opcode) {
    case 0x02: // Exchange MTU Request
      if (data.length >= 3) fields.push(field('Client RX MTU', data[1] | (data[2] << 8), data.slice(1, 3)));
      break;
    case 0x03: // Exchange MTU Response
      if (data.length >= 3) fields.push(field('Server RX MTU', data[1] | (data[2] << 8), data.slice(1, 3)));
      break;
    case 0x08: // Read By Type Request
    case 0x09: // Read By Type Response
      if (data.length >= 5) {
        fields.push(field('Starting Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        fields.push(field('Ending Handle', '0x' + (data[3] | (data[4] << 8)).toString(16).padStart(4, '0'), data.slice(3, 5)));
      }
      if (opcode === 0x08 && data.length > 5) {
        fields.push(field('UUID', fmtHex(data.slice(5)), data.slice(5)));
      }
      if (opcode === 0x09 && data.length >= 6) {
        fields.push(field('Length', data[5], data.slice(5, 6)));
        if (data.length > 6) fields.push(field('Attribute Data List', fmtHex(data.slice(6)), data.slice(6)));
      }
      break;
    case 0x0A: // Read Request
    case 0x0B: // Read Response
      if (opcode === 0x0A && data.length >= 3) {
        fields.push(field('Attribute Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
      }
      if (opcode === 0x0B && data.length > 1) {
        fields.push(field('Attribute Value', fmtHex(data.slice(1)), data.slice(1)));
      }
      break;
    case 0x10: // Read By Group Type Request
      if (data.length >= 7) {
        fields.push(field('Starting Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        fields.push(field('Ending Handle', '0x' + (data[3] | (data[4] << 8)).toString(16).padStart(4, '0'), data.slice(3, 5)));
        fields.push(field('UUID', fmtHex(data.slice(5)), data.slice(5)));
      }
      break;
    case 0x11: // Read By Group Type Response
      if (data.length >= 2) {
        fields.push(field('Length', data[1], data.slice(1, 2)));
        if (data.length > 2) fields.push(field('Attribute Data List', fmtHex(data.slice(2)), data.slice(2)));
      }
      break;
    case 0x12: // Write Request
      if (data.length >= 3) {
        fields.push(field('Attribute Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        if (data.length > 3) fields.push(field('Attribute Value', fmtHex(data.slice(3)), data.slice(3)));
      }
      break;
    case 0x52: // Write Command
      if (data.length >= 3) {
        fields.push(field('Attribute Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        if (data.length > 3) fields.push(field('Attribute Value', fmtHex(data.slice(3)), data.slice(3)));
      }
      break;
    case 0x1B: // Handle Value Notification
      if (data.length >= 3) {
        fields.push(field('Attribute Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        if (data.length > 3) fields.push(field('Attribute Value', fmtHex(data.slice(3)), data.slice(3)));
      }
      break;
    case 0x1D: // Handle Value Indication
      if (data.length >= 3) {
        fields.push(field('Attribute Handle', '0x' + (data[1] | (data[2] << 8)).toString(16).padStart(4, '0'), data.slice(1, 3)));
        if (data.length > 3) fields.push(field('Attribute Value', fmtHex(data.slice(3)), data.slice(3)));
      }
      break;
    case 0x01: // Error Response
      if (data.length >= 5) {
        fields.push(field('Request Opcode', '0x' + data[1].toString(16)));
        fields.push(field('Attribute Handle', '0x' + (data[2] | (data[3] << 8)).toString(16).padStart(4, '0')));
        const errCodes = { 0x01: 'Invalid Handle', 0x02: 'Read Not Permitted', 0x03: 'Write Not Permitted', 0x06: 'Request Not Supported', 0x0A: 'Attribute Not Found', 0x0D: 'Invalid Attribute Length' };
        fields.push(field('Error Code', '0x' + data[4].toString(16) + ' (' + (errCodes[data[4]] || 'Unknown') + ')'));
      }
      break;
    default:
      if (data.length > 1) fields.push(field('ATT Data', fmtHex(data.slice(1)), data.slice(1)));
      break;
  }
}

// ── SMP Protocol decoder ──
function decodeSMP(data, fields) {
  const cmd = data[0];
  const SMP_CMDS = {
    0x01: 'Pairing Request', 0x02: 'Pairing Response',
    0x03: 'Pairing Confirm', 0x04: 'Pairing Random',
    0x05: 'Pairing Failed', 0x08: 'Security Request',
  };
  fields.push(field('SMP Command', '0x' + cmd.toString(16) + ' (' + (SMP_CMDS[cmd] || 'Unknown') + ')', data.slice(0, 1)));
  if (cmd === 0x01 && data.length >= 7) {
    fields.push(field('IO Capability', data[1]));
    fields.push(field('OOB Data Flag', data[2]));
    fields.push(field('Auth Req', '0x' + data[3].toString(16)));
    fields.push(field('Max Encryption Key Size', data[4]));
    fields.push(field('Initiator Key Distribution', '0x' + data[5].toString(16)));
    fields.push(field('Responder Key Distribution', '0x' + data[6].toString(16)));
  } else if (cmd === 0x08 && data.length >= 2) {
    fields.push(field('Auth Req', '0x' + data[1].toString(16)));
  }
}

// ── Decode SCO ──
function decodeSCO(data) {
  if (data.length < 3) return { name: 'SCO (truncated)', fields: [], parameters: {} };
  const handle = getHandleVal(data, 0);
  const length = data[2];
  const fields = [
    field('Connection Handle', '0x' + handle.toString(16).padStart(4, '0'), data.slice(0, 2)),
    field('Data Total Length', length, data.slice(2, 3)),
  ];
  if (data.length > 3) {
    fields.push(field('Data', fmtHex(data.slice(3)), data.slice(3)));
  }
  return { name: 'SCO Data', fields, parameters: { 'Connection Handle': '0x' + handle.toString(16).padStart(4, '0') } };
}

// ── LE_APCF_Command decoder ──
const APCF_SUB_NAMES = {
  0x00: 'APCF_Enable',
  0x01: 'APCF_Set_Filtering_Parameters',
  0x02: 'APCF_Broadcaster_Address',
  0x03: 'APCF_Service_UUID',
  0x04: 'APCF_Solicitation_UUID',
  0x05: 'APCF_Local_Name',
  0x06: 'APCF_Manufacturer_Data',
  0x07: 'APCF_Service_Data',
  0x08: 'APCF_Transport_Discovery_Service',
  0x09: 'APCF_AD_Type_Filter',
  0xFF: 'APCF_Read_Extended_Features',
};

const APCF_ACTIONS = { 0x00: 'Add', 0x01: 'Delete', 0x02: 'Clear' };
const APCF_DELIVERY_MODES = { 0x00: 'Immediate', 0x01: 'On Found', 0x02: 'Batched' };

function decodeAPCF(params, fields, parameters) {
  if (params.length < 1) return;
  const subOpcode = params[0];
  const subName = APCF_SUB_NAMES[subOpcode] || 'Unknown APCF Sub (0x' + subOpcode.toString(16) + ')';
  const sp = params.slice(1);

  fields.push(field('APCF Sub-Opcode', '0x' + subOpcode.toString(16).padStart(2, '0') + ' (' + subName + ')', params.slice(0, 1)));
  parameters['APCF_SubOpcode'] = subName;

  switch (subOpcode) {
    case 0x00: // Enable
      if (sp.length >= 1) {
        fields.push(field('APCF Enable', sp[0] ? 'Enabled (0x01)' : 'Disabled (0x00)', sp.slice(0, 1)));
        parameters._apcfSummary = 'Enable=' + (sp[0] ? 'ON' : 'OFF');
      }
      break;

    case 0x01: // Set Filtering Parameters
      if (sp.length >= 9) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        const featSel = sp[2] | (sp[3] << 8);
        const featBits = [];
        if (featSel & 0x01) featBits.push('Broadcast Address');
        if (featSel & 0x02) featBits.push('Service Data Change');
        if (featSel & 0x04) featBits.push('Service UUID');
        if (featSel & 0x08) featBits.push('Solicitation UUID');
        if (featSel & 0x10) featBits.push('Local Name');
        if (featSel & 0x20) featBits.push('Manufacturer Data');
        if (featSel & 0x40) featBits.push('Service Data');
        if (featSel & 0x80) featBits.push('Transport Discovery Service');
        if (featSel & 0x100) featBits.push('AD Type');
        fields.push(field('APCF Feature Selection', featBits.join(', ') || 'None (0x' + featSel.toString(16) + ')', sp.slice(2, 4)));
        const listLogic = sp[4] | (sp[5] << 8);
        const listLogicStr = [];
        for (let b = 0; b < 9; b++) {
          if (featSel & (1 << b)) {
            listLogicStr.push((listLogic & (1 << b)) ? 'AND' : 'OR');
          }
        }
        fields.push(field('APCF List Logic Type', listLogicStr.join(', ') || 'N/A', sp.slice(4, 6)));
        const filterLogic = sp[6] === 0 ? 'OR' : 'AND';
        fields.push(field('APCF Filter Logic Type', filterLogic + ' (0x0' + sp[6] + ')', sp.slice(6, 7)));
        const rssiHigh = sp[7] > 127 ? sp[7] - 256 : sp[7];
        fields.push(field('RSSI High Threshold', rssiHigh + ' dBm', sp.slice(7, 8)));
        const deliveryMode = APCF_DELIVERY_MODES[sp[8]] || 'Unknown (' + sp[8] + ')';
        fields.push(field('Delivery Mode', deliveryMode, sp.slice(8, 9)));

        // Build detailed summary
        let summaryParts = [APCF_ACTIONS[action] || 'Action(' + action + ')'];
        summaryParts.push('Filter[' + sp[1] + ']');
        if (featBits.length > 0) summaryParts.push(featBits.join('+'));
        summaryParts.push(filterLogic);
        summaryParts.push('RSSI>' + rssiHigh + 'dBm');
        summaryParts.push(deliveryMode);

        if (sp[8] === 0x01 && sp.length >= 17) { // on_found
          const onFoundTimeout = sp[9] | (sp[10] << 8);
          const onFoundCount = sp[11];
          const rssiLow = sp[12] > 127 ? sp[12] - 256 : sp[12];
          const onLostTimeout = sp[13] | (sp[14] << 8);
          const trackEntries = sp[15] | (sp[16] << 8);
          fields.push(field('On Found Timeout', onFoundTimeout + ' ms', sp.slice(9, 11)));
          fields.push(field('On Found Timeout Count', onFoundCount, sp.slice(11, 12)));
          fields.push(field('RSSI Low Threshold', rssiLow + ' dBm', sp.slice(12, 13)));
          fields.push(field('On Lost Timeout', onLostTimeout + ' ms', sp.slice(13, 15)));
          fields.push(field('Num of Tracking Entries', trackEntries, sp.slice(15, 17)));
          summaryParts.push('OnFound=' + onFoundTimeout + 'ms');
          summaryParts.push('RSSI<' + rssiLow + 'dBm');
          summaryParts.push('OnLost=' + onLostTimeout + 'ms');
          summaryParts.push('Track=' + trackEntries);
        } else {
          if (sp.length > 9) {
            fields.push(field('Remaining Params', fmtHex(sp.slice(9)), sp.slice(9)));
          }
        }
        parameters._apcfSummary = summaryParts.join(' ');
      }
      break;

    case 0x02: // Broadcaster Address
      if (sp.length >= 9) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        const addr = fmtAddr(sp, 2);
        fields.push(field('APCF Broadcaster Address', addr, sp.slice(2, 8)));
        const addrType = sp[8];
        const addrTypeNames = ['Public', 'Random', 'NA (Ignore Address Type)'];
        fields.push(field('APCF Application Address Type', addrTypeNames[addrType] || addrType, sp.slice(8, 9)));
        parameters['BD_ADDR'] = addr;
        parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] Addr=' + addr + ' (' + (addrTypeNames[addrType] || addrType) + ')';
      }
      break;

    case 0x03: // Service UUID
    case 0x04: // Solicitation UUID
      if (sp.length >= 3) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        if (action !== 0x02 && sp.length > 2) { // Not Clear
          const dataLen = sp.length - 2;
          const halfLen = Math.floor(dataLen / 2);
          const uuidBytes = sp.slice(2, 2 + halfLen);
          const maskBytes = sp.slice(2 + halfLen, 2 + halfLen * 2);
          const uuidType = halfLen === 2 ? '16-bit' : halfLen === 4 ? '32-bit' : '128-bit';
          const label = subOpcode === 0x03 ? 'APCF UUID' : 'APCF Solicitation UUID';
          fields.push(field(label + ' (' + uuidType + ')', fmtHex(uuidBytes), uuidBytes));
          fields.push(field(label + ' Mask (' + uuidType + ')', fmtHex(maskBytes), maskBytes));
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ' + label + '(' + uuidType + ')=' + fmtHex(uuidBytes);
        } else {
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + ']';
        }
      }
      break;

    case 0x05: // Local Name
      if (sp.length >= 2) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        if (action !== 0x02 && sp.length > 2) { // Not Clear
          const dataLen = sp.length - 2;
          const halfLen = Math.floor(dataLen / 2);
          const dataBytes = sp.slice(2, 2 + halfLen);
          const maskBytes = sp.slice(2 + halfLen, 2 + halfLen * 2);
          let dataStr = fmtHex(dataBytes);
          try { const s = String.fromCharCode.apply(null, dataBytes); if (/^[\x20-\x7E]+$/.test(s)) dataStr = s; } catch(e) {}
          fields.push(field('APCF_LocName_Data', fmtHex(dataBytes), dataBytes));
          fields.push(field('APCF_LocName_Mask', fmtHex(maskBytes), maskBytes));
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] LocName="' + dataStr + '"';
        } else {
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] LocName';
        }
      }
      break;

    case 0x06: // Manufacturer Data
      if (sp.length >= 2) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        if (action !== 0x02 && sp.length > 2) { // Not Clear
          const dataLen = sp.length - 2;
          const halfLen = Math.floor(dataLen / 2);
          const dataBytes = sp.slice(2, 2 + halfLen);
          const maskBytes = sp.slice(2 + halfLen, 2 + halfLen * 2);
          let compId = '';
          if (dataBytes.length >= 2) compId = ' Company=0x' + (dataBytes[0] | (dataBytes[1] << 8)).toString(16).padStart(4, '0');
          fields.push(field('APCF_Manu_Data', fmtHex(dataBytes), dataBytes));
          fields.push(field('APCF_Manu_Data_Mask', fmtHex(maskBytes), maskBytes));
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ManuData' + compId;
        } else {
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ManuData';
        }
      }
      break;

    case 0x07: // Service Data
      if (sp.length >= 2) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        if (action !== 0x02 && sp.length > 2) { // Not Clear
          const dataLen = sp.length - 2;
          const halfLen = Math.floor(dataLen / 2);
          const dataBytes = sp.slice(2, 2 + halfLen);
          const maskBytes = sp.slice(2 + halfLen, 2 + halfLen * 2);
          fields.push(field('APCF_AD_DATA', fmtHex(dataBytes), dataBytes));
          fields.push(field('APCF_AD_DATA_MASK', fmtHex(maskBytes), maskBytes));
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ServiceData=' + fmtHex(dataBytes);
        } else {
          parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ServiceData';
        }
      }
      break;

    case 0x08: // Transport Discovery Service
      if (sp.length >= 4) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        fields.push(field('APCF Org ID', sp[2], sp.slice(2, 3)));
        fields.push(field('APCF TDS AD Type', sp[3], sp.slice(3, 4)));
        parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] TDS OrgID=' + sp[2] + ' ADType=0x' + sp[3].toString(16).padStart(2, '0');
        if (sp.length > 4) {
          fields.push(field('APCF Data', fmtHex(sp.slice(4)), sp.slice(4)));
        }
      }
      break;

    case 0x09: // AD Type Filter
      if (sp.length >= 3) {
        const action = sp[0];
        fields.push(field('APCF Action', APCF_ACTIONS[action] || 'Unknown (' + action + ')', sp.slice(0, 1)));
        fields.push(field('APCF Filter Index', sp[1], sp.slice(1, 2)));
        fields.push(field('APCF AD Type', '0x' + sp[2].toString(16).padStart(2, '0'), sp.slice(2, 3)));
        parameters._apcfSummary = APCF_ACTIONS[action] + ' Filter[' + sp[1] + '] ADType=0x' + sp[2].toString(16).padStart(2, '0');
        if (sp.length > 3) {
          fields.push(field('APCF Data', fmtHex(sp.slice(3)), sp.slice(3)));
        }
      }
      break;

    default:
      if (sp.length > 0) {
        fields.push(field('APCF Subcommand Data', fmtHex(sp), sp));
      }
      parameters._apcfSummary = subName;
      break;
  }
}

// ── Main decode entry ──
export function decodePacket(packet) {
  let decoded;
  const data = packet.rawData;

  switch (packet.type) {
    case 'Command': decoded = decodeCommand(data); break;
    case 'Event': decoded = decodeEvent(data); break;
    case 'ACL': decoded = decodeACL(data); break;
    case 'SCO': decoded = decodeSCO(data); break;
    default: decoded = { name: 'Unknown (' + packet.type + ')', fields: [], parameters: {} };
  }

  let summary = decoded.name;
  const params = decoded.parameters || {};

  // Command_Complete: show which command and its status
  if (params['_cmdCompleteName']) {
    summary = 'Command_Complete: ' + params['_cmdCompleteName'] + ' → ' + params['_cmdCompleteStatus'];
    delete params['_cmdCompleteName'];
    delete params['_cmdCompleteStatus'];
  }
  // Command_Status: show which command and its status
  if (params['_cmdStatusName']) {
    summary = 'Command_Status: ' + params['_cmdStatusName'] + ' → ' + params['_cmdStatusValue'];
    delete params['_cmdStatusName'];
    delete params['_cmdStatusValue'];
  }

  const addrKeys = ['BD_ADDR', 'Peer Address', 'Address', 'Remote Address'];
  for (const key of addrKeys) {
    if (params[key]) { summary += ' [' + params[key] + ']'; break; }
  }
  if (params['Connection Handle'] && !summary.includes('[')) {
    summary += ' [' + params['Connection Handle'] + ']';
  }

  // Detect SoftBus business type from AD structures
  const adFields = (decoded.fields || []).filter(f => f.name && f.name.includes('AD: 软总线业务'));
  if (adFields.length > 0) {
    // Use the first SoftBus business field value
    const bizVal = String(adFields[0].value);
    const bizName = bizVal.split(' ')[0]; // e.g. "组网心跳"
    summary += ' [' + bizName + ']';
    params['_softbusType'] = bizName;
  }

  packet.summary = summary;
  packet.decoded = {
    ...decoded,
    rawHex: packet.decoded.rawHex
  };
  return packet;
}
