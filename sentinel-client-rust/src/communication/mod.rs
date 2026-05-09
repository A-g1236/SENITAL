use crate::core::{ClientConfig, ClientError};
use crate::logger::ClientLogger;
use std::sync::Arc;

pub struct CommunicationManager {}
impl CommunicationManager {
    pub async fn new(
        _config: &ClientConfig,
        _logger: Arc<ClientLogger>,
    ) -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
