"use client";
import Link from "next/link";
import { Card } from "../../component/ui/Card";
import { canDelete } from "@/app/lib/timings";
import { StatusBadge } from "../../component/ui/StatusBadge";
import { Button } from "../../component/ui/Button";
import type { RajaAccountOption, Reservation } from "../../types/index.type";
import { useState, useTransition, useRef } from "react";
import { Edit, Loader2, Play, Terminal, Trash2 } from "lucide-react";
import { ReservationLogsModal } from "./ReservationLogsModal";
import { useRouter } from "next/navigation";
import {
  deleteOrder,
  getOrderDetail,
  getRajaAccountOptions,
  startRobot,
} from "@/app/lib/api";
import { OrderEditModal } from "./OrderEditModal";
import { convertIntoDate } from "@/app/utils/config";
interface Props {
  reservations: Reservation[];
  total: number;
  page: number;
  pageSize: number;
  currentSearch?: string;
  currentDate?: string;
  currentTab?: string;
  token: string;
  stations: {
    Name: string;
  }[];
}
const coupeTypeLabels: Partial<Record<string, string>> = {
  salon: "سالنی",
  four: "چهار ستاره چهار تخته",
  five: "پنج ستاره",
  three: "سه ستاره",
  four_five: "چهار تخته پنج ستاره",
  all: "همه انواع",
};
export function OrdersDataTable({
  reservations,
  total,
  page,
  pageSize,
  currentSearch = "",
  currentDate = "",
  currentTab = "all",
  token,
  stations,
}: Props) {
  const startLock = useRef(false);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const [selectedReservation, setSelectedReservation] = useState<number | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();
  const [editingOrder, setEditingOrder] = useState<
    import("@/app/types/index.type").EditOrderType | null
  >(null);
  const [isFetchingOrder, setIsFetchingOrder] = useState<number | null>(null);
  const router = useRouter();
  const [startingId, setStartingId] = useState<number | null>(null);
  const [isStartingAll, setIsStartingAll] = useState(false);
  const [rajaAccountsList, setRajaAccountsList] = useState<RajaAccountOption[]>(
    [],
  );
  const handleStartAll = async () => {
    if (startLock.current) return;
    const eligibleReservations = reservations.filter(
      (r) => r.status === "waiting_start",
    );
    if (eligibleReservations.length === 0) {
      alert("هیچ سفارشی با وضعیت «آماده شروع» برای اجرا وجود ندارد.");
      return;
    }
    const toStart = eligibleReservations.slice(0, 4);
    if (
      !window.confirm(
        `آیا از شروع ربات برای ${toStart.length} سفارش اول مطمئن هستید؟ (حداکثر ۴ سفارش)`,
      )
    ) {
      return;
    }
    startLock.current = true;
    setIsStartingAll(true);
    try {
      const results = await Promise.allSettled(
        toStart.map((r) => startRobot(token, r.id)),
      );
      const failures = results.filter((result) => result.status === "rejected");
      if (failures.length)
        alert(`${failures.length} سفارش شروع نشد؛ وضعیت‌ها به‌روز می‌شوند.`);
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error(error);
      alert(
        (error instanceof Error
          ? error instanceof Error
            ? error.message
            : "خطای ارتباط با سرور"
          : "خطای ارتباط با سرور") || "خطا در شروع برخی از ربات‌ها",
      );
    } finally {
      startLock.current = false;
      setIsStartingAll(false);
    }
  };
  const handleStartRobot = async (orderId: number) => {
    if (startLock.current) return;
    if (!window.confirm("آیا از شروع ربات برای این سفارش مطمئن هستید؟")) {
      return;
    }
    startLock.current = true;
    setStartingId(orderId);
    try {
      await startRobot(token, orderId);
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error(error);
      alert(
        (error instanceof Error
          ? error instanceof Error
            ? error.message
            : "خطای ارتباط با سرور"
          : "خطای ارتباط با سرور") || "خطا در شروع ربات",
      );
    } finally {
      startLock.current = false;
      setStartingId(null);
    }
  };
  const handleEditClick = async (orderId: number) => {
    setIsFetchingOrder(orderId);
    try {
      const [fullOrderData, accounts] = await Promise.all([
        getOrderDetail(token, orderId),
        getRajaAccountOptions(token),
      ]);
      setRajaAccountsList(accounts);
      setEditingOrder(fullOrderData);
    } catch (error) {
      console.error(error);
      alert("خطا در دریافت اطلاعات سفارش یا اکانت‌ها");
    } finally {
      setIsFetchingOrder(null);
    }
  };
  const buildPageUrl = (newPage: number) => {
    const params = new URLSearchParams();
    if (currentTab !== "all") params.set("tab", currentTab);
    if (currentSearch) params.set("search", currentSearch);
    if (currentDate) params.set("date", currentDate);
    params.set("page", newPage.toString());
    return `?${params.toString()}`;
  };
  const handleDelete = async (orderId: number) => {
    if (
      !window.confirm(
        "آیا از حذف این سفارش مطمئن هستید؟ این عمل قابل بازگشت نیست.",
      )
    ) {
      return;
    }
    setDeletingId(orderId);
    try {
      const res = await deleteOrder(orderId, token);

      if (!res.ok) {
        throw new Error("خطا در حذف سفارش");
      }
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error(error);
      alert("مشکلی در حذف سفارش پیش آمد.");
    } finally {
      setDeletingId(null);
    }
  };
  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <button
          onClick={handleStartAll}
          disabled={isStartingAll || startingId !== null || isPending}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-400 transition hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-500/20"
        >
          {isStartingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {isStartingAll ? "در حال شروع..." : "شروع همه (حداکثر ۴)"}
        </button>
      </div>
      <Card padded={false} className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-amber-500/10 bg-[#0f0d0a]/60 text-right text-xs text-amber-100/40">
                <th className="px-4 py-3 font-medium">شناسه</th>
                <th className="px-4 py-3 font-medium">مسیر</th>
                <th className="px-4 py-3 font-medium">تاریخ سفر</th>
                <th className="px-4 py-3 font-medium">شماره قطار</th>
                <th className="px-4 py-3 font-medium">نوع کوپه</th>
                <th className="px-4 py-3 font-medium">وضعیت</th>
                <th className="px-4 py-3 font-medium">حذف سفارش</th>
                <th className="px-4 py-3 font-medium">ویرایش سفارش</th>
                <th className="px-4 py-3 font-medium">شروع ربات</th>
                <th className="px-4 py-3 font-medium">لاگ</th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((r) => (
                <tr
                  key={r.id}
                  className="border-b border-amber-500/5 transition hover:bg-amber-500/5"
                >
                  <td className="px-4 py-4 font-mono text-amber-400">
                    #{r.id}
                  </td>
                  <td className="px-4 py-4 text-amber-50">
                    {r.origin} ← {r.destination}
                  </td>
                  <td className="px-4 py-4 text-amber-100/60" dir="ltr">
                    {r.travel_date
                      ? convertIntoDate(r.travel_date).format("YYYY/MM/DD")
                      : "-"}
                  </td>
                  <td
                    className="px-4 py-4 font-mono text-amber-100/80"
                    dir="ltr"
                  >
                    {r.train_number?.length ? r.train_number.join(", ") : "-"}
                  </td>
                  <td className="px-4 py-4 font-mono text-amber-100/80">
                    {r.coupe_type ? coupeTypeLabels[r.coupe_type] : "-"}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={r.status} />
                    {r.status === "review" && (
                      <p className="mt-1 max-w-56 whitespace-normal text-xs text-orange-200">
                        قبل از شروع مجدد، وضعیت بلیت را در رجا بررسی کنید.
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <button
                      onClick={() => handleDelete(r.id)}
                      disabled={deletingId !== null || isPending || !canDelete(r.status)}
                      className="flex items-center gap-1 text-xs text-rose-500 hover:text-rose-400 disabled:opacity-50 transition"
                      title={canDelete(r.status) ? "حذف سفارش" : "ابتدا وضعیت رزرو را بررسی کنید"}
                    >
                      {deletingId === r.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      حذف
                    </button>
                  </td>
                  <td className="px-4 py-4">
                    <button
                      type="button"
                      onClick={() => handleEditClick(r.id)}
                      disabled={
                        isFetchingOrder === r.id || r.status !== "waiting_start"
                      }
                      className="text-amber-400 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                      title={
                        r.status === "waiting_start"
                          ? "ویرایش سفارش"
                          : "ویرایش فقط پیش از شروع امکان‌پذیر است"
                      }
                      aria-label="ویرایش سفارش"
                    >
                      {isFetchingOrder === r.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Edit className="h-4 w-4" />
                      )}
                    </button>
                  </td>

                  <td className="px-4 py-4">
                    <button
                      onClick={() => handleStartRobot(r.id)}
                      disabled={
                        isStartingAll ||
                        startingId !== null ||
                        isPending ||
                        r.status !== "waiting_start"
                      }
                      className="flex items-center gap-1 text-xs text-emerald-500 hover:text-emerald-400 disabled:opacity-50 transition"
                      title="شروع ربات"
                    >
                      {startingId === r.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      شروع
                    </button>
                  </td>

                  <td className="px-4 py-4">
                    <button
                      onClick={() => setSelectedReservation(r.id)}
                      className="flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300"
                      title="مشاهده لاگ‌ها"
                    >
                      <Terminal className="h-3 w-3" />
                      لاگ
                    </button>
                  </td>
                </tr>
              ))}
              {reservations.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-16 text-center text-amber-100/30"
                  >
                    سفارشی با این فیلترها پیدا نشد
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-amber-500/10 px-4 py-3 text-xs text-amber-100/50">
            <span>
              صفحه {page} از {totalPages} (کل {total} آیتم)
            </span>
            <div className="flex items-center gap-1">
              {page > 1 ? (
                <Link href={buildPageUrl(page - 1)}>
                  <Button size="sm" variant="outline">
                    قبلی
                  </Button>
                </Link>
              ) : (
                <Button size="sm" variant="outline" disabled>
                  قبلی
                </Button>
              )}

              {Array.from({ length: totalPages }).map((_, i) => {
                const p = i + 1;
                if (
                  totalPages > 7 &&
                  Math.abs(p - page) > 2 &&
                  p !== 1 &&
                  p !== totalPages
                ) {
                  if (p === 2 || p === totalPages - 1) {
                    return (
                      <span key={p} className="px-1">
                        ...
                      </span>
                    );
                  }
                  return null;
                }
                return (
                  <Link key={p} href={buildPageUrl(p)}>
                    <button
                      className={`h-8 w-8 rounded-lg text-xs font-medium transition ${
                        p === page
                          ? "bg-amber-500/20 text-amber-100 border border-amber-500/30"
                          : "text-amber-100/50 hover:bg-amber-500/10"
                      }`}
                    >
                      {p}
                    </button>
                  </Link>
                );
              })}

              {page < totalPages ? (
                <Link href={buildPageUrl(page + 1)}>
                  <Button size="sm" variant="outline">
                    بعدی
                  </Button>
                </Link>
              ) : (
                <Button size="sm" variant="outline" disabled>
                  بعدی
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>

      {selectedReservation && (
        <ReservationLogsModal
          key={selectedReservation}
          reservationId={selectedReservation}
          token={token}
          onClose={() => {
            setSelectedReservation(null);
            startTransition(() => router.refresh());
          }}
        />
      )}

      {editingOrder && (
        <OrderEditModal
          order={editingOrder}
          token={token}
          stations={stations}
          onClose={() => setEditingOrder(null)}
          rajaAccounts={rajaAccountsList}
          onRefresh={() => {
            setEditingOrder(null);
            startTransition(() => router.refresh());
          }}
        />
      )}
    </>
  );
}
