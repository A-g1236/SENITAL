// Sentinel Dashboard - Type Definitions

export interface Device {
  id: string;
  hostname: string;
  platform: 'windows' | 'macos' | 'linux';
  status: 'online' | 'offline' | 'updating' | 'error';
  username: string;
  ipAddress: string;
  lastSeen: string;
  policyId: string;
  osVersion: string;
  clientVersion: string;
  cpuUsage: number;
  memoryUsage: number;
  diskUsage: number;
  threatsDetected: number;
  threatsBlocked: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceFilters {
  status: 'all' | 'online' | 'offline' | 'updating' | 'error';
  platform: 'all' | 'windows' | 'macos' | 'linux';
  search: string;
  policyId?: string;
}

export interface DeviceCommand {
  type: 'scan' | 'quarantine' | 'restart' | 'update' | 'lock' | 'wipe';
  parameters?: Record<string, any>;
}

export interface Incident {
  id: string;
  deviceId: string;
  deviceHostname: string;
  type: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description: string;
  detectedAt: string;
  resolvedAt?: string;
  assignedTo?: string;
  resolution?: string;
  processName?: string;
  filePath?: string;
  networkInfo?: NetworkIncidentInfo;
  threatLevel: ThreatLevel;
}

export type IncidentType = 
  | 'malware_detected'
  | 'policy_violation'
  | 'suspicious_process'
  | 'network_anomaly'
  | 'file_modification'
  | 'usb_device_connected'
  | 'unauthorized_access'
  | 'data_exfiltration_attempt';

export type IncidentSeverity = 'critical' | 'high' | 'medium' | 'low' | 'informational';

export type IncidentStatus = 'new' | 'investigating' | 'contained' | 'resolved' | 'false_positive';

export type ThreatLevel = 'clean' | 'suspicious' | 'malicious';

export interface NetworkIncidentInfo {
  sourceIp: string;
  destinationIp: string;
  port: number;
  protocol: string;
  bytesTransferred: number;
}

export interface SecurityPolicy {
  id: string;
  version: number;
  name: string;
  description: string;
  enabled: boolean;
  priority: number;
  scope: PolicyScope;
  settings: PolicySettings;
  rules: EnforcementRule[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  appliedToDeviceCount: number;
}

export interface PolicyScope {
  appliesToUsers: string[];
  appliesToGroups: string[];
  appliesToLocations: string[];
  timeBased?: TimeBasedScope;
}

export interface TimeBasedScope {
  enabled: boolean;
  startHour: number;
  endHour: number;
  days: string[];
}

export interface PolicySettings {
  dnsFiltering: DnsFilteringPolicy;
  networkControl: NetworkControlPolicy;
  processControl: ProcessControlPolicy;
  fileControl: FileControlPolicy;
  dataProtection: DataProtectionPolicy;
  usbControl: USBControlPolicy;
}

export interface DnsFilteringPolicy {
  enabled: boolean;
  blockCategories: string[];
  allowCategories: string[];
  customBlockList: string[];
  customAllowList: string[];
  safeSearchEnabled: boolean;
}

export interface NetworkControlPolicy {
  enabled: boolean;
  firewallEnabled: boolean;
  blockC2Servers: boolean;
  blockTorTraffic: boolean;
  blockVpn: boolean;
  allowVpnList: string[];
  bandwidthLimits?: BandwidthLimits;
}

export interface BandwidthLimits {
  maxUploadKbps?: number;
  maxDownloadKbps?: number;
}

export interface ProcessControlPolicy {
  enabled: boolean;
  blockProcesses: ProcessBlockRule[];
  allowProcesses: string[];
  restrictVersions: boolean;
  killOnViolation: boolean;
}

export interface ProcessBlockRule {
  name: string;
  reason: string;
  severity: RuleSeverity;
}

export type RuleSeverity = 'block' | 'alert' | 'quarantine_and_block';

export interface FileControlPolicy {
  enabled: boolean;
  monitorSensitiveFiles: boolean;
  blockSuspiciousExtensions: string[];
  monitorDownloads: boolean;
  scanForMalware: boolean;
}

export interface DataProtectionPolicy {
  enabled: boolean;
  clipboardMonitoring: boolean;
  screenCapturePrevention: boolean;
  printRestrictions: PrintRestrictions;
  usbRestrictions: USBRestrictions;
  cloudSyncRestrictions: CloudSyncRestrictions;
}

export interface PrintRestrictions {
  enabled: boolean;
  requireApproval: boolean;
  allowedPrinters: string[];
  watermarkEnabled: boolean;
}

export interface USBRestrictions {
  enabled: boolean;
  blockAll: boolean;
  allowList: string[];
}

export interface CloudSyncRestrictions {
  enabled: boolean;
  blockedServices: string[];
  allowList: string[];
}

export interface USBControlPolicy {
  enabled: boolean;
  mode: USBMode;
  allowedDevices: string[];
  requireEncryption: boolean;
}

export type USBMode = 'allow_all' | 'block_all' | 'block_unknown' | 'require_approval';

export interface EnforcementRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  condition: RuleCondition;
  action: RuleAction;
  severity: RuleSeverity;
}

export type RuleCondition = 
  | { type: 'process_execution'; executable: string }
  | { type: 'file_access'; path: string }
  | { type: 'network_connection'; targetIp: string }
  | { type: 'registry_change'; key: string }
  | { type: 'usb_device_connection'; vendorId: string };

export type RuleAction = 
  | { type: 'block' }
  | { type: 'allow' }
  | { type: 'quarantine' }
  | { type: 'alert' }
  | { type: 'require_approval' };

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  lastLogin?: string;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'admin' | 'analyst' | 'viewer' | 'auditor';

export type UserStatus = 'active' | 'inactive' | 'suspended';

export interface Integration {
  id: string;
  type: IntegrationType;
  name: string;
  enabled: boolean;
  status: IntegrationStatus;
  config: IntegrationConfig;
  healthStatus: IntegrationHealth;
  lastSync?: string;
  syncInterval: number;
  errorRate: number;
  queueDepth: number;
  createdAt: string;
  updatedAt: string;
}

export type IntegrationType = 
  | 'siem_splunk'
  | 'siem_elk'
  | 'siem_datadog'
  | 'siem_qradar'
  | 'idp_azure_ad'
  | 'idp_okta'
  | 'idp_ping'
  | 'cloud_aws'
  | 'cloud_gcp'
  | 'cloud_azure'
  | 'ticketing_jira'
  | 'ticketing_servicenow'
  | 'notification_slack'
  | 'notification_teams'
  | 'notification_email'
  | 'notification_pagerduty';

export type IntegrationStatus = 'connected' | 'disconnected' | 'error' | 'syncing';

export interface IntegrationConfig {
  serverUrl?: string;
  apiKey?: string;
  region?: string;
  bucketName?: string;
  projectId?: string;
  webhookUrl?: string;
  recipients?: string[];
  verifySsl?: boolean;
  indexName?: string;
  batchSize?: number;
  flushIntervalSecs?: number;
}

export interface IntegrationHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  lastCheck: string;
  latency: number;
  successRate: number;
  errorMessage?: string;
}

