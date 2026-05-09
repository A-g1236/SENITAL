use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use crate::logger::ClientLogger;
use crate::core::ClientError;

pub struct ProcessMonitor {
    running: Arc<RwLock<bool>>,
    processes: Arc<RwLock<Vec<ProcessInfo>>>,
    logger: Arc<ClientLogger>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub path: String,
    pub user: String,
    pub created_at: DateTime<Utc>,
    pub parent_pid: Option<u32>,
    pub command_line: String,
    pub hash: String,
    pub digital_signature: Option<DigitalSignature>,
    pub threat_level: ThreatLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DigitalSignature {
    pub issuer: String,
    pub subject: String,
    pub thumbprint: String,
    pub valid: bool,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
pub enum ThreatLevel {
    Clean,
    Suspicious,
    Malicious,
}

impl ProcessMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(ProcessMonitor {
            running: Arc::new(RwLock::new(false)),
            processes: Arc::new(RwLock::new(Vec::new())),
            logger,
        })
    }

    pub async fn start(&self) -> Result<(), ClientError> {
        *self.running.write().await = true;
        self.spawn_monitoring_loop();
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), ClientError> {
        *self.running.write().await = false;
        Ok(())
    }

    fn spawn_monitoring_loop(&self) {
        let running = self.running.clone();
        let processes = self.processes.clone();
        // let logger = self.logger.clone();

        tokio::spawn(async move {
            while *running.read().await {
                if let Ok(current_processes) = Self::enumerate_processes().await {
                    let mut procs = processes.write().await;
                    *procs = current_processes;
                }
                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }

    async fn enumerate_processes() -> Result<Vec<ProcessInfo>, ClientError> {
        Ok(Vec::new())
    }

    pub async fn is_process_allowed(&self, _process: &ProcessInfo) -> Result<bool, ClientError> {
        Ok(true)
    }

    pub async fn get_processes(&self) -> Result<Vec<ProcessInfo>, ClientError> {
        Ok(self.processes.read().await.clone())
    }

    pub async fn get_process(&self, pid: u32) -> Result<Option<ProcessInfo>, ClientError> {
        Ok(self.processes.read().await.iter().find(|p| p.pid == pid).cloned())
    }
}
