"""Interactive Remote Desktop Module."""
import base64
import io
import logging
import threading
import time
from typing import Any

try:
    import mss
    from PIL import Image
    import pyautogui
    # PyAutoGUI has a fail-safe that raises an exception if the mouse is moved to a corner.
    # We disable it for remote desktop to prevent crashes.
    pyautogui.FAILSAFE = False
except ImportError:
    mss = None
    Image = None
    pyautogui = None

log = logging.getLogger("sentinel.remote_desktop")

class RemoteDesktop:
    def __init__(self, client, device_id: str):
        self.client = client
        self.device_id = device_id
        self._stop = threading.Event()
        self._thread = None
        self._is_streaming = False

    def start_streaming(self):
        if not mss or not pyautogui:
            log.warning("mss, Pillow, or pyautogui not installed. Remote desktop unavailable.")
            return
        if self._thread and self._thread.is_alive():
            return
        self._is_streaming = True
        self._stop.clear()
        self._thread = threading.Thread(target=self._stream_loop, daemon=True, name="SentinelRDP")
        self._thread.start()
        log.info("Remote desktop stream started")

    def stop_streaming(self):
        self._is_streaming = False
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)
            self._thread = None
        log.info("Remote desktop stream stopped")

    def handle_input(self, payload: dict[str, Any]):
        if not pyautogui:
            return
        events = payload.get("events", [])
        # Provide base screen width/height for relative coordinates calculation if needed
        # but PyAutoGUI works with absolute. The dashboard will send relative percentages (0.0 to 1.0)
        try:
            screen_width, screen_height = pyautogui.size()
        except:
            return

        for ev in events:
            ev_type = ev.get("type")
            try:
                if ev_type in ("mousemove", "click"):
                    # x and y are passed as percentages to handle differing resolutions
                    x_pct = float(ev.get("x", 0.5))
                    y_pct = float(ev.get("y", 0.5))
                    abs_x = int(screen_width * x_pct)
                    abs_y = int(screen_height * y_pct)
                    
                    if ev_type == "mousemove":
                        pyautogui.moveTo(abs_x, abs_y)
                    else: # click
                        pyautogui.click(x=abs_x, y=abs_y, button=ev.get("button", "left"))
                elif ev_type == "typewrite":
                    text = ev.get("text", "")
                    if text:
                        pyautogui.typewrite(text)
                elif ev_type == "keypress":
                    key = ev.get("key", "")
                    if key:
                        pyautogui.press(key)
            except Exception as e:
                log.debug("PyAutoGUI error handling event %s: %s", ev_type, e)

    def _stream_loop(self):
        with mss.mss() as sct:
            monitor = sct.monitors[1]  # primary monitor
            while not self._stop.is_set():
                try:
                    sct_img = sct.grab(monitor)
                    img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
                    
                    # Resize to keep bandwidth manageable (max 1024 width)
                    img.thumbnail((1024, 768))
                    
                    buf = io.BytesIO()
                    img.save(buf, format="JPEG", quality=40)
                    b64_frame = base64.b64encode(buf.getvalue()).decode("utf-8")
                    
                    payload = {"frame": f"data:image/jpeg;base64,{b64_frame}"}
                    # Send directly using the private _post method in client
                    self.client._post(f"/api/sentinel/v1/devices/{self.device_id}/stream", payload, retries=1)
                    
                    time.sleep(0.5) # 2 FPS limit to avoid overwhelming the REST API
                except Exception as e:
                    log.debug("Screen capture error: %s", e)
                    time.sleep(2)
