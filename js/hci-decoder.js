// js/hci-decoder.js

// OGF (Opcode Group Field) → 组名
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

// OGF + OCF → 命令名称 (key = hex of ((ogf << 8) | ocf))
const HCI_COMMANDS = {
  '0401': 'Inquiry',
  '0402': 'Inquiry_Cancel',
  '0408': 'Create_Connection',
  '0409': 'Disconnect',
  '040A': 'Create_Connection_Cancel',
  '040B': 'Accept_Connection_Request',
  '040C': 'Reject_Connection_Request',
  '040D': 'Link_Key_Request_Reply',
  '040E': 'Link_Key_Request_Negative_Reply',
  '0410': 'PIN_Code_Request_Reply',
  '0411': 'PIN_Code_Request_Negative_Reply',
  '0416': 'Authentication_Requested',
  '0417': 'Set_Connection_Encryption',
  '041B': 'Remote_Name_Request',
  '041D': 'Remote_Name_Request_Cancel',
  '041F': 'Read_Remote_Supported_Features',
  '0420': 'Read_Remote_Extended_Features',
  '0423': 'IO_Capability_Request_Reply',
  '0424': 'User_Confirmation_Request_Reply',
  '0425': 'User_Confirmation_Request_Negative_Reply',
  '0426': 'User_Passkey_Request_Reply',
  '0428': 'Remote_OOB_Data_Request_Reply',
  '042C': 'IO_Capability_Request_Negative_Reply',
  '0801': 'Hold_Mode',
  '0803': 'Exit_Park_Mode',
  '0805': 'QoS_Setup',
  '080D': 'Sniff_Subrating',
  '080B': 'Read_Default_Link_Policy',
  '080C': 'Write_Default_Link_Policy',
  '0C01': 'Set_Event_Mask',
  '0C03': 'Reset',
  '0C05': 'Set_Event_Filter',
  '0C08': 'Read_PIN_Type',
  '0C09': 'Write_PIN_Type',
  '0C0A': 'Delete_Stored_Link_Key',
  '0C0D': 'Write_Local_Name',
  '0C0E': 'Read_Local_Name',
  '0C0F': 'Read_Connection_Accept_Timeout',
  '0C10': 'Write_Connection_Accept_Timeout',
  '0C13': 'Read_Page_Timeout',
  '0C14': 'Write_Page_Timeout',
  '0C15': 'Read_Scan_Enable',
  '0C16': 'Write_Scan_Enable',
  '0C17': 'Read_Page_Scan_Activity',
  '0C18': 'Write_Page_Scan_Activity',
  '0C19': 'Read_Inquiry_Scan_Activity',
  '0C1A': 'Write_Inquiry_Scan_Activity',
  '0C1B': 'Read_Authentication_Enable',
  '0C1C': 'Write_Authentication_Enable',
  '0C1F': 'Read_Transmit_Power_Level',
  '0C24': 'Write_Inquiry_Mode',
  '0C25': 'Read_Inquiry_Mode',
  '0C2B': 'Write_Simple_Pairing_Mode',
  '0C2C': 'Read_Simple_Pairing_Mode',
  '0C33': 'Write_Inquiry_Scan_Type',
  '0C34': 'Read_Inquiry_Scan_Type',
  '0C36': 'Write_Page_Scan_Type',
  '0C45': 'Read_LE_Host_Support',
  '0C46': 'Write_LE_Host_Support',
  '0C48': 'Read_Secure_Connections_Host_Support',
  '0C49': 'Write_Secure_Connections_Host_Support',
  '1001': 'Read_Local_Version_Information',
  '1002': 'Read_Local_Supported_Commands',
  '1003': 'Read_Local_Supported_Features',
  '1004': 'Read_Local_Extended_Features',
  '1005': 'Read_Buffer_Size',
  '1009': 'Read_BD_ADDR',
  '1007': 'Read_Local_Supported_Codecs',
  '1401': 'Read_Failed_Contact_Counter',
  '1405': 'Get_Link_Quality',
  '1406': 'Read_RSSI',
  '1407': 'Read_AFH_Channel_Map',
  '1408': 'Read_Clock',
  '2001': 'LE_Set_Event_Mask',
  '2002': 'LE_Read_Buffer_Size',
  '2003': 'LE_Read_Local_Supported_Features',
  '2004': 'LE_Set_Random_Address',
  '2005': 'LE_Set_Advertising_Parameters',
  '2006': 'LE_Read_Advertising_Channel_TX_Power',
  '2007': 'LE_Set_Advertising_Data',
  '2008': 'LE_Set_Scan_Response_Data',
  '2009': 'LE_Set_Advertise_Enable',
  '200A': 'LE_Set_Scan_Parameters',
  '200B': 'LE_Set_Scan_Enable',
  '200C': 'LE_Create_Connection',
  '200D': 'LE_Create_Connection_Cancel',
  '200E': 'LE_Read_White_List_Size',
  '200F': 'LE_Clear_White_List',
  '2010': 'LE_Add_Device_To_White_List',
  '2011': 'LE_Remove_Device_From_White_List',
  '2012': 'LE_Connection_Update',
  '2013': 'LE_Set_Host_Channel_Classification',
  '2014': 'LE_Read_Channel_Map',
  '2015': 'LE_Read_Remote_Used_Features',
  '2016': 'LE_Encrypt',
  '2017': 'LE_Rand',
  '2018': 'LE_Start_Encryption',
  '2019': 'LE_Long_Term_Key_Request_Reply',
  '201A': 'LE_Long_Term_Key_Request_Negative_Reply',
  '201B': 'LE_Read_Supported_States',
  '201C': 'LE_Receiver_Test',
  '201D': 'LE_Transmitter_Test',
  '201E': 'LE_Test_End',
  '2020': 'LE_Set_Advertising_Set_Random_Address',
  '2021': 'LE_Set_Extended_Advertising_Parameters',
  '2022': 'LE_Set_Extended_Advertising_Data',
  '2023': 'LE_Set_Extended_Scan_Response_Data',
  '2025': 'LE_Set_Extended_Advertising_Enable',
  '2026': 'LE_Read_Maximum_Advertising_Data_Length',
  '2028': 'LE_Read_Number_of_Supported_Advertising_Sets',
  '2029': 'LE_Remove_Advertising_Set',
  '202A': 'LE_Clear_Advertising_Sets',
  '202B': 'LE_Set_Periodic_Advertising_Parameters',
  '202C': 'LE_Set_Periodic_Advertising_Data',
  '202D': 'LE_Set_Periodic_Advertising_Enable',
  '2030': 'LE_Set_Extended_Scan_Parameters',
  '2031': 'LE_Set_Extended_Scan_Enable',
  '2032': 'LE_Extended_Create_Connection',
  '2037': 'LE_Read_PHY',
  '2038': 'LE_Set_Default_PHY',
  '2039': 'LE_Set_PHY',
  '203A': 'LE_Read_Transmit_Power',
  '2042': 'LE_Set_Privacy_Mode',
  '204D': 'LE_Add_Device_To_Resolving_List',
  '204E': 'LE_Remove_Device_From_Resolving_List',
  '204F': 'LE_Clear_Resolving_List',
  '2050': 'LE_Read_Resolving_List_Size',
  '2051': 'LE_Read_Peer_Resolvable_Address',
  '2052': 'LE_Read_Local_Resolvable_Address',
  '2053': 'LE_Set_Address_Resolution_Enable',
  '2054': 'LE_Set_Resolvable_Private_Address_Timeout',
  '2056': 'LE_Read_Suggested_Default_Data_Length',
  '2057': 'LE_Write_Suggested_Default_Data_Length',
  '2058': 'LE_Read_Local_P-256_Public_Key',
  '2059': 'LE_Generate_DHKey',
  '206A': 'LE_Set_Data_Length',
  '206B': 'LE_Read_Suggested_Default_Data_Length',
  '206C': 'LE_Write_Suggested_Default_Data_Length',
};

