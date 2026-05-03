//! Monitoring Subsystems Module
//! Comprehensive system monitoring for process, network, file, clipboard, screen, and USB activity

pub mod process_monitor;
pub mod network_monitor;
pub mod file_monitor;
#[cfg(target_os = "windows")]
pub mod registry_monitor;
pub mod clipboard_monitor;
pub mod screen_monitor;
pub mod usb_monitor;

use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use tracing::{info, warn, error, debug};

use crate::core::health::HealthLevel;
use crate::logger::ClientLogger;
use crate::core::config::ClientConfig;

/// Central monitoring coordinator
pub struct MonitoringSubsystems {
    pub process_monitor: Arc<process_monitor::ProcessMonitor>,
    pub network_monitor: Arc<network_monitor::NetworkMonitor>,
    pub file_monitor: Arc<file_monitor::FileMonitor>,
    #[cfg(target_os = "windows")]
    pub registry_monitor: Option<Arc<registry_monitor::RegistryMonitor>>,
    #[cfg(not(target_os = "windows"))]
    pub registry_monitor: Option<()>,
    pub clipboard_monitor: Arc<clipboard_monitor::ClipboardMonitor>,
    pub screen_monitor: Arc<screen_monitor::ScreenMonitor>,
    pub usb_monitor: Arc<usb_monitor::USBMonitor>,
    logger: Arc<ClientLogger>,
    config: Arc<ClientConfig>,
}

impl MonitoringSubsystems {
    /// Initialize all monitoring subsystems
    pub async fn new(logger: Arc<ClientLogger>, config: Arc<ClientConfig>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        info!("Initializing monitoring subsystems...");
        
        let process_monitor = Arc::new(process_monitor::ProcessMonitor::new(logger.clone()).await?);
        let network_monitor = Arc::new(network_monitor::NetworkMonitor::new(logger.clone()).await?);
        let file_monitor = Arc::new(file_monitor::FileMonitor::new(logger.clone(), config.clone()).await?);
        
        #[cfg(target_os = "windows")]
        let registry_monitor = {
            if config.monitor_config.enable_registry_monitoring {
                Some(Arc::new(registry_monitor::RegistryMonitor::new(logger.clone()).await?))
            } else {
                None
            }
        };
        
        #[cfg(not(target_os = "windows"))]
        let registry_monitor = None;
        
        let clipboard_monitor = Arc::new(clipboard_monitor::ClipboardMonitor::new(logger.clone()).await?);
        let screen_monitor = Arc::new(screen_monitor::ScreenMonitor::new(logger.clone()).await?);
        let usb_monitor = Arc::new(usb_monitor::USBMonitor::new(logger.clone()).await?);
        
        info!("All monitoring subsystems initialized successfully");
        
        Ok(MonitoringSubsystems {
            process_monitor,
            network_monitor,
            file_monitor,
            registry_monitor,
            clipboard_monitor,
            screen_monitor,
            usb_monitor,
            logger,
            config,
        })
    }
    
    /// Start all monitoring
    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        info!("Starting all monitoring subsystems...");
        
        if self.config.monitor_config.enable_process_monitoring {
            self.process_monitor.start().await?;
            info!("Process monitor started");
        }
        
        if self.config.monitor_config.enable_network_monitoring {
            self.network_monitor.start().await?;
            info!("Network monitor started");
        }
        
        if self.config.monitor_config.enable_file_monitoring {
            self.file_monitor.start().await?;
            info!("File monitor started");
        }
        
        #[cfg(target_os = "windows")]
        if let Some(rm) = &self.registry_monitor {
            rm.start().await?;
            info!("Registry monitor started");
        }
        
        if self.config.monitor_config.enable_clipboard_monitoring {
            self.clipboard_monitor.start().await?;
            info!("Clipboard monitor started");
        }
        
        if self.config.monitor_config.enable_screen_monitoring {
            self.screen_monitor.start().await?;
            info!("Screen monitor started");
        }
        
        if self.config.monitor_config.enable_usb_monitoring {
            self.usb_monitor.start().await?;
            info!("USB monitor started");
        }
        
