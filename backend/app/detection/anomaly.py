"""Anomaly Detection Engine.

Analyzes user behavior to detect deviations from their normal risk baseline.
Calculates the moving average and standard deviation of a user's incident
risk scores. If a new incident causes a spike > 2 standard deviations from
their norm, it flags the behavior as anomalous.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Sequence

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

    def analyze(self, current_risk: float, historical_risks: Sequence[float]) -> AnomalyResult:
        """
        Analyze a new incident's risk score against the user's historical risk scores.
        
        Args:
            current_risk: The risk score of the new incident.
            historical_risks: A list of risk scores from the user's past incidents.
            
        Returns:
            AnomalyResult indicating if this event is an anomaly.
        """
        if len(historical_risks) < self.min_history_events:
            # Not enough data to establish a baseline
            return AnomalyResult(
                is_anomalous=False,
                confidence=0.0,
                baseline_mean=0.0,
                baseline_std=0.0,
                description="Insufficient history for baseline"
            )

        mean = sum(historical_risks) / len(historical_risks)
        variance = sum((x - mean) ** 2 for x in historical_risks) / len(historical_risks)
        std_dev = variance ** 0.5
        
        # If std_dev is 0 (all past events had same risk), assume a small epsilon
        std_dev = max(std_dev, 1.0)

        deviation = (current_risk - mean) / std_dev
        
        is_anomalous = deviation > self.threshold_std_devs
        confidence = min(deviation / (self.threshold_std_devs * 1.5), 1.0) if is_anomalous else 0.0
        
        desc = ""
        if is_anomalous:
            desc = f"Risk score {current_risk:.1f} is {deviation:.1f} std devs above normal ({mean:.1f})"
            log.info("Anomaly detected: %s", desc)

        return AnomalyResult(
            is_anomalous=is_anomalous,
            confidence=confidence,
            baseline_mean=mean,
            baseline_std=std_dev,
            description=desc
        )
