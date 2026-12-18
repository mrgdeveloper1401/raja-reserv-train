export interface LogEvent {
    log?: string;
    timing?: string;
    done?: boolean;
}
export async function readLogStream(body: ReadableStream<Uint8Array>, onEvent: (event: LogEvent) => void) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
        while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value, { stream: !done });
            buffer = buffer.replace(/\r\n/g, "\n");
            let end: number;
            while ((end = buffer.indexOf("\n\n")) !== -1) {
                if (end > 1_000_000)
                    throw new Error("پاسخ سرویس لاگ نامعتبر است.");
                const frame = buffer.slice(0, end);
                buffer = buffer.slice(end + 2);
                const data = frame.split("\n").filter((line) => line.startsWith("data:"))
                    .map((line) => line.slice(5).trimStart()).join("\n");
                if (!data)
                    continue;
                const event = JSON.parse(data);
                if (!event || typeof event !== "object" || Array.isArray(event) ||
                    ("log" in event && typeof event.log !== "string") ||
                    ("timing" in event && typeof event.timing !== "string") ||
                    ("done" in event && typeof event.done !== "boolean") ||
                    (!("log" in event) && !("timing" in event) && event.done !== true)) {
                    throw new Error("پاسخ سرویس لاگ نامعتبر است.");
                }
                onEvent(event);
                if (event.done)
                    return;
            }
            if (buffer.length > 1000000)
                throw new Error("پاسخ سرویس لاگ نامعتبر است.");
            if (done) {
                if (buffer.trim())
                    throw new Error("پاسخ سرویس لاگ ناقص دریافت شد.");
                throw new Error("ارتباط لاگ پیش از پایان قطع شد. برای ادامه پنجره را دوباره باز کنید.");
            }
        }
    }
    finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
}
