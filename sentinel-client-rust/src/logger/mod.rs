use crate::core::{ClientConfig, ClientError};

pub struct ClientLogger {}
impl ClientLogger {
    pub fn new(_config: &ClientConfig) -> Result<Self, ClientError> {
        Ok(Self {})
    }
    pub fn info(&self, _msg: &str, _fields: &[(&str, &str)]) {}
    pub fn error(&self, _msg: &str, _fields: &[(&str, &str)]) {}
    pub fn warn(&self, _msg: &str, _fields: &[(&str, &str)]) {}
    pub fn debug(&self, _msg: &str, _fields: &[(&str, &str)]) {}
    pub async fn flush(&self) -> Result<(), ClientError> { Ok(()) }
}
