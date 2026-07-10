use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use crate::logger::ClientLogger;
use crate::core::ClientError;
use sysinfo::System;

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
        let logger = self.logger.clone();
        tokio::spawn(async move {
            let mut sys = System::new_all();
            while *running.read().await {
                sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);

                let mut current_processes = Vec::new();
                for (pid, process) in sys.processes() {
                    let pid_num = pid.as_u32();
                    let name = process.name().to_str().unwrap_or("unknown").to_string();
                    let path = process.exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
                    let cmd_str = process.cmd().iter().map(|s| s.to_string_lossy().to_string()).collect::<Vec<_>>().join(" ");

                    let proc_info = ProcessInfo {
                        pid: pid_num,
                        name,
                        path,
                        user: "unknown".to_string(), // In real impl, map uid to user
                        created_at: Utc::now(), // mock
                        parent_pid: process.parent().map(|p| p.as_u32()),
                        command_line: cmd_str,
                        hash: "".to_string(),
                        digital_signature: None,
                        threat_level: ThreatLevel::Clean,
                    };
                    current_processes.push(proc_info);
                }

                {
                    let mut procs = processes.write().await;
                    
                    // Detect new processes
                    for new_proc in &current_processes {
                        if !procs.iter().any(|p| p.pid == new_proc.pid) {
                            logger.info(&format!("New process detected: {}", new_proc.name), &[
                                ("pid", &new_proc.pid.to_string()),
                                ("path", &new_proc.path),
                                ("command_line", &new_proc.command_line),
                            ]);
                        }
                    }
                    
                    *procs = current_processes;
                }

                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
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
