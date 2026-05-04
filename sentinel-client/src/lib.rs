//! Sentinel Endpoint Client — library crate.
//!
//! This crate exposes the high-level [`SentinelClient`](crate::core::SentinelClient)
//! coordinator plus its supporting subsystems. The `main.rs` binary is a thin
//! wrapper that boots a single `SentinelClient` instance.

pub mod communication;
pub mod core;
pub mod integrations;
pub mod logger;
pub mod monitors;
pub mod policies;
pub mod storage;

pub use crate::core::{ClientConfig, ClientError, HealthLevel, HealthStatus, SentinelClient};
