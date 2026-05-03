//! Network Monitoring Subsystem
//! Monitors network connections, DNS queries, and network traffic

use std::sync::Arc;
use tokio::sync::{RwLock, mpsc};
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use tracing::{info, warn, error, debug};

use crate::core::health::HealthLevel;
use crate::logger::ClientLogger;

/// Network monitoring system
pub struct NetworkMonitor {
    running: Arc<RwLock<bool>>,
    connections: Arc<RwLock<Vec<NetworkConnection>>>,
    blocked_ips: Arc<RwLock<Vec<IpBlockRule>>>,
    event_tx: mpsc::UnboundedSender<NetworkEvent>,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event_type")]
pub enum NetworkEvent {
    ConnectionEstablished {
        connection: NetworkConnection,
        timestamp: DateTime<Utc>,
    },
    ConnectionClosed {
        connection_id: String,
        timestamp: DateTime<Utc>,
        bytes_sent: u64,
        bytes_received: u64,
    },
    SuspiciousConnection {
        connection: NetworkConnection,
        reason: String,
        risk_score: u8,
        timestamp: DateTime<Utc>,
    },
    DnsQuery {
        domain: String,
        pid: u32,
        application: String,
        resolved_ip: Option<String>,
        timestamp: DateTime<Utc>,
    },
    BlockedConnection {
        remote_ip: String,
        remote_port: u16,
        pid: u32,
        reason: String,
        timestamp: DateTime<Utc>,
    },
}

// Reuse ThreatLevel from process_monitor or define locally
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ThreatLevel {
    Clean,
    Suspicious,
    Malicious,
}

impl NetworkMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let (event_tx, _event_rx) = mpsc::unbounded_channel();
        
        Ok(NetworkMonitor {
            running: Arc::new(RwLock::new(false)),
            connections: Arc::new(RwLock::new(Vec::new())),
            blocked_ips: Arc::new(RwLock::new(Vec::new())),
            event_tx,
            logger,
        })
    }
    
    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = true;
        self.spawn_monitoring_loop();
        self.spawn_dns_filter_loop();
        info!("Network monitor started");
        Ok(())
    }
    
    pub async fn stop(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = false;
        info!("Network monitor stopped");
        Ok(())
    }
    
    fn spawn_monitoring_loop(&self) {
        let running = self.running.clone();
        let connections = self.connections.clone();
        let logger = self.logger.clone();
        let event_tx = self.event_tx.clone();
        
        tokio::spawn(async move {
            while *running.read().await {
                if let Ok(current_conns) = Self::enumerate_connections().await {
                    let mut conns = connections.write().await;
                    
                    // Detect new connections
                    for new_conn in &current_conns {
                        if !conns.iter().any(|c| c.id == new_conn.id) {
                            logger.debug(&format!("New connection: {}:{} -> {}:{}", 
                                new_conn.local_ip, new_conn.local_port,
                                new_conn.remote_ip, new_conn.remote_port), &[
                                ("pid", &new_conn.pid.to_string()),
                                ("application", &new_conn.application),
                            ]);
                            
                            let _ = event_tx.send(NetworkEvent::ConnectionEstablished {
                                connection: new_conn.clone(),
                                timestamp: Utc::now(),
                            });
                        }
                    }
                    
                    *conns = current_conns;
                }
                
                tokio::time::sleep(tokio::time::Duration::from_secs(10)).await;
            }
        });
    }
    
    fn spawn_dns_filter_loop(&self) {
        let running = self.running.clone();
        let logger = self.logger.clone();
        let event_tx = self.event_tx.clone();
        
        tokio::spawn(async move {
            while *running.read().await {
                // In production, this would intercept DNS queries
                // For now, we'll just log periodically
                debug!("DNS filter loop active");
                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }
    
    async fn enumerate_connections() -> Result<Vec<NetworkConnection>, Box<dyn std::error::Error + Send + Sync>> {
        // Platform-specific implementation
        // Windows: GetTcpTable, GetUdpTable
        // macOS: netstat
        // Linux: /proc/net/tcp, /proc/net/udp
        
        // Simplified implementation - in production would use actual system APIs
        Ok(Vec::new())
    }
    
    pub async fn block_ip(&self, ip: String, reason: String) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut blocked = self.blocked_ips.write().await;
        blocked.push(IpBlockRule {
            ip_address: ip,
            reason,
            created_at: Utc::now(),
            expires_at: None,
        });
        info!("Blocked IP address");
        Ok(())
    }
    
    pub async fn unblock_ip(&self, ip: &str) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut blocked = self.blocked_ips.write().await;
        blocked.retain(|r| r.ip_address != ip);
        info!("Unblocked IP address: {}", ip);
        Ok(())
    }
    
    pub async fn get_connections(&self) -> Result<Vec<NetworkConnection>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self.connections.read().await.clone())
    }
    
    pub async fn get_connection_count(&self) -> usize {
        self.connections.read().await.len()
    }
    
    pub async fn get_blocked_ips(&self) -> Result<Vec<IpBlockRule>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self.blocked_ips.read().await.clone())
    }
    
    pub async fn health_check(&self) -> Result<HealthLevel, Box<dyn std::error::Error + Send + Sync>> {
        if !*self.running.read().await {
            return Ok(HealthLevel::Critical);
        }
        
        Ok(HealthLevel::Healthy)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[tokio::test]
    async fn test_network_monitor_initialization() {
        let logger = Arc::new(ClientLogger::new("test").unwrap());
        let monitor = NetworkMonitor::new(logger).await;
        assert!(monitor.is_ok());
    }
    
    #[tokio::test]
    async fn test_block_ip() {
        let logger = Arc::new(ClientLogger::new("test").unwrap());
        let monitor = NetworkMonitor::new(logger).await.unwrap();
        
        monitor.block_ip("192.168.1.100".to_string(), "Test block".to_string()).await.unwrap();
        
        let blocked = monitor.get_blocked_ips().await.unwrap();
        assert_eq!(blocked.len(), 1);
        assert_eq!(blocked[0].ip_address, "192.168.1.100");
    }
}