const HCI_EVENTS = {
  0x01: 'Inquiry_Complete',
  0x02: 'Inquiry_Result',
  0x03: 'Connection_Complete',
  0x04: 'Connection_Request',
  0x05: 'Disconnection_Complete',
  0x06: 'Authentication_Complete',
  0x07: 'Remote_Name_Request_Complete',
  0x08: 'Encryption_Change',
  0x0B: 'Read_Remote_Supported_Features_Complete',
  0x0C: 'Read_Remote_Version_Information_Complete',
  0x0D: 'QoS_Setup_Complete',
  0x0E: 'Command_Complete',
  0x0F: 'Command_Status',
  0x10: 'Hardware_Error',
  0x11: 'Flush_Occurred',
  0x12: 'Role_Change',
  0x13: 'Number_Of_Completed_Packets',
  0x14: 'Mode_Change',
  0x16: 'PIN_Code_Request',
  0x17: 'Link_Key_Request',
  0x18: 'Link_Key_Notification',
  0x19: 'Loopback_Command',
  0x1A: 'Data_Buffer_Overflow',
  0x1B: 'Max_Slots_Change',
  0x1C: 'Read_Clock_Offset_Complete',
  0x1E: 'QoS_Violation',
  0x22: 'Inquiry_Result_With_RSSI',
  0x23: 'Read_Remote_Extended_Features_Complete',
  0x2C: 'IO_Capability_Request',
  0x2D: 'IO_Capability_Response',
  0x2E: 'User_Confirmation_Request',
  0x2F: 'User_Passkey_Request',
  0x30: 'Remote_OOB_Data_Request',
  0x31: 'Simple_Pairing_Complete',
  0x33: 'Link_Supervision_Timeout_Changed',
  0x34: 'Enhanced_Flush_Complete',
  0x38: 'User_Passkey_Notification',
  0x39: 'Keypress_Notification',
  0x3B: 'Remote_Host_Supported_Features_Notification',
  0x3C: 'LE_Meta',
};

