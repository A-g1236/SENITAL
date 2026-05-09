use crate::core::{ClientConfig, ClientError};

pub struct LocalStorage {}
impl LocalStorage {
    pub async fn new(_config: &ClientConfig) -> Result<Self, ClientError> {
        Ok(Self {})
    }

    pub async fn check_disk_space(&self) -> Result<f32, ClientError> {
        Ok(0.0)
    }
}
