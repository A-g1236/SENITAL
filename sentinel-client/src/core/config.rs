use serde::{Deserialize, Serialize};
use std::path::Path;

use super::error::{ClientError, Result};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientConfig {
    pub server_url: String,
    pub organization_id: String,
    pub api_key: String,
    #[serde(default = "default_policy_version")]
    pub policy_version: String,
    #[serde(default = "default_heartbeat_interval")]
    pub heartbeat_interval_secs: u64,
    #[serde(default)]
    pub monitor_config: MonitorConfig,
    #[serde(default)]
    pub storage_config: StorageConfig,
    #[serde(default)]
    pub features: FeatureFlags,
    #[serde(default)]
    pub proxy: Option<ProxyConfig>,
}

fn default_policy_version() -> String {
    "0".to_string()
}
fn default_heartbeat_interval() -> u64 {
    60
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitorConfig {
    #[serde(default = "default_true")]
    pub enable_process_monitoring: bool,
    #[serde(default = "default_true")]
    pub enable_network_monitoring: bool,
    #[serde(default = "default_true")]
    pub enable_file_monitoring: bool,
    #[serde(default = "default_true")]
    pub enable_clipboard_monitoring: bool,
    #[serde(default)]
    pub enable_screen_monitoring: bool,
    #[serde(default = "default_true")]
    pub enable_usb_monitoring: bool,
    #[serde(default = "default_true")]
    pub enable_registry_monitoring: bool,
    #[serde(default)]
    pub watched_paths: Vec<String>,
}

impl Default for MonitorConfig {
    fn default() -> Self {
        MonitorConfig {
            enable_process_monitoring: true,
            enable_network_monitoring: true,
            enable_file_monitoring: true,
            enable_clipboard_monitoring: true,
            enable_screen_monitoring: false,
            enable_usb_monitoring: true,
            enable_registry_monitoring: true,
            watched_paths: vec![],
        }
    }
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageConfig {
    #[serde(default = "default_storage_dir")]
    pub data_dir: String,
    #[serde(default = "default_max_offline_queue")]
    pub max_offline_queue: usize,
    #[serde(default = "default_log_retention_days")]
    pub log_retention_days: u32,
}

fn default_storage_dir() -> String {
    let dirs = directories::ProjectDirs::from("io", "sentinel", "client");
    match dirs {
        Some(d) => d.data_dir().to_string_lossy().into_owned(),
        None => "./sentinel-data".to_string(),
    }
}
fn default_max_offline_queue() -> usize {
    1000
}
fn default_log_retention_days() -> u32 {
    30
}

impl Default for StorageConfig {
    fn default() -> Self {
        StorageConfig {
            data_dir: default_storage_dir(),
            max_offline_queue: default_max_offline_queue(),
            log_retention_days: default_log_retention_days(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct FeatureFlags {
    #[serde(default)]
    pub dns_filtering: bool,
    #[serde(default)]
    pub ssl_inspection: bool,
    #[serde(default)]
    pub data_loss_prevention: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyConfig {
    pub url: String,
    pub username: Option<String>,
    pub password: Option<String>,
}

impl ClientConfig {
    pub fn load_from_file(path: impl AsRef<Path>) -> Result<Self> {
        let content = std::fs::read_to_string(path.as_ref())
            .map_err(|e| ClientError::Config(format!("read config: {}", e)))?;
        let cfg: ClientConfig = serde_json::from_str(&content)
            .map_err(|e| ClientError::Config(format!("parse config: {}", e)))?;
        Ok(cfg)
    }

    pub fn from_env_or_default() -> Self {
        let server_url = std::env::var("SENTINEL_SERVER_URL")
            .unwrap_or_else(|_| "http://localhost:8001".to_string());
        let organization_id =
            std::env::var("SENTINEL_ORG_ID").unwrap_or_else(|_| "default".to_string());
        let api_key = std::env::var("SENTINEL_API_KEY").unwrap_or_default();

        ClientConfig {
            server_url,
            organization_id,
            api_key,
            policy_version: default_policy_version(),
            heartbeat_interval_secs: default_heartbeat_interval(),
            monitor_config: MonitorConfig::default(),
            storage_config: StorageConfig::default(),
            features: FeatureFlags::default(),
            proxy: None,
        }
    }
}
