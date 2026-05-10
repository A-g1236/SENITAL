use crate::core::ClientError;

pub struct SecurityOperations {}

impl SecurityOperations {
    pub fn new() -> Result<Self, ClientError> {
        Ok(Self {})
    }
}
