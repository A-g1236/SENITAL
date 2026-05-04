//! `SentinelClient` — the top-level coordinator that wires together every
//! subsystem (config, logger, monitors, communication, storage, policies) and
//! drives the heartbeat / health / metrics / policy-sync background loops.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use parking_lot::RwLock as PRwLock;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sysinfo::System;
use tokio::sync::RwLock;

use super::config::ClientConfig;
use super::error::{ClientError, Result};
use super::health::{ComponentHealth, HealthLevel, HealthStatus, HealthWarning};
use crate::communication::{CommunicationManager, HeartbeatPayload, HeartbeatResponse, IncidentReport};
use crate::integrations::IntegrationFramework;
use crate::logger::ClientLogger;
use crate::monitors::MonitoringSubsystems;
use crate::policies::PolicyEngine;
use crate::storage::LocalStorage;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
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
    pub uptime_seconds: u64,
    pub successful_heartbeats: u64,
    pub failed_heartbeats: u64,
    pub last_heartbeat: Option<DateTime<Utc>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ConnectionStatus {
    Connecting,
    Connected,
    Disconnected,
    Backoff { retry_count: u32 },
}

pub struct SentinelClient {
    pub device_id: String,
    pub config: Arc<ClientConfig>,
    pub status: Arc<RwLock<ConnectionStatus>>,
    pub policy_engine: Arc<PolicyEngine>,
    pub monitors: Arc<MonitoringSubsystems>,
    pub communication: Arc<CommunicationManager>,
    pub storage: Arc<LocalStorage>,
    pub integration: Arc<IntegrationFramework>,
    pub logger: Arc<ClientLogger>,
    pub metrics: Arc<RwLock<ClientMetrics>>,
    pub health: Arc<RwLock<HealthStatus>>,
    started_at: Arc<PRwLock<DateTime<Utc>>>,
}

impl SentinelClient {
    pub async fn new(config: ClientConfig) -> Result<Arc<Self>> {
        let logger = Arc::new(
            ClientLogger::from_config(&config)
                .map_err(|e| ClientError::Config(format!("logger init: {}", e)))?,
        );
        logger.info("initializing sentinel client", &[
            ("server", &config.server_url),
            ("org", &config.organization_id),
        ]);

        let device_id = Self::derive_device_id();
        let config = Arc::new(config);

        let storage = Arc::new(
            LocalStorage::new(&config.storage_config)
                .map_err(|e| ClientError::Storage(e.to_string()))?,
        );

        let communication = Arc::new(
            CommunicationManager::new(config.clone(), logger.clone())
                .map_err(|e| ClientError::Communication(e.to_string()))?,
        );

        let policy_engine = Arc::new(PolicyEngine::new(logger.clone()));

        let monitors = Arc::new(
            MonitoringSubsystems::new(logger.clone(), config.clone())
                .await
                .map_err(|e| ClientError::Monitoring(e.to_string()))?,
        );

        let integration = Arc::new(
            IntegrationFramework::new(logger.clone())
                .await
                .map_err(|e| ClientError::Other(format!("integration init: {}", e)))?,
        );

        let client = Arc::new(SentinelClient {
            device_id,
            config,
            status: Arc::new(RwLock::new(ConnectionStatus::Connecting)),
            policy_engine,
            monitors,
            communication,
            storage,
            integration,
            logger,
            metrics: Arc::new(RwLock::new(ClientMetrics::default())),
            health: Arc::new(RwLock::new(HealthStatus::default())),
            started_at: Arc::new(PRwLock::new(Utc::now())),
        });

        Ok(client)
    }

    pub async fn start(self: &Arc<Self>) -> Result<()> {
        self.logger.info("starting sentinel client", &[]);

        self.monitors
            .start()
            .await
            .map_err(|e| ClientError::Monitoring(e.to_string()))?;

        self.integration
            .start()
            .await
            .map_err(|e| ClientError::Other(format!("integration start: {}", e)))?;

        // Initial policy sync — best-effort. If the server is unreachable on
        // boot we still want to start so cached policies (or defaults) apply.
        if let Err(e) = self.sync_policies_once().await {
            self.logger
                .warn(&format!("initial policy sync failed: {}", e), &[]);
        }

        self.spawn_heartbeat_loop();
        self.spawn_health_check_loop();
        self.spawn_metrics_loop();
        self.spawn_policy_sync_loop();

        self.logger.info("sentinel client started", &[]);
        Ok(())
    }

