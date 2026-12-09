import { NextResponse, type NextRequest } from "next/server";
import { baseUrl } from "./app/utils/config";
export async function proxy(request: NextRequest) {
    if (request.cookies.get("access_token")?.value)
        return NextResponse.next();
    const refresh = request.cookies.get("refresh_token")?.value;
    const login = () => {
        const response = NextResponse.redirect(new URL("/login", request.url));
        response.cookies.delete("access_token");
        response.cookies.delete("refresh_token");
        return response;
    };
    if (!refresh)
        return login();
    try {
        const result = await fetch(`${baseUrl}/auth/refresh`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh_token: refresh }), cache: "no-store",
            signal: AbortSignal.timeout(15000),
        });
        if (!result.ok) {
            if (result.status >= 500 || result.status === 429 || result.status === 408)
                return NextResponse.json({ detail: "سرویس ورود موقتاً در دسترس نیست." }, { status: 503 });
            return login();
        }
        const data = await result.json();
        const expires = new Date(data.access_token_expire_datetime);
        if (!data.access_token || !Number.isFinite(expires.getTime()) || expires.getTime() <= Date.now()) {
            return NextResponse.json({ detail: "پاسخ سرویس ورود نامعتبر است." }, { status: 502 });
        }
        request.cookies.set("access_token", data.access_token);
        const headers = new Headers(request.headers);
        headers.set("cookie", request.cookies.toString());
        const response = NextResponse.next({ request: { headers } });
        response.cookies.set("access_token", data.access_token, {
            httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires,
        });
        return response;
    }
    catch {
        return NextResponse.json({ detail: "ارتباط با سرویس ورود برقرار نشد؛ دوباره تلاش کنید." }, { status: 503 });
    }
}
export const config = { matcher: ["/admin/:path*"] };