        info!("All monitoring subsystems started successfully");
        Ok(())
    }
    
    /// Stop all monitoring
    pub async fn stop(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        info!("Stopping all monitoring subsystems...");
        
        self.process_monitor.stop().await?;
        self.network_monitor.stop().await?;
        self.file_monitor.stop().await?;
        
        #[cfg(target_os = "windows")]
        if let Some(rm) = &self.registry_monitor {
            rm.stop().await?;
        }
        
        self.clipboard_monitor.stop().await?;
        self.screen_monitor.stop().await?;
        self.usb_monitor.stop().await?;
        
        info!("All monitoring subsystems stopped");
        Ok(())
    }
    
    /// Get health status of monitoring subsystems
    pub async fn health_check(&self) -> Result<HealthLevel, Box<dyn std::error::Error + Send + Sync>> {
        let mut overall = HealthLevel::Healthy;
        
        // Check process monitor
        match self.process_monitor.health_check().await {
            Ok(HealthLevel::Critical) => overall = HealthLevel::Critical,
            Ok(HealthLevel::Degraded) if overall != HealthLevel::Critical => overall = HealthLevel::Degraded,
            Err(e) => {
                error!("Process monitor health check failed: {}", e);
                overall = HealthLevel::Degraded;
            }
            _ => {}
        }
        
        // Check network monitor
        match self.network_monitor.health_check().await {
            Ok(HealthLevel::Critical) => overall = HealthLevel::Critical,
            Ok(HealthLevel::Degraded) if overall != HealthLevel::Critical => overall = HealthLevel::Degraded,
            Err(e) => {
                error!("Network monitor health check failed: {}", e);
                overall = HealthLevel::Degraded;
            }
            _ => {}
        }
        
        // Check file monitor
        match self.file_monitor.health_check().await {
            Ok(HealthLevel::Critical) => overall = HealthLevel::Critical,
            Ok(HealthLevel::Degraded) if overall != HealthLevel::Critical => overall = HealthLevel::Degraded,
            Err(e) => {
                error!("File monitor health check failed: {}", e);
                overall = HealthLevel::Degraded;
            }
            _ => {}
        }
        
        #[cfg(target_os = "windows")]
        if let Some(rm) = &self.registry_monitor {
            match rm.health_check().await {
                Ok(HealthLevel::Critical) => overall = HealthLevel::Critical,
                Ok(HealthLevel::Degraded) if overall != HealthLevel::Critical => overall = HealthLevel::Degraded,
                Err(e) => {
                    error!("Registry monitor health check failed: {}", e);
                    overall = HealthLevel::Degraded;
                }
                _ => {}
            }
        }
        
        Ok(overall)
    }
    
    /// Get summary of all monitored events
    pub async fn get_monitoring_summary(&self) -> MonitoringSummary {
        MonitoringSummary {
            process_count: self.process_monitor.get_process_count().await,
            network_connection_count: self.network_monitor.get_connection_count().await,
            file_events_last_hour: self.file_monitor.get_events_last_hour().await,
            usb_devices_connected: self.usb_monitor.get_connected_devices_count().await,
            clipboard_events_last_hour: self.clipboard_monitor.get_events_last_hour().await,
            screen_captures_last_hour: self.screen_monitor.get_captures_last_hour().await,
        }
    }
}

/// Summary of monitoring activity
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MonitoringSummary {
    pub process_count: usize,
    pub network_connection_count: usize,
    pub file_events_last_hour: u64,
    pub usb_devices_connected: usize,
    pub clipboard_events_last_hour: u64,
    pub screen_captures_last_hour: u64,
}

/// Common event types from monitors
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum MonitorEvent {
    Process(process_monitor::ProcessEvent),
    Network(network_monitor::NetworkEvent),
    File(file_monitor::FileEvent),
    #[cfg(target_os = "windows")]
    Registry(registry_monitor::RegistryEvent),
    Clipboard(clipboard_monitor::ClipboardEvent),
    Screen(screen_monitor::ScreenEvent),
    USB(usb_monitor::USBEvent),
}

/// Message type for internal communication
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum MonitorMessage {
    ProcessEvent(process_monitor::ProcessEvent),
    NetworkEvent(network_monitor::NetworkEvent),
    FileEvent(file_monitor::FileEvent),
    #[cfg(target_os = "windows")]
    RegistryEvent(registry_monitor::RegistryEvent),
    ClipboardEvent(clipboard_monitor::ClipboardEvent),
    ScreenEvent(screen_monitor::ScreenEvent),
    USBEvent(usb_monitor::USBEvent),
}
