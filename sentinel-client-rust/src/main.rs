use sentinel_client_rust::core::SentinelClient;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    println!("Starting Sentinel Enterprise Endpoint Client");
    let client = SentinelClient::new("config.toml").await?;
    client.start().await?;
    println!("Sentinel Client initialized and running successfully.");

    // Prevent main thread from exiting
    tokio::signal::ctrl_c().await?;
    println!("Shutting down...");
    Ok(())
}
