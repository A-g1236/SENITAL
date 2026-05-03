//! Process Monitoring Subsystem
//! Monitors process creation, termination, and behavior across all platforms

use std::sync::Arc;
use tokio::sync::{RwLock, mpsc};
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use tracing::{info, warn, error, debug};
use sysinfo::{ProcessExt, System, SystemExt, ProcessStatus};

use crate::core::health::HealthLevel;
use crate::logger::ClientLogger;

/// Process monitoring system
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
    ProcessCommandLineAnomaly {
        pid: u32,
        name: String,
        command_line: String,
        anomaly_type: String,
        timestamp: DateTime<Utc>,
    },
}

impl ProcessMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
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
            let mut previous_pids = std::collections::HashSet::new();
            
            while *running.read().await {
                // Refresh system information
                {
                    let mut sys = system.write().await;
                    sys.refresh_all();
                }
                
                let sys = system.read().await;
                let current_processes: Vec<ProcessInfo> = sys
                    .processes()
                    .iter()
                    .map(|(pid, process)| {
                        let cmdline = process.cmd().join(" ");
                        let exe_path = process.exe().to_string_lossy().to_string();
                        
                        // Calculate hash (simplified - in production would use actual hashing)
                        let hash = format!("{:x}", md5::compute(process.name().as_bytes()));
                        
                        ProcessInfo {
                            pid: pid.as_u32(),
                            name: process.name().to_string(),
                            path: exe_path,
                            user: process.user_id().map(|u| u.to_string()).unwrap_or_default(),
                            created_at: Utc::now(), // In production, get actual creation time
                            parent_pid: process.parent().map(|p| p.as_u32()),
                            command_line: cmdline,
                            hash,
                            digital_signature: None, // Would verify signature in production
                            threat_level: ThreatLevel::Clean,
                        }
                    })
                    .collect();
                
                // Detect new processes
                let current_pid_set: std::collections::HashSet<u32> = 
                    current_processes.iter().map(|p| p.pid).collect();
                
                for new_proc in &current_processes {
                    if !previous_pids.contains(&new_proc.pid) {
                        logger.debug(&format!("New process detected: {}", new_proc.name), &[
                            ("pid", &new_proc.pid.to_string()),
                            ("path", &new_proc.path),
                        ]);
                        
                        // Send event
                        let _ = event_tx.send(ProcessEvent::ProcessCreated {
                            process: new_proc.clone(),
                            timestamp: Utc::now(),
                        });
                    }
                }
                
                // Detect terminated processes
                for terminated_pid in &previous_pids {
                    if !current_pid_set.contains(terminated_pid) {
                        if let Some(terminated) = sys.process(sysinfo::Pid::from(*terminated_pid as usize)) {
                            logger.debug(&format!("Process terminated: {}", terminated.name()), &[
                                ("pid", &terminated_pid.to_string()),
                            ]);
                            
                            let _ = event_tx.send(ProcessEvent::ProcessTerminated {
                                pid: *terminated_pid,
                                name: terminated.name().to_string(),
                                timestamp: Utc::now(),
                                exit_code: None,
                            });
                        }
                    }
                }
                
                previous_pids = current_pid_set;
                
                // Update stored processes
                *processes.write().await = current_processes;
                
                // Sleep between checks
                tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;
            }
        });
    }
    
    /// Check if process is blocked by policy
    pub async fn is_process_allowed(&self, process: &ProcessInfo) -> Result<bool, Box<dyn std::error::Error + Send + Sync>> {
        // Check against policy blacklist/whitelist
        // This would integrate with the policy engine
        Ok(true)
    }
    
    /// Get all running processes
    pub async fn get_processes(&self) -> Result<Vec<ProcessInfo>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self.processes.read().await.clone())
    }
    
    /// Get process by PID
    pub async fn get_process(&self, pid: u32) -> Result<Option<ProcessInfo>, Box<dyn std::error::Error + Send + Sync>> {
        Ok(self.processes.read().await.iter().find(|p| p.pid == pid).cloned())
    }
    
    /// Get process count
    pub async fn get_process_count(&self) -> usize {
        self.processes.read().await.len()
    }
    
    /// Get health status
    pub async fn health_check(&self) -> Result<HealthLevel, Box<dyn std::error::Error + Send + Sync>> {
        if !*self.running.read().await {
            return Ok(HealthLevel::Critical);
        }
        
        let process_count = self.processes.read().await.len();
        if process_count == 0 {
            warn!("No processes being monitored");
            return Ok(HealthLevel::Degraded);
        }
        
        Ok(HealthLevel::Healthy)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    
    #[tokio::test]
    async fn test_process_monitor_initialization() {
        let logger = Arc::new(ClientLogger::new("test").unwrap());
        let monitor = ProcessMonitor::new(logger).await;
        assert!(monitor.is_ok());
    }
}
