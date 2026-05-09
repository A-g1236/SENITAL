use crate::core::{ClientConfig, ClientError};

pub struct ClientLogger {}
impl ClientLogger {
    pub fn new(_config: &ClientConfig) -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
