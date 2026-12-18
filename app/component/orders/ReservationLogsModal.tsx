"use client";
import { useEffect, useState, useRef } from "react";
import { parseTiming, exportTimings, stages, type Timing } from "@/app/lib/timings";
import { X, Terminal, Download } from "lucide-react";
import { Button } from "../ui/Button";
import { readLogStream } from "@/app/lib/log-stream";
import { baseUrl } from "@/app/utils/config";
interface Props {
  reservationId: number;
  token: string;
  onClose: () => void;
}
export function ReservationLogsModal({ reservationId, token, onClose }: Props) {
  const [logs, setLogs] = useState<string[]>([]);
  const [timings, setTimings] = useState<Timing[]>([]);
  const latest = timings.at(-1);
  const download = () => {
    const blob = new Blob([exportTimings(timings)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "reservation-timings.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [isConnected, setIsConnected] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const append = (message: string) => {
      if (!controller.signal.aborted)
        setLogs((previous) => [...previous, message].slice(-1000));
    };
    async function connect() {
      try {
        const response = await fetch(
          `${baseUrl}/core/reservations/${reservationId}/logs`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "text/event-stream",
            },
            cache: "no-store",
            signal: controller.signal,
          },
        );
        if (!response.ok || !response.body) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "نشست ورود منقضی شده است؛ دوباره وارد شوید."
              : `دریافت لاگ ناموفق بود (${response.status}).`,
          );
        }
        if (controller.signal.aborted) return;
        setIsConnected(true);
        append("--- اتصال برقرار شد ---");
        await readLogStream(response.body, (event) => {
          if (event.timing && !controller.signal.aborted) {
            const row = parseTiming(event.timing);
            if (row) setTimings((previous) => [...previous, row].slice(-150));
          }
          if (event.log) append(event.log);
        });
      } catch (error) {
        if (!controller.signal.aborted)
          append(error instanceof Error ? error.message : "اتصال لاگ قطع شد.");
      } finally {
        if (!controller.signal.aborted) setIsConnected(false);
      }
    }
    void connect();
    return () => controller.abort();
  }, [reservationId, token]);
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl rounded-xl border border-amber-500/20 bg-[#0f0d0a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-amber-50">
            <Terminal className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-bold">لاگ‌های رزرو #{reservationId}</h2>
            <span
              className={`h-2 w-2 rounded-full ${isConnected ? "bg-emerald-500" : "bg-rose-500"}`}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            aria-label="بستن لاگ"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/10 px-4 py-3 text-xs">
          <div className="text-amber-100" role="status">
            {latest ? stages[latest.stage] : "در انتظار اولین زمان ثبت‌شده"}
            {latest?.stage.endsWith("_ms") && (
              <span className="mr-2 tabular-nums text-amber-300">
                {latest.elapsed_ms.toLocaleString("fa-IR")} میلی‌ثانیه
              </span>
            )}
          </div>
          <button type="button" onClick={download} disabled={!timings.length}
            className="inline-flex items-center gap-2 rounded-md border border-amber-400/30 px-3 py-2 text-amber-200 hover:bg-amber-500/10 disabled:opacity-40">
            <Download className="h-4 w-4" />
            دریافت گزارش زمان‌ها
          </button>
        </div>
        <div
          ref={logContainerRef}
          className="h-[min(60dvh,600px)] overflow-y-auto bg-black p-4 font-mono text-xs text-emerald-300"
          dir="ltr"
        >
          {logs.map((log, index) => (
            <div
              key={index}
              className="whitespace-pre-wrap break-all border-b border-emerald-900/30 py-0.5"
            >
              {log}
            </div>
          ))}
          {logs.length === 0 && (
            <div className="text-amber-100/30 text-center pt-10">
              در انتظار لاگ‌ها...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
