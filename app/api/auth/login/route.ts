import { baseUrl } from "@/app/utils/config";
import { NextRequest, NextResponse } from "next/server";
export async function POST(request: NextRequest) {
    const body = await request.json().catch(() => null);
    if (!body || typeof body.phone !== "string" || typeof body.password !== "string" || !body.phone || !body.password) {
        return NextResponse.json({ detail: "شماره همراه و رمز عبور الزامی است." }, { status: 400 });
    }
    try {
        const apiResponse = await fetch(`${baseUrl}/auth/login`, {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                phone: body.phone,
                password: body.password,
            }),
            cache: "no-store",
            signal: AbortSignal.timeout(15000),
        });
        const result = await apiResponse.json().catch(() => null);
        if (!apiResponse.ok) {
            return NextResponse.json(result ?? { detail: "ورود ناموفق بود." }, {
                status: apiResponse.status,
            });
        }
        const accessToken = result?.token?.access_token;
        const refreshToken = result?.token?.refresh_token;
        const accessExpires = new Date(result?.token?.access_token_expire_datetime);
        const refreshExpires = new Date(result?.token?.refresh_token_expire_datetime);
        if (typeof accessToken !== "string" || !accessToken || typeof refreshToken !== "string" || !refreshToken ||
            !Number.isFinite(accessExpires.getTime()) || !Number.isFinite(refreshExpires.getTime()) ||
            accessExpires.getTime() <= Date.now() || refreshExpires.getTime() <= Date.now()) {
            return NextResponse.json({ detail: "توکن در پاسخ سرور وجود ندارد." }, { status: 502 });
        }
        const response = NextResponse.json({
            user: result.user,
        }, { status: 200 });
        response.cookies.set("access_token", accessToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            expires: accessExpires,
        });
        response.cookies.set("refresh_token", refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            expires: refreshExpires,
        });
        return response;
    }
    catch {
        return NextResponse.json({ detail: "ارتباط با سرویس ورود برقرار نشد؛ دوباره تلاش کنید." }, { status: 503 });
    }
}
