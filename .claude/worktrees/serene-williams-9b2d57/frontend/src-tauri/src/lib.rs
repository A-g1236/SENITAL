use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;
use tauri::Manager;
use std::collections::HashMap;

#[tauri::command]
async fn init_tenant(app_handle: tauri::AppHandle, orgId: String) -> Result<(), String> {
    let app_dir = app_handle.path().app_data_dir().map_err(|e| e.to_string())?;
    let storage_path = app_dir.join(&orgId);
    std::fs::create_dir_all(&storage_path).map_err(|e| e.to_string())?;

    let sidecar = app_handle.shell().sidecar("shield-backend").map_err(|e| e.to_string())?;
    let mut envs = HashMap::new();
    envs.insert("SHIELD_STORAGE_PATH".to_string(), storage_path.to_string_lossy().to_string());
    envs.insert("SHIELD_PORT".to_string(), "8000".to_string());
    
    let (mut rx, _child) = sidecar
        .envs(envs)
        .spawn()
        .map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let CommandEvent::Stdout(line) = event {
                println!("backend: {}", String::from_utf8_lossy(&line));
            }
        }
    });

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_shell::init())
    .plugin(tauri_plugin_os::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_log::Builder::default().build())
    .invoke_handler(tauri::generate_handler![init_tenant])
    .setup(|app| {
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