const LE_META_SUBEVENTS = {
  0x01: 'LE_Connection_Complete',
  0x02: 'LE_ADVERTISING_Report',
  0x03: 'LE_Connection_Update_Complete',
  0x04: 'LE_Read_Remote_Features_Complete',
  0x05: 'LE_Long_Term_Key_Request',
  0x06: 'LE_Remote_Connection_Parameter_Request',
  0x07: 'LE_Data_Length_Change',
  0x08: 'LE_Read_Local_P-256_Public_Key_Complete',
  0x09: 'LE_Generate_DHKey_Complete',
  0x0A: 'LE_Enhanced_Connection_Complete',
  0x0B: 'LE_Direct_Advertising_Report',
  0x0C: 'LE_PHY_Update_Complete',
  0x0D: 'LE_Extended_Advertising_Report',
  0x12: 'LE_Periodic_Advertising_Report',
  0x13: 'LE_Periodic_Advertising_Sync_Established',
  0x14: 'LE_Periodic_Advertising_Sync_Lost',
  0x15: 'LE_Scan_Timeout',
  0x16: 'LE_Advertising_Set_Terminated',
  0x17: 'LE_Scan_Request_Received',
  0x18: 'LE_Channel_Selection_Algorithm',
  0x1A: 'LE_Connection_IQ_Report',
  0x1E: 'LE_BIG_Info_Advertising_Report',
};

