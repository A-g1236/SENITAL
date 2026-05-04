//! Policy engine: holds the currently-applied policy set and evaluates
//! incoming `PolicyAction`s against it. Wire format on the server side is
//! intentionally permissive (`serde_json::Value`) so we can absorb backend
//! schema additions without forcing a client release.

use std::sync::Arc;

use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::logger::ClientLogger;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum PolicyAction {
    ProcessStart { name: String, path: String },
    FileAccess { path: String, access_type: String },
    NetworkConnection { ip: String, port: u16 },
    UsbDeviceConnect { vendor_id: String, product_id: String },
}

#[derive(Debug, Clone, Default)]
pub struct PolicyDecision {
    pub allowed: bool,
    pub reason: Option<String>,
    pub matched_rule_id: Option<String>,
}

pub struct PolicyEngine {
    raw: RwLock<Vec<Value>>,
    version: RwLock<String>,
    logger: Arc<ClientLogger>,
}

impl PolicyEngine {
    pub fn new(logger: Arc<ClientLogger>) -> Self {
        PolicyEngine {
            raw: RwLock::new(Vec::new()),
            version: RwLock::new("0".to_string()),
            logger,
        }
    }

    pub async fn apply(&self, policies: Vec<Value>) -> Result<(), String> {
        let count = policies.len();
        let version = policies
            .iter()
            .filter_map(|p| p.get("version").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .last()
            .unwrap_or_else(|| chrono::Utc::now().timestamp().to_string());
        *self.raw.write() = policies;
        *self.version.write() = version.clone();
        self.logger.info(
            "policies applied",
            &[("count", &count.to_string()), ("version", &version)],
        );
        Ok(())
    }

    pub async fn current_version(&self) -> String {
        self.version.read().clone()
    }

    pub async fn evaluate(&self, action: &PolicyAction) -> PolicyDecision {
        // Default-allow: customers expect no false-blocks until policies are
        // explicitly authored. The dashboard's policy editor controls the
        // shape of `raw`. For the framework drop, we walk top-level rules and
        // match by `condition.type` + a single value field.
        let raw = self.raw.read().clone();
        for policy in raw.iter() {
            if let Some(rules) = policy.get("rules").and_then(|r| r.as_array()) {
                for rule in rules {
                    if let Some(decision) = match_rule(rule, action) {
                        return decision;
                    }
                }
            }
        }
        PolicyDecision {
            allowed: true,
            reason: None,
            matched_rule_id: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::logger::ClientLogger;
    use serde_json::json;
    use std::sync::Arc;

    #[tokio::test]
    async fn policy_engine_blocks_matching_process() {
        let logger = Arc::new(ClientLogger::new("test").unwrap());
        let engine = PolicyEngine::new(logger);
        let policy = json!([{
            "id": "rule-1",
            "rules": [{
                "id": "block-1",
                "description": "Block suspicious binary",
                "condition": {
                    "type": "ProcessExecution",
                    "executable": "malware.exe"
                },
                "action": {"type": "Block"}
            }]
        }]);

        engine.apply(policy.as_array().cloned().unwrap()).await.unwrap();

        let decision = engine
            .evaluate(&PolicyAction::ProcessStart {
                name: "C:\\Program Files\\malware.exe".to_string(),
                path: "C:\\Program Files\\malware.exe".to_string(),
            })
            .await;

        assert!(!decision.allowed);
        assert_eq!(decision.matched_rule_id.as_deref(), Some("block-1"));
    }

    #[tokio::test]
    async fn policy_engine_allows_non_matching_process() {
        let logger = Arc::new(ClientLogger::new("test").unwrap());
        let engine = PolicyEngine::new(logger);
        let policy = json!([{
            "id": "rule-1",
            "rules": [{
                "id": "block-1",
                "description": "Block suspicious binary",
                "condition": {
                    "type": "ProcessExecution",
                    "executable": "malware.exe"
                },
                "action": {"type": "Block"}
            }]
        }]);

        engine.apply(policy.as_array().cloned().unwrap()).await.unwrap();

        let decision = engine
            .evaluate(&PolicyAction::ProcessStart {
                name: "C:\\Program Files\\good.exe".to_string(),
                path: "C:\\Program Files\\good.exe".to_string(),
            })
            .await;

        assert!(decision.allowed);
        assert!(decision.matched_rule_id.is_none());
    }
}

fn match_rule(rule: &Value, action: &PolicyAction) -> Option<PolicyDecision> {
    let cond = rule.get("condition")?;
    let cond_type = cond.get("type").and_then(|v| v.as_str())?;
    let action_name = rule
        .get("action")
        .and_then(|a| a.get("type"))
        .and_then(|v| v.as_str())
        .unwrap_or("alert");
    let id = rule.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();

    let matches = match (cond_type, action) {
        ("ProcessExecution", PolicyAction::ProcessStart { name, .. }) => {
            cond.get("executable")
                .and_then(|v| v.as_str())
                .map(|exe| name.contains(exe))
                .unwrap_or(false)
        }
        ("NetworkConnection", PolicyAction::NetworkConnection { ip, .. }) => {
            cond.get("target_ip")
                .and_then(|v| v.as_str())
                .map(|target| target == ip)
                .unwrap_or(false)
        }
        ("FileAccess", PolicyAction::FileAccess { path, .. }) => {
            cond.get("path")
                .and_then(|v| v.as_str())
                .map(|p| path.contains(p))
                .unwrap_or(false)
        }
        ("UsbDeviceConnection", PolicyAction::UsbDeviceConnect { vendor_id, .. }) => {
            cond.get("vendor_id")
                .and_then(|v| v.as_str())
                .map(|vid| vid == vendor_id)
                .unwrap_or(false)
        }
        _ => false,
    };

    if !matches {
        return None;
    }

    let allowed = !matches!(action_name, "Block" | "Quarantine");
    Some(PolicyDecision {
        allowed,
        reason: rule
            .get("description")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        matched_rule_id: Some(id),
    })
}
