"""Anomaly Detection Engine.

Analyzes user behavior to detect deviations from their normal risk baseline.
Calculates the moving average and standard deviation of a user's incident
risk scores, network metrics, and process behaviors.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Sequence, Dict, Any, List

log = logging.getLogger(__name__)

@dataclass
class AnomalyResult:
    is_anomalous: bool
    confidence: float
    baseline_mean: float
    baseline_std: float
    description: str

class AnomalyDetector:
    def __init__(self, threshold_std_devs: float = 2.0, min_history_events: int = 5):
        self.threshold_std_devs = threshold_std_devs
        self.min_history_events = min_history_events

    def _analyze_metric(self, current_val: float, historical_vals: Sequence[float], metric_name: str) -> AnomalyResult:
        if len(historical_vals) < self.min_history_events:
            return AnomalyResult(False, 0.0, 0.0, 0.0, f"Insufficient history for {metric_name} baseline")

        mean = sum(historical_vals) / len(historical_vals)
        variance = sum((x - mean) ** 2 for x in historical_vals) / len(historical_vals)
        std_dev = max(variance ** 0.5, 1.0)
        
        deviation = (current_val - mean) / std_dev
        is_anomalous = deviation > self.threshold_std_devs
        confidence = min(deviation / (self.threshold_std_devs * 1.5), 1.0) if is_anomalous else 0.0
        
        desc = ""
        if is_anomalous:
            desc = f"{metric_name} ({current_val:.1f}) is {deviation:.1f} std devs above normal ({mean:.1f})"
            log.info("Anomaly detected: %s", desc)

        return AnomalyResult(is_anomalous, confidence, mean, std_dev, desc)

    def analyze(self, current_risk: float, historical_risks: Sequence[float]) -> AnomalyResult:
        return self._analyze_metric(current_risk, historical_risks, "Risk score")

    def analyze_behavior(self, current_telemetry: Dict[str, float], historical_telemetry: List[Dict[str, float]]) -> List[AnomalyResult]:
        """
        Analyze network and process behavior anomalies.
        Expects keys like 'network_bytes_sent', 'cpu_usage', 'memory_usage'.
        """
        results = []
        if not historical_telemetry:
            return results

        keys_to_analyze = ['network_bytes_sent', 'cpu_usage', 'memory_usage', 'process_count']
        
        for key in keys_to_analyze:
            if key in current_telemetry:
                hist_vals = [h[key] for h in historical_telemetry if key in h]
                if hist_vals:
                    res = self._analyze_metric(current_telemetry[key], hist_vals, key)
                    if res.is_anomalous:
                        results.append(res)
                        
        return results
