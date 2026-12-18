"use client";
import Link from "next/link";
import { Card } from "../../component/ui/Card";
import { canDelete } from "@/app/lib/timings";
import { batchOrders, canStart } from "@/app/lib/order-actions";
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
  orderSearchParams,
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
  const actionLock = useRef(false);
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
  const busy = isStartingAll || startingId !== null || deletingId !== null ||
    isFetchingOrder !== null || editingOrder !== null || isPending;
  const toStart = batchOrders(reservations);
  const handleStartAll = async () => {
    if (actionLock.current || busy || !toStart.length) return;
    if (
      !window.confirm(
        `سفارش‌های ${toStart.map((row) => row.id).join("، ")} از این صفحه شروع شوند؟ برای هر حساب یک سفارش انتخاب شده است.`,
      )
    ) {
      return;
    }
    actionLock.current = true;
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
        (error instanceof Error ? error.message : "خطای ارتباط با سرور") || "خطا در شروع برخی از ربات‌ها",
      );
    } finally {
      actionLock.current = false;
      setIsStartingAll(false);
    }
  };
  const handleStartRobot = async ({ id: orderId, status }: Reservation) => {
    if (actionLock.current || busy || !canStart(status)) return;
    if (!window.confirm(status === "failed"
      ? "وضعیت قبلی را در رجا بررسی کرده‌اید و از نبود رزرو فعال مطمئن هستید؟ سفارش دوباره شروع شود؟"
      : "آیا از شروع ربات برای این سفارش مطمئن هستید؟")) {
      return;
    }
    actionLock.current = true;
    setStartingId(orderId);
    try {
      await startRobot(token, orderId);
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error(error);
      alert(
        (error instanceof Error ? error.message : "خطای ارتباط با سرور") || "خطا در شروع ربات",
      );
    } finally {
      actionLock.current = false;
      setStartingId(null);
    }
  };
  const handleEditClick = async (orderId: number) => {
    if (actionLock.current || busy) return;
    actionLock.current = true;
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
      actionLock.current = false;
      setIsFetchingOrder(null);
    }
  };
  const buildPageUrl = (page: number) => {
    const params = orderSearchParams({
      tab: currentTab,
      search: currentSearch,
      date: currentDate,
      page,
    });
    return `?${params.toString()}`;
  };
  const handleDelete = async (orderId: number) => {
    if (actionLock.current || busy) return;
    if (
      !window.confirm(
        "آیا از حذف این سفارش مطمئن هستید؟ این عمل قابل بازگشت نیست.",
      )
    ) {
      return;
    }
    actionLock.current = true;
    setDeletingId(orderId);
    try {
      const res = await deleteOrder(orderId, token);

      if (!res.ok) {
        const result = await res.json().catch(() => null);
        throw new Error(res.status === 409 && typeof result?.detail === "string"
          ? result.detail
          : "خطا در حذف سفارش");
      }
      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error(error);
      alert(error instanceof Error ? error.message : "مشکلی در حذف سفارش پیش آمد.");
      startTransition(() => router.refresh());
    } finally {
      actionLock.current = false;
      setDeletingId(null);
    }
  };
  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <button
          onClick={handleStartAll}
          disabled={busy || !toStart.length}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-400 transition hover:bg-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed border border-emerald-500/20"
        >
          {isStartingAll ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {isStartingAll ? "در حال شروع..." : "شروع گروهی (حداکثر ۴ حساب)"}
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
                      disabled={busy || !canDelete(r.status)}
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
                        busy || r.status !== "waiting_start"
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
                      onClick={() => handleStartRobot(r)}
                      disabled={
                        busy || !canStart(r.status)
                      }
                      className="flex items-center gap-1 text-xs text-emerald-500 hover:text-emerald-400 disabled:opacity-50 transition"
                      title="شروع ربات"
                    >
                      {startingId === r.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                      {r.status === "failed" ? "شروع مجدد" : "شروع"}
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
