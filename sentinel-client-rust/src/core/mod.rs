use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

// Mock dependencies to allow the core module to compile for now
use crate::communication::{CommunicationManager, HeartbeatMessage, IncidentReport};
use crate::logger::ClientLogger;
use crate::monitors::MonitoringSubsystems;
use crate::policies::PolicyEngine;
use crate::security::SecurityOperations;
use crate::storage::LocalStorage;
use crate::system_integration::SystemIntegration;

/// Main Sentinel client struct coordinating all subsystems
pub struct SentinelClient {
    pub device_id: String,
    pub config: Arc<RwLock<ClientConfig>>,
    pub status: Arc<RwLock<ConnectionStatus>>,
    pub policy_engine: Arc<PolicyEngine>,
    pub monitors: Arc<MonitoringSubsystems>,
    pub communication: Arc<CommunicationManager>,
    pub storage: Arc<LocalStorage>,
    pub security: Arc<SecurityOperations>,
    pub system_integration: Arc<SystemIntegration>,
    pub logger: Arc<ClientLogger>,
    pub metrics: Arc<RwLock<ClientMetrics>>,
    pub health: Arc<RwLock<HealthStatus>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientConfig {
    pub server_url: String,
    pub organization_id: String,
    pub api_key: String,
    pub policy_version: String,
    pub heartbeat_interval: u64,
}

impl ClientConfig {
    pub async fn load_from_file(_path: &str) -> Result<Self, std::io::Error> {
        // Use local backend by default
        Ok(ClientConfig {
            server_url: "http://127.0.0.1:8001".to_string(),
            organization_id: "org-1".to_string(),
            api_key: "dev-agent-key-12345".to_string(),
            policy_version: "v1".to_string(),
            heartbeat_interval: 5,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ConnectionStatus {
    Connected,
    Connecting,
    Disconnected,
    ReconnectingWithBackoff {
        retry_count: u32,
        next_retry: DateTime<Utc>,
    },
    Error {
        message: String,
        recovery_time: Option<DateTime<Utc>>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ClientMetrics {
    pub incidents_detected: u64,
    pub incidents_blocked: u64,
    pub policy_violations: u64,
    pub network_blocks: u64,
    pub cpu_usage: f32,
    pub memory_usage: f32,
    pub disk_usage: f32,
    pub network_bytes_sent: u64,
    pub network_bytes_received: u64,
    pub client_uptime_seconds: u64,
    pub last_restart: Option<DateTime<Utc>>,
    pub successful_heartbeats: u64,
    pub failed_heartbeats: u64,
    pub last_heartbeat: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthStatus {
    pub overall: HealthLevel,
    pub components: HashMap<String, ComponentHealth>,
    pub last_check: DateTime<Utc>,
    pub warnings: Vec<HealthWarning>,
}

impl Default for HealthStatus {
    fn default() -> Self {
        HealthStatus {
            overall: HealthLevel::Healthy,
            components: HashMap::new(),
            last_check: Utc::now(),
            warnings: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum HealthLevel {
    Healthy,
    Degraded,
    Critical,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ComponentHealth {
    pub name: String,
    pub status: HealthLevel,
    pub last_check: DateTime<Utc>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthWarning {
    pub level: HealthLevel,
    pub message: String,
}

// Error types for client operations
#[derive(Debug)]
pub enum ClientError {
    ConfigurationError(String),
    CommunicationError(String),
    SecurityError(String),
    StorageError(String),
    SystemIntegrationError(String),
    PolicyError(String),
    MonitoringError(String),
}

impl std::fmt::Display for ClientError {
    fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            ClientError::ConfigurationError(msg) => write!(f, "Config Error: {}", msg),
            ClientError::CommunicationError(msg) => write!(f, "Communication Error: {}", msg),
            ClientError::SecurityError(msg) => write!(f, "Security Error: {}", msg),
            ClientError::StorageError(msg) => write!(f, "Storage Error: {}", msg),
            ClientError::SystemIntegrationError(msg) => {
                write!(f, "System Integration Error: {}", msg)
            }
            ClientError::PolicyError(msg) => write!(f, "Policy Error: {}", msg),
            ClientError::MonitoringError(msg) => write!(f, "Monitoring Error: {}", msg),
        }
    }
}

impl std::error::Error for ClientError {}

impl SentinelClient {
    pub async fn new(config_path: &str) -> Result<Arc<Self>, ClientError> {
        let config = ClientConfig::load_from_file(config_path)
            .await
            .map_err(|e| ClientError::ConfigurationError(e.to_string()))?;

        let device_id = Self::get_or_create_device_id().await?;
        let logger = Arc::new(ClientLogger::new(&config)?);

        let storage = Arc::new(LocalStorage::new(&config).await?);
        let communication = Arc::new(CommunicationManager::new(&config, logger.clone()).await?);
        let security = Arc::new(SecurityOperations::new()?);
        let policy_engine = Arc::new(PolicyEngine::new(logger.clone())?);
        let monitors = Arc::new(MonitoringSubsystems::new(logger.clone()).await?);
        let system_integration = Arc::new(SystemIntegration::new()?);

        let client = Arc::new(SentinelClient {
            device_id,
            config: Arc::new(RwLock::new(config)),
            status: Arc::new(RwLock::new(ConnectionStatus::Connecting)),
            policy_engine,
            monitors,
            communication,
            storage,
            security,
            system_integration,
            logger,
            metrics: Arc::new(RwLock::new(ClientMetrics::default())),
            health: Arc::new(RwLock::new(HealthStatus::default())),
        });

        Ok(client)
    }

    async fn get_or_create_device_id() -> Result<String, ClientError> {
        Ok(uuid::Uuid::new_v4().to_string())
    }

    pub async fn start(self: Arc<Self>) -> Result<(), ClientError> {
        self.monitors.start().await?;
        self.communication.start().await?;

        let client = self.clone();

        // Report an initial incident for testing
        let hostname = sysinfo::System::host_name().unwrap_or_else(|| "unknown".to_string());
        let platform_name = sysinfo::System::name().unwrap_or_else(|| "unknown".to_string());
        let username = std::env::var("USER").unwrap_or_else(|_| "unknown".to_string());

        let initial_incident = IncidentReport {
            hostname: hostname.clone(),
            username: username.clone(),
            timestamp: Utc::now().to_rfc3339(),
            category: "agent_startup".to_string(),
            title: "Agent started".to_string(),
            description: "Sentinel Agent initialized and started monitoring".to_string(),
            riskScore: 0,
            severity: "low".to_string(),
            blocked: false,
            details: serde_json::json!({"event": "startup"}),
            os: platform_name.clone(),
            osVersion: "unknown".to_string(),
            agentVersion: "1.0.0".to_string(),
        };

        if let Err(e) = client.communication.send_incident(initial_incident).await {
            client.logger.error(&format!("Initial incident report failed: {}", e), &[]);
        }

        tokio::spawn(async move {
            loop {
                let metrics = client.metrics.read().await.clone();
                let health = client.health.read().await.clone();
                let status = client.status.read().await.clone();
                let config = client.config.read().await.clone();

                let hostname = sysinfo::System::host_name().unwrap_or_else(|| "unknown".to_string());
                let platform_name = sysinfo::System::name().unwrap_or_else(|| "unknown".to_string());
                let username = std::env::var("USER").unwrap_or_else(|_| "unknown".to_string());

                let heartbeat = HeartbeatMessage {
                    device_id: client.device_id.clone(),
                    timestamp: Utc::now(),
                    status,
                    metrics,
                    health,
                    policy_version: config.policy_version.clone(),
                    hostname,
                    username,
                    platform_name,
                };

                match client.communication.send_heartbeat(heartbeat).await {
                    Ok(_) => {
                        let mut m = client.metrics.write().await;
                        m.successful_heartbeats += 1;
                        m.last_heartbeat = Some(Utc::now());
                    }
                    Err(e) => {
                        let mut m = client.metrics.write().await;
                        m.failed_heartbeats += 1;
                        client.logger.error(&format!("Heartbeat failed: {}", e), &[]);
                    }
                }

                tokio::time::sleep(tokio::time::Duration::from_secs(config.heartbeat_interval)).await;
            }
        });

        Ok(())
    }
}
