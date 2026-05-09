use crate::core::ClientError;
use crate::logger::ClientLogger;
use std::sync::Arc;

pub struct MonitoringSubsystems {}
impl MonitoringSubsystems {
    pub async fn new(_logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