const HCI_ERROR_CODES = {
  0x00: 'Success',
  0x01: 'Unknown HCI Command',
  0x02: 'Unknown Connection Identifier',
  0x03: 'Hardware Failure',
  0x04: 'Page Timeout',
  0x05: 'Authentication Failure',
  0x06: 'PIN or Key Missing',
  0x07: 'Memory Capacity Exceeded',
  0x08: 'Connection Timeout',
  0x09: 'Connection Limit Exceeded',
  0x0A: 'Synchronous Connection Limit Exceeded',
  0x0C: 'Command Disallowed',
  0x0D: 'Connection Rejected Limited Resources',
  0x0E: 'Connection Rejected Security Reasons',
  0x0F: 'Connection Rejected Unacceptable BD_ADDR',
  0x10: 'Connection Accept Timeout Exceeded',
  0x11: 'Unsupported Feature or Parameter',
  0x12: 'Invalid HCI Command Parameters',
  0x13: 'Remote User Terminated Connection',
  0x14: 'Remote Device Terminated due to Low Resources',
  0x15: 'Remote Device Terminated due to Power Off',
  0x16: 'Connection Terminated by Local Host',
  0x1A: 'Unsupported Remote Feature',
  0x1B: 'SCO Offset Rejected',
  0x1C: 'SCO Interval Rejected',
  0x1D: 'SCO Air Mode Rejected',
  0x1E: 'Invalid LMP Parameters',
  0x1F: 'Unspecified Error',
  0x20: 'Unsupported LMP Parameter Value',
  0x21: 'Role Change Not Allowed',
  0x22: 'LMP Response Timeout',
  0x23: 'LMP Error Transaction Collision',
  0x24: 'LMP PDU Not Allowed',
  0x25: 'Encryption Mode Not Acceptable',
  0x26: 'Link Key Cannot be Changed',
  0x27: 'Requested QoS Not Supported',
  0x28: 'Instant Passed',
  0x29: 'Pairing with Unit Key Not Supported',
  0x2A: 'Different Transaction Collision',
  0x2C: 'QoS Unacceptable Parameter',
  0x2D: 'QoS Rejected',
  0x2E: 'Channel Classification Not Supported',
  0x2F: 'Insufficient Security',
  0x30: 'Parameter out of Mandatory Range',
  0x31: 'Role Switch Pending',
  0x34: 'Reserved Slot Violation',
  0x35: 'Role Switch Failed',
  0x36: 'Extended Inquiry Response Too Large',
  0x37: 'Secure Simple Pairing Not Supported by Host',
  0x38: 'Host Busy Pairing',
  0x39: 'Connection Rejected No Suitable Channel',
  0x3A: 'Controller Busy',
  0x3B: 'Unacceptable Connection Parameters',
  0x3C: 'Advertising Timeout',
  0x3D: 'Connection Failed to be Established',
  0x3E: 'MAC Connection Failed',
  0x3F: 'Coarse Clock Adjustment Rejected',
};

function decodeCommand(data) {
  if (data.length < 3) return { name: 'Command (truncated)', parameters: {} };

  const opcode = data[0] | (data[1] << 8);
  const paramLen = data[2];
  const ogf = (opcode >> 10) & 0x3f;
  const ocf = opcode & 0x3ff;
  const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
  const name = HCI_COMMANDS[key] || 'Unknown_Command (OGF=' + ogf + ', OCF=0x' + ocf.toString(16).padStart(4, '0') + ')';
  const ogfName = OGF_NAMES[ogf] || 'OGF ' + ogf;

  const parameters = {
    'Opcode': '0x' + opcode.toString(16).padStart(4, '0'),
    'OGF': ogf + ' (' + ogfName + ')',
    'OCF': '0x' + ocf.toString(16).padStart(4, '0'),
    'Param Length': paramLen
  };

  const params = data.slice(3);
  if (params.length > 0) {
    parameters['Raw Params'] = Array.from(params).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name, opcode, ogf, ocf, parameters };
}

