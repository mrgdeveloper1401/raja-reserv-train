"use client";
import { useTransition, type FC } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
interface Props {
    currentSearch?: string;
    currentDate: string;
}
export const OrdersFilterBar: FC<Props> = () => {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    const handleRefresh = () => startTransition(() => router.refresh());
    return (<div className="flex items-center justify-start">
      <button onClick={handleRefresh} disabled={isPending} className="flex items-center gap-2 rounded-lg border border-amber-500/20 px-3 py-2 text-sm text-amber-50 hover:bg-amber-500/10 disabled:opacity-50 transition" title="بروزرسانی لیست">
        <RefreshCw className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`}/>
        {isPending ? "در حال..." : "بروزرسانی"}
      </button>
    </div>);
};
