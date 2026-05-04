//! Communication manager: HTTP client that talks to the Sentinel backend
//! (`backend/` Flask app under `/api/sentinel/v1/*`).

use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, CONTENT_TYPE};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::core::config::ClientConfig;
use crate::core::error::{ClientError, Result};
use crate::logger::ClientLogger;

const AGENT_KEY_HEADER: &str = "x-sentinel-agent-key";

/// Heartbeat body sent to `POST /api/sentinel/v1/heartbeat`. The shape mirrors
/// what `backend/app/api/devices.py::heartbeat` reads from `request.get_json()`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeartbeatPayload {
    pub device_id: String,
    pub hostname: String,
    pub organization_id: String,
    pub agent_version: String,
    pub platform_name: String,
    pub os_version: String,
    pub architecture: String,
    pub ip_address: String,
    pub mac_address: String,
    pub username: String,
    pub cpu_usage: f32,
    pub memory_usage: f32,
    pub disk_usage: f32,
    pub network_bytes_sent: u64,
    pub network_bytes_received: u64,
    pub uptime_seconds: u64,
    pub policy_version: String,
    pub health: String,
    pub components: Value,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct HeartbeatResponse {
    #[serde(default)]
    pub status: String,
    #[serde(rename = "deviceId", default)]
    pub device_id: String,
    #[serde(default)]
    pub commands: Vec<Value>,
    #[serde(rename = "policyUpdate", default)]
    pub policy_update: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentReport {
    pub id: String,
    pub timestamp: DateTime<Utc>,
    pub category: String,
    pub severity: String,
    pub hostname: String,
    pub username: String,
    pub title: String,
    pub description: String,
    pub details: Value,
}

pub struct CommunicationManager {
    config: Arc<ClientConfig>,
    http: reqwest::Client,
    logger: Arc<ClientLogger>,
}

impl CommunicationManager {
    pub fn new(
        config: Arc<ClientConfig>,
        logger: Arc<ClientLogger>,
    ) -> Result<Self> {
        let mut headers = HeaderMap::new();
        headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
        if !config.api_key.is_empty() {
            if let Ok(v) = HeaderValue::from_str(&config.api_key) {
                headers.insert(
                    HeaderName::from_static(AGENT_KEY_HEADER),
                    v,
                );
            }
        }

        let mut builder = reqwest::Client::builder()
            .user_agent(format!(
                "sentinel-client/{} ({})",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS
            ))
            .default_headers(headers)
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(10));

        if let Some(proxy) = &config.proxy {
            let mut p = reqwest::Proxy::all(&proxy.url)
                .map_err(|e| ClientError::Communication(format!("proxy: {}", e)))?;
            if let (Some(u), Some(pw)) = (&proxy.username, &proxy.password) {
                p = p.basic_auth(u, pw);
            }
            builder = builder.proxy(p);
        }

        let http = builder
            .build()
            .map_err(|e| ClientError::Communication(format!("http build: {}", e)))?;

        Ok(CommunicationManager {
            config,
            http,
            logger,
        })
    }

    fn endpoint(&self, path: &str) -> String {
        let base = self.config.server_url.trim_end_matches('/');
        format!("{}/api/sentinel/v1{}", base, path)
    }

    pub async fn send_heartbeat(&self, payload: &HeartbeatPayload) -> Result<HeartbeatResponse> {
        let url = self.endpoint("/heartbeat");
        self.logger.debug("POST heartbeat", &[("url", &url)]);
        let resp = self
            .http
            .post(&url)
            .json(payload)
            .send()
            .await
            .map_err(|e| ClientError::Communication(format!("heartbeat send: {}", e)))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let body = resp.text().await.unwrap_or_default();
            return Err(ClientError::Communication(format!(
                "heartbeat http {}: {}",
                status, body
            )));
        }

        let parsed: HeartbeatResponse = resp
            .json()
            .await
            .unwrap_or_default();
        Ok(parsed)
    }

    pub async fn fetch_policies(&self) -> Result<Vec<Value>> {
        let url = self.endpoint("/policies");
        let resp = self
            .http
            .get(&url)
            .send()
            .await
            .map_err(|e| ClientError::Communication(format!("policy fetch: {}", e)))?;
        if !resp.status().is_success() {
            // Non-fatal: server may not have policies available yet.
            return Ok(Vec::new());
        }
        let body: Value = resp
            .json()
            .await
            .map_err(|e| ClientError::Communication(format!("policy parse: {}", e)))?;
        let arr = body
            .get("policies")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        Ok(arr)
    }

    pub async fn report_incident(&self, incident: &IncidentReport) -> Result<()> {
        let url = self.endpoint("/incidents");
        let resp = self
            .http
            .post(&url)
            .json(incident)
            .send()
            .await
            .map_err(|e| ClientError::Communication(format!("incident send: {}", e)))?;
        if !resp.status().is_success() {
            return Err(ClientError::Communication(format!(
                "incident http {}",
                resp.status()
            )));
        }
        Ok(())
    }
}
