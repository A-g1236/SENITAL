import { useEffect, useState, useRef } from "react";
import { motion } from "framer-motion";
import { X, Play, Square, Loader2, MousePointer2 } from "lucide-react";
import { sentinelFetch } from "./api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Props {
  deviceId: string;
  hostname: string;
  onClose: () => void;
  onCommand: (id: string, type: string, payload?: unknown) => void;
}

export function RemoteDesktopModal({ deviceId, hostname, onClose, onCommand }: Props) {
  const [streaming, setStreaming] = useState(false);
  const [frameData, setFrameData] = useState<string | null>(null);
  const [error, setError] = useState("");
  const imgRef = useRef<HTMLImageElement>(null);

  // Poll for frames when streaming
  useEffect(() => {
    if (!streaming) return;
    
    let active = true;
    const fetchFrame = async () => {
      try {
        const res = await sentinelFetch(`/devices/${deviceId}/stream`) as { frame?: string };
        if (active && res.frame) {
          setFrameData(res.frame);
          setError("");
        }
      } catch (e: unknown) {
        if (e instanceof Error && e.message !== "No active stream") {
          console.debug("Frame fetch error:", e);
        }
      }
    };

    const interval = setInterval(fetchFrame, 1000); // 1 FPS poll to match backend logic
    fetchFrame();

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [streaming, deviceId]);

  const startStream = () => {
    onCommand(deviceId, "start_stream");
    setStreaming(true);
    setFrameData(null);
    setError("");
    toast.success("Requested stream start. Waiting for agent...");
  };

  const stopStream = () => {
    onCommand(deviceId, "stop_stream");
    setStreaming(false);
    toast.info("Stream stopped");
  };

  // ════════════════════════════════════════════════════════
  // INTERACTIVE EVENT HANDLERS
  // ════════════════════════════════════════════════════════
  const sendInputEvent = (event: Record<string, unknown>) => {
    if (!streaming) return;
    // We bypass the standard command wrapper so it goes straight to the input endpoint
    sentinelFetch(`/devices/${deviceId}/input`, {
      method: "POST",
      body: JSON.stringify({ events: [event] })
    }).catch(console.error);
  };

  const handleMouseEvent = (e: React.MouseEvent, type: string) => {
    if (!imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    
    // Calculate percentage relative to the displayed image
    const xPct = (e.clientX - rect.left) / rect.width;
    const yPct = (e.clientY - rect.top) / rect.height;

    // Send the percentage coordinates to the backend
    sendInputEvent({
      type,
      x: Math.max(0, Math.min(1, xPct)),
      y: Math.max(0, Math.min(1, yPct)),
      button: e.button === 2 ? "right" : "left"
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Prevent default browser scrolling etc when interacting
    e.preventDefault();
    
    // Map browser keys to pyautogui keys if necessary
    let key = e.key.toLowerCase();
    if (key === " ") key = "space";
    if (key === "arrowup") key = "up";
    if (key === "arrowdown") key = "down";
    if (key === "arrowleft") key = "left";
    if (key === "arrowright") key = "right";

    if (key.length === 1) {
      sendInputEvent({ type: "typewrite", text: e.key });
    } else {
      sendInputEvent({ type: "keypress", key });
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-2xl flex flex-col w-full max-w-6xl max-h-full"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/10 p-1.5 rounded text-emerald-400">
              <MousePointer2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-200">Interactive Remote Desktop</h3>
              <p className="text-[10px] text-slate-500 font-mono">Target: {hostname}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            {streaming ? (
              <button onClick={stopStream} className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded text-xs font-bold transition-colors">
                <Square className="w-3.5 h-3.5" /> STOP
              </button>
            ) : (
              <button onClick={startStream} className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-white rounded text-xs font-bold transition-colors">
                <Play className="w-3.5 h-3.5" /> CONNECT
              </button>
            )}
            
            <button onClick={() => { stopStream(); onClose(); }} className="p-1.5 text-slate-400 hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewer */}
        <div 
          className="relative flex-1 bg-black min-h-[400px] flex items-center justify-center overflow-hidden focus:outline-none"
          tabIndex={0}
          onKeyDown={handleKeyDown}
        >
          {!streaming && !frameData && (
            <div className="text-slate-600 flex flex-col items-center gap-3">
              <Play className="w-12 h-12 opacity-50" />
              <p className="text-sm font-medium">Click CONNECT to start session</p>
            </div>
          )}

          {streaming && !frameData && !error && (
            <div className="text-emerald-500 flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin" />
              <p className="text-sm font-medium">Negotiating stream with agent...</p>
            </div>
          )}

          {frameData && (
            <img 
              ref={imgRef}
              src={frameData} 
              alt="Remote Screen"
              className={cn(
                "max-w-full max-h-full object-contain select-none transition-opacity duration-200",
                streaming ? "opacity-100" : "opacity-50 grayscale"
              )}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()} // Allow right-click events
              onMouseDown={(e) => handleMouseEvent(e, "mousedown")}
              onMouseUp={(e) => handleMouseEvent(e, "mouseup")}
              onClick={(e) => handleMouseEvent(e, "click")}
              // Optional: To avoid spamming the backend, we don't bind onMouseMove by default unless requested
              // onMouseMove={(e) => handleMouseEvent(e, "mousemove")}
            />
          )}

          {/* Interactive Overlay Indicator */}
          {streaming && frameData && (
            <div className="absolute bottom-4 right-4 bg-emerald-500 text-white text-[10px] font-bold px-2 py-1 rounded shadow pointer-events-none flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" />
              LIVE & INTERACTIVE
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