function decodeEvent(data) {
  if (data.length < 2) return { name: 'Event (truncated)', parameters: {} };

  const eventCode = data[0];
  const paramLen = data[1];
  const name = HCI_EVENTS[eventCode] || 'Unknown_Event (0x' + eventCode.toString(16).padStart(2, '0') + ')';
  const params = data.slice(2);

  const parameters = {
    'Event Code': '0x' + eventCode.toString(16).padStart(2, '0'),
    'Param Length': paramLen
  };

  if (eventCode === 0x0E && params.length >= 4) { // Command Complete
    const numCmdPkts = params[0];
    const opcode = params[1] | (params[2] << 8);
    const status = params[3];
    const ogf = (opcode >> 10) & 0x3f;
    const ocf = opcode & 0x3ff;
    const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
    const cmdName = HCI_COMMANDS[key] || 'Unknown (0x' + opcode.toString(16).padStart(4, '0') + ')';

    parameters['Num Commands'] = numCmdPkts;
    parameters['Command'] = cmdName + ' (0x' + opcode.toString(16).padStart(4, '0') + ')';
    parameters['Status'] = status + ' (' + (HCI_ERROR_CODES[status] || 'Unknown') + ')';

    if (params.length > 4) {
      parameters['Return Params'] = Array.from(params.slice(4)).map(b => b.toString(16).padStart(2, '0')).join(' ');
    }
  } else if (eventCode === 0x0F && params.length >= 4) { // Command Status
    const status = params[0];
    const numCmdPkts = params[1];
    const opcode = params[2] | (params[3] << 8);
    const ogf = (opcode >> 10) & 0x3f;
    const ocf = opcode & 0x3ff;
    const key = ((ogf << 8) | ocf).toString(16).padStart(4, '0');
    const cmdName = HCI_COMMANDS[key] || 'Unknown (0x' + opcode.toString(16).padStart(4, '0') + ')';

    parameters['Status'] = status + ' (' + (HCI_ERROR_CODES[status] || 'Unknown') + ')';
    parameters['Num Commands'] = numCmdPkts;
    parameters['Command'] = cmdName + ' (0x' + opcode.toString(16).padStart(4, '0') + ')';
  } else if (eventCode === 0x03 && params.length >= 11) { // Connection Complete
    parameters['Status'] = params[0] + ' (' + (HCI_ERROR_CODES[params[0]] || 'Unknown') + ')';
    const handle = params[1] | ((params[2] & 0x0F) << 8);
    parameters['Connection Handle'] = '0x' + handle.toString(16).padStart(4, '0');
    const addr = Array.from(params.slice(3, 9)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
    parameters['BD_ADDR'] = addr;
    parameters['Link Type'] = params[9];
    parameters['Encryption'] = params[10] ? 'Enabled' : 'Disabled';
  } else if (eventCode === 0x05 && params.length >= 4) { // Disconnection Complete
    parameters['Status'] = params[0] + ' (' + (HCI_ERROR_CODES[params[0]] || 'Unknown') + ')';
    const handle = params[1] | ((params[2] & 0x0F) << 8);
    parameters['Connection Handle'] = '0x' + handle.toString(16).padStart(4, '0');
    parameters['Reason'] = params[3] + ' (' + (HCI_ERROR_CODES[params[3]] || 'Unknown') + ')';
  } else if (eventCode === 0x3C && params.length >= 1) { // LE Meta
    const subEvent = params[0];
    const subName = LE_META_SUBEVENTS[subEvent] || 'Unknown LE Sub-Event (0x' + subEvent.toString(16).padStart(2, '0') + ')';
    parameters['Sub-Event'] = subName;

    const subParams = params.slice(1);
    if (subEvent === 0x01 && subParams.length >= 18) { // LE Connection Complete
      parameters['Status'] = subParams[0] + ' (' + (HCI_ERROR_CODES[subParams[0]] || 'Unknown') + ')';
      const handle = subParams[1] | (subParams[2] << 8);
      parameters['Connection Handle'] = '0x' + handle.toString(16).padStart(4, '0');
      parameters['Role'] = subParams[3] ? 'Slave' : 'Master';
      const addr = Array.from(subParams.slice(4, 10)).reverse().map(b => b.toString(16).padStart(2, '0')).join(':');
      parameters['Peer Address'] = addr;
      parameters['Conn Interval'] = subParams[10] | (subParams[11] << 8);
      parameters['Conn Latency'] = subParams[12] | (subParams[13] << 8);
      parameters['Supervision Timeout'] = subParams[14] | (subParams[15] << 8);
    } else if (subEvent === 0x02 && subParams.length >= 2) { // LE Advertising Report
      parameters['Num Reports'] = subParams[0];
      const advTypes = ['ADV_IND', 'ADV_DIRECT_IND', 'ADV_SCAN_IND', 'ADV_NONCONN_IND', 'SCAN_RSP'];
      parameters['Event Type'] = advTypes[subParams[1]] || 'Unknown (' + subParams[1] + ')';
    } else if (subParams.length > 0) {
      parameters['Raw Params'] = Array.from(subParams).map(b => b.toString(16).padStart(2, '0')).join(' ');
    }
  } else if (eventCode === 0x13 && params.length >= 1) { // Number Of Completed Packets
    const numHandles = params[0];
    parameters['Num Handles'] = numHandles;
    let off = 1;
    for (let i = 0; i < numHandles && off + 3 < params.length; i++) {
      const handle = params[off] | ((params[off + 1] & 0x0F) << 8);
      const completed = params[off + 2] | (params[off + 3] << 8);
      parameters['Handle 0x' + handle.toString(16).padStart(4, '0')] = completed + ' completed';
      off += 4;
    }
  } else if (params.length > 0) {
    parameters['Raw Params'] = Array.from(params).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name, eventCode, parameters };
}

function decodeACL(data) {
  if (data.length < 4) return { name: 'ACL (truncated)', parameters: {} };

  const handle = data[0] | ((data[1] & 0x0F) << 8);
  const pbFlag = (data[1] >> 4) & 0x03;
  const length = data[2] | (data[3] << 8);
  const pbNames = ['First Non-flushable', 'Continuing', 'First Flushable', 'Complete'];

  const parameters = {
    'Connection Handle': '0x' + handle.toString(16).padStart(4, '0'),
    'PB Flag': pbFlag + ' (' + (pbNames[pbFlag] || 'Unknown') + ')',
    'Data Length': length
  };

  const payload = data.slice(4);
  if (payload.length >= 4) {
    const l2capLen = payload[0] | (payload[1] << 8);
    const l2capCid = payload[2] | (payload[3] << 8);
    const cidNames = { 0x0001: 'Signaling', 0x0004: 'Attribute', 0x0005: 'Signaling (LE)', 0x0006: 'SMP', 0x0007: 'SMP (BR/EDR)' };
    parameters['L2CAP CID'] = l2capCid + ' (' + (cidNames[l2capCid] || 'Data') + ')';
    parameters['L2CAP Length'] = l2capLen;
  }

  if (payload.length > 0) {
    parameters['Payload'] = Array.from(payload).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name: 'ACL Data', parameters };
}

function decodeSCO(data) {
  if (data.length < 3) return { name: 'SCO (truncated)', parameters: {} };

  const handle = data[0] | ((data[1] & 0x0F) << 8);
  const length = data[2];

  const parameters = {
    'Connection Handle': '0x' + handle.toString(16).padStart(4, '0'),
    'Data Length': length
  };

  if (data.length > 3) {
    parameters['Data'] = Array.from(data.slice(3)).map(b => b.toString(16).padStart(2, '0')).join(' ');
  }

  return { name: 'SCO Data', parameters };
}

export function decodePacket(packet) {
  let decoded;
  const data = packet.rawData;

  switch (packet.type) {
    case 'Command':
      decoded = decodeCommand(data);
      break;
    case 'Event':
      decoded = decodeEvent(data);
      break;
    case 'ACL':
      decoded = decodeACL(data);
      break;
    case 'SCO':
      decoded = decodeSCO(data);
      break;
    default:
      decoded = { name: 'Unknown (' + packet.type + ')', parameters: {} };
  }

  packet.summary = decoded.name;
  packet.decoded = {
    ...decoded,
    rawHex: packet.decoded.rawHex
  };

  return packet;
}