export interface DashboardStats {
  activeDevices: number;
  onlineDevices: number;
  offlineDevices: number;
  deviceTrend: number;
  onlinePercentage: number;
  incidentsToday: number;
  incidentTrend: number;
  threatsBlocked: number;
  blockedTrend: number;
  policiesActive: number;
  usersManaged: number;
  integrationsHealthy: number;
  complianceScore: number;
}

export interface ComplianceReport {
  framework: 'SOC2' | 'NIST' | 'ISO27001' | 'GDPR' | 'HIPAA';
  score: number;
  totalControls: number;
  compliantControls: number;
  partiallyCompliantControls: number;
  nonCompliantControls: number;
  lastAssessment: string;
  nextAssessment: string;
  findings: ComplianceFinding[];
}

export interface ComplianceFinding {
  id: string;
  controlId: string;
  controlName: string;
  status: 'compliant' | 'partially_compliant' | 'non_compliant';
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  remediation?: string;
  dueDate?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details: Record<string, any>;
  ipAddress: string;
  userAgent: string;
}

export interface SystemHealth {
  apiStatus: ServiceStatus;
  databaseStatus: ServiceStatus;
  elasticsearchStatus: ServiceStatus;
  redisStatus: ServiceStatus;
  websocketStatus: ServiceStatus;
  overallStatus: 'healthy' | 'degraded' | 'critical';
  uptime: number;
  lastCheck: string;
}

export type ServiceStatus = 'operational' | 'degraded' | 'down' | 'unknown';

export interface WebSocketMessage {
  type: 'device_status_update' | 'incident_alert' | 'policy_push' | 'system_notification';
  payload: any;
  timestamp: string;
}
