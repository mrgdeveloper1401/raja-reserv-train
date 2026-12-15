// app/lib/log-stream.ts

export interface LogEvent {
    log?: string;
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
                const frame = buffer.slice(0, end);
                buffer = buffer.slice(end + 2);
                const data = frame.split("\n").filter((line) => line.startsWith("data:"))
                    .map((line) => line.slice(5).trimStart()).join("\n");
                if (!data)
                    continue;
                const event: LogEvent = JSON.parse(data);
                onEvent(event);
                if (event.done)
                    return;
            }
            if (buffer.length > 1000000)
                throw new Error("پاسخ سرویس لاگ نامعتبر است.");
            if (done) {
                if (buffer.trim())
                    throw new Error("پاسخ سرویس لاگ ناقص دریافت شد.");
                return;
            }
        }
    }
    finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
}
