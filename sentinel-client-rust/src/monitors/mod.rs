pub mod process_monitor;
pub mod network_monitor;
pub mod file_monitor;
pub mod registry_monitor;
pub mod clipboard_monitor;
pub mod screen_monitor;
pub mod usb_monitor;

use std::sync::Arc;
use crate::logger::ClientLogger;
use crate::core::{ClientError, HealthLevel};

pub use process_monitor::{ProcessMonitor, ProcessInfo};
pub use network_monitor::{NetworkMonitor, NetworkConnection};
pub use file_monitor::FileMonitor;
pub use registry_monitor::RegistryMonitor;
pub use clipboard_monitor::ClipboardMonitor;
pub use screen_monitor::ScreenMonitor;
pub use usb_monitor::USBMonitor;

pub struct MonitoringSubsystems {
    pub process_monitor: Arc<ProcessMonitor>,
    pub network_monitor: Arc<NetworkMonitor>,
    pub file_monitor: Arc<FileMonitor>,
    pub registry_monitor: Option<Arc<RegistryMonitor>>,
    pub clipboard_monitor: Arc<ClipboardMonitor>,
    pub screen_monitor: Arc<ScreenMonitor>,
    pub usb_monitor: Arc<USBMonitor>,
    pub logger: Arc<ClientLogger>,
}

impl MonitoringSubsystems {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(MonitoringSubsystems {
            process_monitor: Arc::new(ProcessMonitor::new(logger.clone()).await?),
            network_monitor: Arc::new(NetworkMonitor::new(logger.clone()).await?),
            file_monitor: Arc::new(FileMonitor::new(logger.clone()).await?),
            registry_monitor: if cfg!(target_os = "windows") {
                Some(Arc::new(RegistryMonitor::new(logger.clone()).await?))
            } else {
                None
            },
            clipboard_monitor: Arc::new(ClipboardMonitor::new(logger.clone()).await?),
            screen_monitor: Arc::new(ScreenMonitor::new(logger.clone()).await?),
            usb_monitor: Arc::new(USBMonitor::new(logger.clone()).await?),
            logger,
        })
    }

    pub async fn start(&self) -> Result<(), ClientError> {
        self.process_monitor.start().await?;
        self.network_monitor.start().await?;
        self.file_monitor.start().await?;
        if let Some(rm) = &self.registry_monitor {
            rm.start().await?;
        }
        self.clipboard_monitor.start().await?;
        self.screen_monitor.start().await?;
        self.usb_monitor.start().await?;
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), ClientError> {
        self.process_monitor.stop().await?;
        self.network_monitor.stop().await?;
        self.file_monitor.stop().await?;
        if let Some(rm) = &self.registry_monitor {
            rm.stop().await?;
        }
        self.clipboard_monitor.stop().await?;
        self.screen_monitor.stop().await?;
        self.usb_monitor.stop().await?;
        Ok(())
    }

    pub async fn health_check(&self) -> Result<HealthLevel, ClientError> {
        Ok(HealthLevel::Healthy)
    }
}
