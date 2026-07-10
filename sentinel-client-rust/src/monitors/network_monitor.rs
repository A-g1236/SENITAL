use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use crate::logger::ClientLogger;
use crate::core::ClientError;
use super::process_monitor::ThreatLevel;
use netstat2::{get_sockets_info, AddressFamilyFlags, ProtocolFlags, ProtocolSocketInfo};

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

        let logger = self.logger.clone();

        tokio::spawn(async move {
            while *running.read().await {
                if let Ok(current_conns) = Self::enumerate_connections().await {
                    let mut conns = connections.write().await;
                    
                    // Detect new connections
                    for new_conn in &current_conns {
                        if !conns.iter().any(|c| c.local_port == new_conn.local_port && c.remote_ip == new_conn.remote_ip && c.remote_port == new_conn.remote_port) {
                            logger.info(&format!("New network connection: {}:{} -> {}:{}", new_conn.protocol, new_conn.local_port, new_conn.remote_ip, new_conn.remote_port), &[
                                ("pid", &new_conn.pid.to_string()),
                            ]);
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
        // let blocked_ips = self.blocked_ips.clone();

        tokio::spawn(async move {
            while *running.read().await {
                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }

    async fn enumerate_connections() -> Result<Vec<NetworkConnection>, ClientError> {
        let af_flags = AddressFamilyFlags::IPV4 | AddressFamilyFlags::IPV6;
        let proto_flags = ProtocolFlags::TCP | ProtocolFlags::UDP;

        let mut connections = Vec::new();
        if let Ok(sockets_info) = get_sockets_info(af_flags, proto_flags) {
            for si in sockets_info {
                let (protocol, local_ip, local_port, remote_ip, remote_port, state) = match si.protocol_socket_info {
                    ProtocolSocketInfo::Tcp(tcp) => {
                        (
                            "TCP".to_string(),
                            tcp.local_addr.to_string(),
                            tcp.local_port,
                            tcp.remote_addr.to_string(),
                            tcp.remote_port,
                            ConnectionState::Established // Mock state mapping
                        )
                    },
                    ProtocolSocketInfo::Udp(udp) => {
                        (
                            "UDP".to_string(),
                            udp.local_addr.to_string(),
                            udp.local_port,
                            "".to_string(),
                            0,
                            ConnectionState::Established
                        )
                    }
                };
                
                let pid = si.associated_pids.first().copied().unwrap_or(0);
                
                connections.push(NetworkConnection {
                    id: uuid::Uuid::new_v4().to_string(),
                    local_ip,
                    local_port,
                    remote_ip,
                    remote_port,
                    protocol,
                    application: "unknown".to_string(),
                    pid,
                    state,
                    created_at: Utc::now(),
                    bytes_sent: 0,
                    bytes_received: 0,
                    threat_level: ThreatLevel::Clean,
                });
            }
        }
        
        Ok(connections)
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
