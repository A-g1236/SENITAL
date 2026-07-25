use crate::core::{ClientConfig, ClientError, ClientMetrics, HealthStatus, ConnectionStatus};
use crate::logger::ClientLogger;
use std::sync::Arc;
use serde::{Deserialize, Serialize};
use reqwest::Client;
use chrono::{DateTime, Utc};

pub struct CommunicationManager {
    config: ClientConfig,
    logger: Arc<ClientLogger>,
    client: Client,
}

#[derive(Debug, Serialize)]
pub struct HeartbeatMessage {
    pub device_id: String,
    pub timestamp: DateTime<Utc>,
    pub status: ConnectionStatus,
    pub metrics: ClientMetrics,
    pub health: HealthStatus,
    pub policy_version: String,
    pub hostname: String,
    pub username: String,
    pub platform_name: String,
}

#[derive(Debug, Serialize)]
pub struct IncidentReport {
    pub hostname: String,
    pub username: String,
    pub timestamp: String,
    pub category: String,
    pub title: String,
    pub description: String,
    pub riskScore: u32,
    pub severity: String,
    pub blocked: bool,
    pub details: serde_json::Value,
    pub os: String,
    pub osVersion: String,
    pub agentVersion: String,
}

impl CommunicationManager {
    pub async fn new(
        config: &ClientConfig,
        logger: Arc<ClientLogger>,
    ) -> Result<Self, ClientError> {
        let client = Client::builder()
            .timeout(std::time::Duration::from_secs(10))
            .build()
            .map_err(|e| ClientError::CommunicationError(e.to_string()))?;

        Ok(Self {
            config: config.clone(),
            logger,
            client,
        })
    }

    pub async fn start(&self) -> Result<(), ClientError> {
        Ok(())
    }

    pub async fn close(&self) -> Result<(), ClientError> {
        Ok(())
    }

    pub async fn send_heartbeat(&self, heartbeat: HeartbeatMessage) -> Result<(), ClientError> {
        let url = format!("{}/api/sentinel/v1/heartbeat", self.config.server_url);

        let body = serde_json::json!({
            "device_id": heartbeat.device_id,
            "timestamp": heartbeat.timestamp.to_rfc3339(),
            "status": heartbeat.status,
            "hostname": heartbeat.hostname,
            "username": heartbeat.username,
            "platform_name": heartbeat.platform_name,
            "cpu_usage": heartbeat.metrics.cpu_usage,
            "memory_usage": heartbeat.metrics.memory_usage,
            "disk_usage": heartbeat.metrics.disk_usage,
            "network_bytes_sent": heartbeat.metrics.network_bytes_sent,
            "network_bytes_received": heartbeat.metrics.network_bytes_received,
            "uptime_seconds": heartbeat.metrics.client_uptime_seconds,
            "policy_version": heartbeat.policy_version,
        });

        let mut req = self.client.post(&url).json(&body);
        if !self.config.api_key.is_empty() {
            req = req.header("X-Sentinel-Agent-Key", &self.config.api_key);
        }

        let response = req.send().await
            .map_err(|e| ClientError::CommunicationError(e.to_string()))?;

        if !response.status().is_success() {
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            return Err(ClientError::CommunicationError(format!("Heartbeat failed with status: {} - {}", status, text)));
        }

        Ok(())
    }

    pub async fn send_incident(&self, incident: IncidentReport) -> Result<(), ClientError> {
        let url = format!("{}/api/sentinel/v1/incidents", self.config.server_url);

        let mut req = self.client.post(&url).json(&incident);
        if !self.config.api_key.is_empty() {
            req = req.header("X-Sentinel-Agent-Key", &self.config.api_key);
        }

        let response = req.send().await
            .map_err(|e| ClientError::CommunicationError(e.to_string()))?;

        if !response.status().is_success() {
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            return Err(ClientError::CommunicationError(format!("Incident report failed with status: {} - {}", status, text)));
        }

        Ok(())
    }

    pub async fn send_telemetry_batch(&self, batch: serde_json::Value, hostname: &str, username: &str) -> Result<(), ClientError> {
        let url = format!("{}/api/sentinel/v1/telemetry", self.config.server_url);

        let body = serde_json::json!({
            "hostname": hostname,
            "username": username,
            "batch": batch
        });

        let mut req = self.client.post(&url).json(&body);
        if !self.config.api_key.is_empty() {
            req = req.header("X-Sentinel-Agent-Key", &self.config.api_key);
        }

        let response = req.send().await
            .map_err(|e| ClientError::CommunicationError(e.to_string()))?;

        if !response.status().is_success() {
            let status = response.status();
            let text = response.text().await.unwrap_or_default();
            return Err(ClientError::CommunicationError(format!("Telemetry batch report failed with status: {} - {}", status, text)));
        }

        Ok(())
    }

    pub async fn fetch_policies(&self) -> Result<Vec<crate::policies::SecurityPolicy>, ClientError> {
        Ok(Vec::new())
    }

    pub async fn health_check(&self) -> Result<crate::core::HealthLevel, ClientError> {
        Ok(crate::core::HealthLevel::Healthy)
    }
}
