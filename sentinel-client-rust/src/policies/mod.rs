use crate::core::ClientError;
use crate::logger::ClientLogger;
use std::sync::Arc;
use tokio::sync::RwLock;

pub struct PolicyEngine {}

impl PolicyEngine {
    pub fn new(_logger: Arc<ClientLogger>) -> Result<Self, ClientError> {
        Ok(Self {})
    }

    pub async fn apply_policies(&self, _policies: Vec<SecurityPolicy>) -> Result<(), ClientError> {
        Ok(())
    }
}

pub struct SecurityPolicy {}
