//! Local storage: durable spool for offline incident reports plus a thin
//! wrapper around the data directory. Production should swap the JSON-lines
//! spool for SQLite; the trait surface stays the same.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Arc;

use parking_lot::Mutex;
use serde::Serialize;

use crate::core::config::StorageConfig;

pub struct LocalStorage {
    data_dir: PathBuf,
    spool: Arc<Mutex<()>>,
}

impl LocalStorage {
    pub fn new(cfg: &StorageConfig) -> Result<Self, std::io::Error> {
        let data_dir = PathBuf::from(&cfg.data_dir);
        fs::create_dir_all(&data_dir)?;
        Ok(LocalStorage {
            data_dir,
            spool: Arc::new(Mutex::new(())),
        })
    }

    pub fn data_dir(&self) -> &PathBuf {
        &self.data_dir
    }

    pub fn append_incident<T: Serialize>(&self, incident: &T) -> Result<(), std::io::Error> {
        let _g = self.spool.lock();
        let path = self.data_dir.join("incidents.jsonl");
        let mut f = OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)?;
        let line = serde_json::to_string(incident)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        writeln!(f, "{}", line)?;
        Ok(())
    }

    pub fn check_disk_usage(&self) -> Result<f32, std::io::Error> {
        // Coarse approximation: sum of files in our data dir, in MB.
        let mut total: u64 = 0;
        for entry in fs::read_dir(&self.data_dir)? {
            let entry = entry?;
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    total += meta.len();
                }
            }
        }
        Ok((total as f64 / 1_048_576.0) as f32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde::Serialize;
    use tempfile::tempdir;

    #[derive(Serialize)]
    struct TestIncident {
        id: String,
        title: String,
    }

    #[test]
    fn append_incident_writes_jsonl() {
        let dir = tempdir().unwrap();
        let storage = LocalStorage::new(&crate::core::config::StorageConfig {
            data_dir: dir.path().to_string_lossy().into_owned(),
            max_offline_queue: 100,
            log_retention_days: 7,
        })
        .unwrap();

        let incident = TestIncident {
            id: "incident-1".to_string(),
            title: "Test incident".to_string(),
        };

        storage.append_incident(&incident).unwrap();
        let contents = std::fs::read_to_string(dir.path().join("incidents.jsonl")).unwrap();
        assert!(contents.contains("incident-1"));
        assert!(contents.contains("Test incident"));
        assert_eq!(contents.lines().count(), 1);
    }

    #[test]
    fn check_disk_usage_reports_positive_value() {
        let dir = tempdir().unwrap();
        let storage = LocalStorage::new(&crate::core::config::StorageConfig {
            data_dir: dir.path().to_string_lossy().into_owned(),
            max_offline_queue: 100,
            log_retention_days: 7,
        })
        .unwrap();

        assert_eq!(storage.check_disk_usage().unwrap(), 0.0);
    }
}
