//! Process monitoring: enumerates processes via sysinfo and emits
//! creation / termination events. The hot loop runs every 5s; production
//! deployments should switch to ETW (Win), EndpointSecurity (macOS), and
//! eBPF (Linux) for lower latency, but the framework here is the same.

use std::collections::HashSet;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sysinfo::System;
use tokio::sync::{mpsc, RwLock};
use tracing::info;

use crate::core::health::HealthLevel;
use crate::logger::ClientLogger;

pub struct ProcessMonitor {
    running: Arc<RwLock<bool>>,
    processes: Arc<RwLock<Vec<ProcessInfo>>>,
    event_tx: mpsc::UnboundedSender<ProcessEvent>,
    logger: Arc<ClientLogger>,
    system: Arc<RwLock<System>>,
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

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event_type")]
pub enum ProcessEvent {
    ProcessCreated {
        process: ProcessInfo,
        timestamp: DateTime<Utc>,
    },
    ProcessTerminated {
        pid: u32,
        name: String,
        timestamp: DateTime<Utc>,
        exit_code: Option<i32>,
    },
    ProcessSuspiciousActivity {
        pid: u32,
        name: String,
        activity: String,
        risk_score: u8,
        timestamp: DateTime<Utc>,
    },
}

impl ProcessMonitor {
    pub async fn new(
        logger: Arc<ClientLogger>,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let (event_tx, _event_rx) = mpsc::unbounded_channel();
        Ok(ProcessMonitor {
            running: Arc::new(RwLock::new(false)),
            processes: Arc::new(RwLock::new(Vec::new())),
            event_tx,
            logger,
            system: Arc::new(RwLock::new(System::new_all())),
        })
    }

    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = true;
        self.spawn_monitoring_loop();
        info!("Process monitor started");
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = false;
        info!("Process monitor stopped");
        Ok(())
    }

    fn spawn_monitoring_loop(&self) {
        let running = self.running.clone();
        let processes = self.processes.clone();
        let logger = self.logger.clone();
        let system = self.system.clone();
        let event_tx = self.event_tx.clone();

        tokio::spawn(async move {
            let mut previous_pids: HashSet<u32> = HashSet::new();

            while *running.read().await {
                {
                    let mut sys = system.write().await;
                    sys.refresh_all();
                }
                let sys = system.read().await;

                let current: Vec<ProcessInfo> = sys
                    .processes()
                    .iter()
                    .map(|(pid, process)| {
                        let name = process.name().to_string();
                        let path = process
                            .exe()
                            .map(|p| p.to_string_lossy().to_string())
                            .unwrap_or_default();
                        let cmdline = process.cmd().join(" ");
                        let mut hasher = Sha256::new();
                        hasher.update(name.as_bytes());
                        hasher.update(path.as_bytes());
                        let hash = hex::encode(hasher.finalize());

                        ProcessInfo {
                            pid: pid.as_u32(),
                            name,
                            path,
                            user: process
                                .user_id()
                                .map(|u| u.to_string())
                                .unwrap_or_default(),
                            created_at: Utc::now(),
                            parent_pid: process.parent().map(|p| p.as_u32()),
                            command_line: cmdline,
                            hash,
                            digital_signature: None,
                            threat_level: ThreatLevel::Clean,
                        }
                    })
                    .collect();

                let current_pids: HashSet<u32> =
                    current.iter().map(|p| p.pid).collect();

                for new_proc in current.iter() {
                    if !previous_pids.contains(&new_proc.pid) {
                        logger.debug(
                            "process started",
                            &[
                                ("pid", &new_proc.pid.to_string()),
                                ("name", &new_proc.name),
                            ],
                        );
                        let _ = event_tx.send(ProcessEvent::ProcessCreated {
                            process: new_proc.clone(),
                            timestamp: Utc::now(),
                        });
                    }
                }

                for old_pid in previous_pids.difference(&current_pids) {
                    let _ = event_tx.send(ProcessEvent::ProcessTerminated {
                        pid: *old_pid,
                        name: String::new(),
                        timestamp: Utc::now(),
                        exit_code: None,
                    });
                }

                previous_pids = current_pids;
                *processes.write().await = current;

                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }

    pub async fn get_processes(
        &self,
    ) -> Result<Vec<ProcessInfo>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self.processes.read().await.clone())
    }

    pub async fn get_process(
        &self,
        pid: u32,
    ) -> Result<Option<ProcessInfo>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self
            .processes
            .read()
            .await
            .iter()
            .find(|p| p.pid == pid)
            .cloned())
    }

    pub async fn get_process_count(&self) -> usize {
        self.processes.read().await.len()
    }

    pub async fn health_check(
        &self,
    ) -> Result<HealthLevel, Box<dyn std::error::Error + Send + Sync>> {
        if !*self.running.read().await {
            return Ok(HealthLevel::Critical);
        }
        Ok(HealthLevel::Healthy)
    }
}
