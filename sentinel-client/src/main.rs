//! Sentinel Endpoint Client — daemon entry point.
//!
//! Boots a single `SentinelClient`, runs until the process receives Ctrl-C,
//! then drains subsystems on shutdown. Configuration comes from
//! `SENTINEL_CONFIG` (a JSON path) or, failing that, from environment
//! variables (`SENTINEL_SERVER_URL`, `SENTINEL_ORG_ID`, `SENTINEL_API_KEY`).

use std::process::ExitCode;

use sentinel_client::core::ClientConfig;
use sentinel_client::logger;
use sentinel_client::SentinelClient;

#[tokio::main]
async fn main() -> ExitCode {
    logger::init_global_subscriber();

    let config = match std::env::var("SENTINEL_CONFIG").ok() {
        Some(path) => match ClientConfig::load_from_file(&path) {
            Ok(c) => c,
            Err(e) => {
                eprintln!("failed to load config from {}: {}", path, e);
                return ExitCode::from(2);
            }
        },
        None => ClientConfig::from_env_or_default(),
    };

    let client = match SentinelClient::new(config).await {
        Ok(c) => c,
        Err(e) => {
            eprintln!("failed to initialize client: {}", e);
            return ExitCode::from(1);
        }
    };

    if let Err(e) = client.start().await {
        eprintln!("failed to start client: {}", e);
        return ExitCode::from(1);
    }

    if let Err(e) = tokio::signal::ctrl_c().await {
        eprintln!("signal handler error: {}", e);
    }

    if let Err(e) = client.shutdown().await {
        eprintln!("shutdown error: {}", e);
        return ExitCode::from(1);
    }

    ExitCode::SUCCESS
}