    pub async fn shutdown(self: &Arc<Self>) -> Result<()> {
        self.logger.info("shutting down sentinel client", &[]);
        self.monitors
            .stop()
            .await
            .map_err(|e| ClientError::Monitoring(e.to_string()))?;
        let _ = self.logger.flush().await;
        Ok(())
    }

    fn derive_device_id() -> String {
        // Stable per-host id: prefer hostname; fall back to a random uuid if
        // hostname isn't available.
        match hostname::get() {
            Ok(h) => h.to_string_lossy().into_owned(),
            Err(_) => uuid::Uuid::new_v4().to_string(),
        }
    }

    fn spawn_heartbeat_loop(self: &Arc<Self>) {
        let me = self.clone();
        tokio::spawn(async move {
            let interval = me.config.heartbeat_interval_secs.max(5);
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(interval));
            loop {
                ticker.tick().await;
                match me.send_heartbeat().await {
                    Ok(()) => {
                        let mut m = me.metrics.write().await;
                        m.successful_heartbeats += 1;
                        m.last_heartbeat = Some(Utc::now());
                        *me.status.write().await = ConnectionStatus::Connected;
                    }
                    Err(e) => {
                        let mut m = me.metrics.write().await;
                        m.failed_heartbeats += 1;
                        me.logger
                            .warn(&format!("heartbeat failed: {}", e), &[]);
                        *me.status.write().await = ConnectionStatus::Backoff {
                            retry_count: m.failed_heartbeats as u32,
                        };
                    }
                }
            }
        });
    }

    pub async fn send_heartbeat(&self) -> Result<()> {
        let metrics = self.metrics.read().await.clone();
        let health = self.health.read().await.clone();

        let components = json!({
            "process_monitor": {
                "status": if self.config.monitor_config.enable_process_monitoring {
                    "running"
                } else {
                    "disabled"
                }
            },
            "network_monitor": {
                "status": if self.config.monitor_config.enable_network_monitoring {
                    "running"
                } else {
                    "disabled"
                }
            },
            "file_monitor": {
                "status": if self.config.monitor_config.enable_file_monitoring {
                    "running"
                } else {
                    "disabled"
                }
            },
            "clipboard_monitor": {
                "status": if self.config.monitor_config.enable_clipboard_monitoring {
                    "running"
                } else {
                    "disabled"
                }
            },
            "usb_monitor": {
                "status": if self.config.monitor_config.enable_usb_monitoring {
                    "running"
                } else {
                    "disabled"
                }
            }
        });

        let payload = HeartbeatPayload {
            device_id: self.device_id.clone(),
            hostname: self.device_id.clone(),
            organization_id: self.config.organization_id.clone(),
            agent_version: env!("CARGO_PKG_VERSION").to_string(),
            platform_name: std::env::consts::OS.to_string(),
            os_version: System::os_version().unwrap_or_default(),
            architecture: std::env::consts::ARCH.to_string(),
            ip_address: String::new(),
            mac_address: String::new(),
            username: whoami_username(),
            cpu_usage: metrics.cpu_usage,
            memory_usage: metrics.memory_usage,
            disk_usage: metrics.disk_usage,
            network_bytes_sent: metrics.network_bytes_sent,
            network_bytes_received: metrics.network_bytes_received,
            uptime_seconds: metrics.uptime_seconds,
            policy_version: self.policy_engine.current_version().await,
            health: format!("{:?}", health.overall),
            components,
            timestamp: Utc::now(),
        };

        let resp = self.communication.send_heartbeat(&payload).await?;
        if let Some(update) = resp.policy_update {
            let policies = if update.is_array() {
                update.as_array().cloned().unwrap_or_default()
            } else {
                vec![update]
            };
            if !policies.is_empty() {
                self.logger.info("received policy update from server", &[("policy_count", &policies.len().to_string())]);
                self.policy_engine.apply(policies).await.map_err(|e| ClientError::Policy(e.to_string()))?;
            }
        }

        self.process_heartbeat_commands(&resp.commands).await?;
        Ok(())
    }

    fn spawn_health_check_loop(self: &Arc<Self>) {
        let me = self.clone();
        tokio::spawn(async move {
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(60));
            loop {
                ticker.tick().await;
                if let Ok(status) = me.perform_health_check().await {
                    *me.health.write().await = status;
                }
            }
        });
    }

    pub async fn perform_health_check(&self) -> Result<HealthStatus> {
        let mut overall = HealthLevel::Healthy;
        let mut components = std::collections::HashMap::new();
        let mut warnings = Vec::new();

        let monitor_health = self.monitors.health_check().await?;
        overall = worse(overall, monitor_health);
        components.insert(
            "monitoring".to_string(),
            ComponentHealth {
                name: "Monitoring Subsystems".to_string(),
                status: monitor_health,
                last_check: Utc::now(),
                message: Some("Monitoring subsystems evaluated".to_string()),
            },
        );

        let disk_usage_mb = self.storage.check_disk_usage().unwrap_or_default();
        if disk_usage_mb > 5120.0 {
            overall = worse(overall, HealthLevel::Degraded);
            warnings.push(HealthWarning {
                level: HealthLevel::Degraded,
                message: format!("storage directory exceeds 5GB: {:.1} MB", disk_usage_mb),
            });
        }
        components.insert(
            "storage".to_string(),
            ComponentHealth {
                name: "Local Storage".to_string(),
                status: if disk_usage_mb > 5120.0 {
                    HealthLevel::Degraded
                } else {
                    HealthLevel::Healthy
                },
                last_check: Utc::now(),
                message: Some(format!("{} MB used", disk_usage_mb)),
            },
        );

        Ok(HealthStatus {
            overall,
            components,
            last_check: Utc::now(),
            warnings,
        })
    }

    fn spawn_metrics_loop(self: &Arc<Self>) {
        let me = self.clone();
        tokio::spawn(async move {
            let mut sys = System::new();
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(30));
            loop {
                ticker.tick().await;
                sys.refresh_cpu_usage();
                sys.refresh_memory();
                let cpu = sys.global_cpu_info().cpu_usage();
                let mem_total = sys.total_memory().max(1) as f64;
                let mem_used = sys.used_memory() as f64;
                let mut m = me.metrics.write().await;
                m.cpu_usage = cpu;
                m.memory_usage = ((mem_used / mem_total) * 100.0) as f32;
                m.uptime_seconds =
                    (Utc::now() - *me.started_at.read()).num_seconds().max(0) as u64;
            }
        });
    }

    fn spawn_policy_sync_loop(self: &Arc<Self>) {
        let me = self.clone();
        tokio::spawn(async move {
            let mut ticker = tokio::time::interval(std::time::Duration::from_secs(900));
            loop {
                ticker.tick().await;
                if let Err(e) = me.sync_policies_once().await {
                    me.logger
                        .warn(&format!("policy sync failed: {}", e), &[]);
                }
            }
        });
    }

    pub async fn sync_policies_once(&self) -> Result<()> {
        let policies = self.communication.fetch_policies().await?;
        self.policy_engine
            .apply(policies)
            .await
            .map_err(|e| ClientError::Policy(e.to_string()))?;
        Ok(())
    }

    pub async fn report_incident(&self, incident: &IncidentReport) -> Result<()> {
        match self.communication.report_incident(incident).await {
            Ok(()) => Ok(()),
            Err(e) => {
                self.logger.warn(&format!("incident report failed, queueing locally: {}", e), &[]);
                self.storage
                    .append_incident(incident)
                    .map_err(|io_err| ClientError::Storage(format!("queue incident: {}", io_err)))
            }
        }
    }

    async fn process_heartbeat_commands(&self, commands: &[Value]) -> Result<()> {
        for command in commands {
            self.logger.info("received agent command", &[("command", &format!("{:?}", command))]);
        }
        Ok(())
    }
}

fn worse(a: HealthLevel, b: HealthLevel) -> HealthLevel {
    use HealthLevel::*;
    match (a, b) {
        (Critical, _) | (_, Critical) => Critical,
        (Degraded, _) | (_, Degraded) => Degraded,
        _ => Healthy,
    }
}

fn whoami_username() -> String {
    std::env::var("USER")
        .or_else(|_| std::env::var("USERNAME"))
        .unwrap_or_else(|_| "unknown".to_string())
}
