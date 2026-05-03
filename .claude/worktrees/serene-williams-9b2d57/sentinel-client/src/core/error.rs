use thiserror::Error;

#[derive(Debug, Error)]
pub enum ClientError {
    #[error("configuration error: {0}")]
    Config(String),

    #[error("communication error: {0}")]
    Communication(String),

    #[error("storage error: {0}")]
    Storage(String),

    #[error("monitoring error: {0}")]
    Monitoring(String),

    #[error("policy error: {0}")]
    Policy(String),

    #[error("system integration error: {0}")]
    SystemIntegration(String),

    #[error("io error: {0}")]
    Io(#[from] std::io::Error),

    #[error("http error: {0}")]
    Http(#[from] reqwest::Error),

    #[error("json error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("other: {0}")]
    Other(String),
}

pub type Result<T> = std::result::Result<T, ClientError>;
