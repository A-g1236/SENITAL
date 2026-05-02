//! USB Device Monitoring Subsystem

use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use serde::{Serialize, Deserialize};
use tracing::info;

use crate::core::health::HealthLevel;
use crate::logger::ClientLogger;

pub struct USBMonitor {
    running: Arc<RwLock<bool>>,
    connected_devices: Arc<RwLock<Vec<USBDevice>>>,
    logger: Arc<ClientLogger>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct USBDevice {
    pub vendor_id: String,
    pub product_id: String,
    pub serial_number: Option<String>,
    pub device_type: String,
    pub connected_at: DateTime<Utc>,
    pub is_allowed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "event_type")]
pub enum USBEvent {
    DeviceConnected {
        device: USBDevice,
        timestamp: DateTime<Utc>,
    },
    DeviceDisconnected {
        device: USBDevice,
        timestamp: DateTime<Utc>,
    },
    BlockedDevice {
        vendor_id: String,
        product_id: String,
        reason: String,
        timestamp: DateTime<Utc>,
    },
}

impl USBMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        Ok(USBMonitor {
            running: Arc::new(RwLock::new(false)),
            connected_devices: Arc::new(RwLock::new(Vec::new())),
            logger,
        })
    }
    
    pub async fn start(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = true;
        self.spawn_monitoring_loop();
        info!("USB monitor started");
        Ok(())
    }
    
    pub async fn stop(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        *self.running.write().await = false;
        info!("USB monitor stopped");
        Ok(())
    }
    
    fn spawn_monitoring_loop(&self) {
        let running = self.running.clone();
        let devices = self.connected_devices.clone();
        
        tokio::spawn(async move {
            while *running.read().await {
                // In production, would monitor USB device changes
                tokio::time::sleep(tokio::time::Duration::from_secs(10)).await;
            }
        });
    }
    
    pub async fn get_connected_devices_count(&self) -> usize {
        self.connected_devices.read().await.len()
    }
    
    pub async fn health_check(&self) -> Result<HealthLevel, Box<dyn std::error::Error + Send + Sync>> {
        if !*self.running.read().await {
            return Ok(HealthLevel::Critical);
        }
        Ok(HealthLevel::Healthy)
    }
}
