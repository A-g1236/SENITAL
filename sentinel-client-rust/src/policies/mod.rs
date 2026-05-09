use crate::core::ClientError;
use crate::logger::ClientLogger;
use std::sync::Arc;

pub struct PolicyEngine {}
impl PolicyEngine {
    pub fn new(_logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
