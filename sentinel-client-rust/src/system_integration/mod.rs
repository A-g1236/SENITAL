use crate::core::ClientError;

pub struct SystemIntegration {}
impl SystemIntegration {
    pub fn new() -> Result<Self, ClientError> {
        Ok(Self {})
    }

    pub async fn verify(&self) -> Result<(), ClientError> {
        Ok(())
    }
}
