#!/usr/bin/env python3
"""Mobile MDM Simulator.

This script demonstrates how an iOS or Android device enrolled via an MDM
profile checks into the Sentinel backend and provides telemetry.
It registers a mock iPhone or Android device and continuously sends heartbeat
telemetry data.
"""

import argparse
import json
import logging
import random
import time
import urllib.request
import urllib.error
import uuid
from datetime import datetime, timezone

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("mobile_mdm")

def send_heartbeat(server_url: str, api_key: str, device_info: dict):
    url = f"{server_url.rstrip('/')}/api/sentinel/v1/heartbeat"
    
    # Simulate dynamic telemetry
    device_info["cpu_usage"] = random.uniform(5.0, 35.0)
    device_info["memory_usage"] = random.uniform(40.0, 85.0)
    device_info["uptime_seconds"] += 30
    device_info["timestamp"] = datetime.now(timezone.utc).isoformat()
    
    body = json.dumps(device_info).encode()
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "application/json",
            "X-Sentinel-Agent-Key": api_key,
        },
        method="POST",
    )
    
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp.read()
            log.info("Successfully checked in %s (%s)", device_info["hostname"], device_info["platform_name"])
    except urllib.error.HTTPError as e:
        log.error("HTTP error %s on check-in: %s", e.code, e.read().decode())
    except Exception as e:
        log.error("Network error on check-in: %s", e)


def main():
    parser = argparse.ArgumentParser(description="Simulate Mobile MDM check-in")
    parser.add_argument("--url", default="http://127.0.0.1:5000", help="Sentinel Backend URL")
    parser.add_argument("--key", default="sk_sentinel_demo", help="Sentinel API Key")
    parser.add_argument("--os", choices=["ios", "android"], default="ios", help="Mobile OS to simulate")
    parser.add_argument("--user", default="j.smith", help="Username")
    
    args = parser.parse_args()
    
    device_id = str(uuid.uuid4())
    
    if args.os == "ios":
        hostname = f"{args.user.upper().replace('.', '')}-IPHONE-SIM"
        os_ver = "17.4"
        arch = "arm64"
    else:
        hostname = f"{args.user.upper().replace('.', '')}-PIXEL-SIM"
        os_ver = "14"
        arch = "aarch64"
        
    device_info = {
        "device_id": device_id,
        "hostname": hostname,
        "username": args.user,
        "ip_address": f"10.2.{random.randint(0, 255)}.{random.randint(1, 254)}",
        "mac_address": "02:00:00:%02x:%02x:%02x" % (random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)),
        "platform_name": args.os,
        "architecture": arch,
        "os_version": os_ver,
        "agent_version": "mdm-profile-1.0",
        "policy_version": "",
        "status": "online",
        "uptime_seconds": random.randint(1000, 50000),
        "cpu_usage": 0.0,
        "memory_usage": 0.0,
        "disk_usage": random.uniform(20.0, 90.0),
        "network_bytes_sent": random.randint(100000, 5000000),
        "network_bytes_received": random.randint(1000000, 50000000),
        "incident_count": 0,
        "blocked_requests": 0,
        "components": {
            "mdm_profile": {"name": "mdm_profile", "status": "healthy", "message": "Profile actively synced"}
        }
    }
    
    log.info("Starting MDM simulation for %s...", hostname)
    log.info("Press Ctrl+C to stop")
    
    try:
        while True:
            send_heartbeat(args.url, args.key, device_info)
            time.sleep(30)
    except KeyboardInterrupt:
        log.info("Simulation stopped.")

if __name__ == "__main__":
    main()
