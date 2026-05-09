use std::sync::Arc;
use tokio::sync::RwLock;
use crate::logger::ClientLogger;
use crate::core::ClientError;

pub struct USBMonitor {
    running: Arc<RwLock<bool>>,
    logger: Arc<ClientLogger>,
}

impl USBMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(USBMonitor {
            running: Arc::new(RwLock::new(false)),
            logger,
        })
    }

    pub async fn start(&self) -> Result<(), ClientError> {
        *self.running.write().await = true;
        Ok(())
    }

    pub async fn stop(&self) -> Result<(), ClientError> {
        *self.running.write().await = false;
        Ok(())
    }
}
