use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use crate::logger::ClientLogger;
use crate::core::ClientError;
use super::process_monitor::ThreatLevel;

pub struct NetworkMonitor {
    running: Arc<RwLock<bool>>,
    connections: Arc<RwLock<Vec<NetworkConnection>>>,
    blocked_ips: Arc<RwLock<Vec<IpBlockRule>>>,
    logger: Arc<ClientLogger>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkConnection {
    pub id: String,
    pub local_ip: String,
    pub local_port: u16,
    pub remote_ip: String,
    pub remote_port: u16,
    pub protocol: String,
    pub application: String,
    pub pid: u32,
    pub state: ConnectionState,
    pub created_at: DateTime<Utc>,
    pub bytes_sent: u64,
    pub bytes_received: u64,
    pub threat_level: ThreatLevel,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ConnectionState {
    Established,
    Listening,
    Closed,
    TimeWait,
    SynSent,
    SynRecv,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IpBlockRule {
    pub ip_address: String,
    pub reason: String,
    pub created_at: DateTime<Utc>,
    pub expires_at: Option<DateTime<Utc>>,
}

impl NetworkMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(NetworkMonitor {
            running: Arc::new(RwLock::new(false)),
            connections: Arc::new(RwLock::new(Vec::new())),
            blocked_ips: Arc::new(RwLock::new(Vec::new())),
            logger,
        })
    }

    pub async fn start(&self) -> Result<(), ClientError> {
        *self.running.write().await = true;
        self.spawn_monitoring_loop();
        self.spawn_dns_filter_loop();
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), ClientError> {
        *self.running.write().await = false;
        Ok(())
    }

    fn spawn_monitoring_loop(&self) {
        let running = self.running.clone();
        let connections = self.connections.clone();

        tokio::spawn(async move {
            while *running.read().await {
                if let Ok(current_conns) = Self::enumerate_connections().await {
                    let mut conns = connections.write().await;
                    *conns = current_conns;
                }
                tokio::time::sleep(tokio::time::Duration::from_secs(10)).await;
            }
        });
    }

    fn spawn_dns_filter_loop(&self) {
        let running = self.running.clone();
        // let blocked_ips = self.blocked_ips.clone();

        tokio::spawn(async move {
            while *running.read().await {
                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }

    async fn enumerate_connections() -> Result<Vec<NetworkConnection>, ClientError> {
        Ok(Vec::new()) // Mock
    }

    pub async fn block_ip(&self, ip: String, reason: String) -> Result<(), ClientError> {
        let mut blocked = self.blocked_ips.write().await;
        blocked.push(IpBlockRule {
            ip_address: ip,
            reason,
            created_at: Utc::now(),
            expires_at: None,
        });
        Ok(())
    }

    pub async fn unblock_ip(&self, ip: &str) -> Result<(), ClientError> {
        let mut blocked = self.blocked_ips.write().await;
        blocked.retain(|r| r.ip_address != ip);
        Ok(())
    }

    pub async fn get_connections(&self) -> Result<Vec<NetworkConnection>, ClientError> {
        Ok(self.connections.read().await.clone())
    }
}
