//! Core module: client coordinator, configuration, health, error.

pub mod client;
pub mod config;
pub mod error;
pub mod health;

pub use client::SentinelClient;
pub use config::ClientConfig;
pub use error::ClientError;
pub use health::{HealthLevel, HealthStatus};
