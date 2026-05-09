use std::sync::Arc;
use tokio::sync::RwLock;
use crate::logger::ClientLogger;
use crate::core::ClientError;

pub struct ClipboardMonitor {
    running: Arc<RwLock<bool>>,
    logger: Arc<ClientLogger>,
}

impl ClipboardMonitor {
    pub async fn new(logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(ClipboardMonitor {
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
