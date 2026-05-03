//! Structured logger wrapper. Thin facade over `tracing` so the rest of the
//! codebase can emit `(key, value)` pairs without taking a hard dependency on
//! the tracing macro syntax everywhere.

use tracing::{debug, error, info, warn};

pub struct ClientLogger {
    component: String,
}

impl ClientLogger {
    pub fn new(component: impl Into<String>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        Ok(ClientLogger {
            component: component.into(),
        })
    }

    pub fn from_config(_cfg: &crate::core::config::ClientConfig) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        ClientLogger::new("sentinel-client")
    }

    fn fmt_kv(kv: &[(&str, &str)]) -> String {
        if kv.is_empty() {
            return String::new();
        }
        let pairs: Vec<String> = kv.iter().map(|(k, v)| format!("{}={}", k, v)).collect();
        format!(" [{}]", pairs.join(" "))
    }

    pub fn info(&self, msg: &str, kv: &[(&str, &str)]) {
        info!(component = %self.component, "{}{}", msg, Self::fmt_kv(kv));
    }

    pub fn warn(&self, msg: &str, kv: &[(&str, &str)]) {
        warn!(component = %self.component, "{}{}", msg, Self::fmt_kv(kv));
    }

    pub fn error(&self, msg: &str, kv: &[(&str, &str)]) {
        error!(component = %self.component, "{}{}", msg, Self::fmt_kv(kv));
    }

    pub fn debug(&self, msg: &str, kv: &[(&str, &str)]) {
        debug!(component = %self.component, "{}{}", msg, Self::fmt_kv(kv));
    }

    pub async fn flush(&self) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        Ok(())
    }
}

pub fn init_global_subscriber() {
    use tracing_subscriber::{fmt, EnvFilter};
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let _ = fmt()
        .with_env_filter(filter)
        .with_target(false)
        .try_init();
}
