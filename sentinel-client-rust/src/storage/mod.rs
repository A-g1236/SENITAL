use crate::core::{ClientConfig, ClientError};

pub struct LocalStorage {}
impl LocalStorage {
    pub async fn new(_config: &ClientConfig) -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
