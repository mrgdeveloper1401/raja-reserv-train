"use client";
import { useRouter, useSearchParams } from "next/navigation";
interface Props {
    currentTab: string;
}
export function OrdersTabs({ currentTab }: Props) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const handleTab = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set("tab", tab);
        params.set("page", "1");
        router.push(`?${params.toString()}`);
    };
    const tabs = [
        { key: "all", label: `همه` },
        { key: "active", label: "فعال" },
        { key: "review", label: "نیاز به بررسی" },
        { key: "success", label: "هدایت به درگاه پرداخت" },
        { key: "failed", label: "ناموفق" },
    ];
    return (<div className="flex flex-wrap gap-2">
      {tabs.map((t) => (<button key={t.key} onClick={() => handleTab(t.key)} className={`px-4 py-2 text-sm rounded-lg ${currentTab === t.key
                ? "bg-amber-500/20 text-amber-300"
                : "text-amber-100/60 hover:bg-amber-500/10"}`}>
          {t.label}
        </button>))}
    </div>);
}
