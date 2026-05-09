use std::sync::Arc;
use crate::logger::ClientLogger;
use crate::core::ClientError;

pub struct ClipboardMonitor {}
impl ClipboardMonitor {
    pub async fn new(_logger: Arc<ClientLogger>) -> Result<Self, ClientError> { Ok(Self {}) }
    pub async fn start(&self) -> Result<(), ClientError> { Ok(()) }
    pub async fn stop(&self) -> Result<(), ClientError> { Ok(()) }
}
