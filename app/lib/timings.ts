export const stages = {
  login_complete: "ورود به حساب",
  get_information: "دریافت اطلاعات حساب",
  storage_ready: "آماده‌سازی نشست",
  session_ready: "نشست آماده شد",
  search_ready: "صفحهٔ جست‌وجو آماده شد",
  search_gate_ms: "انتظار برای نوبت جست‌وجو",
  browser_result_ms: "خواندن اولین پاسخ صفحه",
  search_response_ms: "دریافت موجودی",
  search_empty: "فهرست قطارها خالی است",
  search_empty_ms: "مدت انتظار پس از فهرست خالی",
  search_retry: "اختلال موقت، تلاش مجدد برای دریافت اطلاعات",
  release_wait: "بررسی بعدی در ساعت اعلام‌شدهٔ آزاد شدن ظرفیت",
  release_probe_ms: "فاصلهٔ ساعت اعلام‌شده تا اولین بررسی موجودی",
  return_unavailable: "قطار برگشت مطابق سفارش در فهرست نیست",
  return_selection: "بررسی قطارهای برگشت",
  return_button_click_ms: "انتخاب قطار برگشت",
  return_confirm_click_ms: "ادامه خرید برای برگشت",
  filter_ms: "بررسی شرایط سفر",
  reservation_reload_ms: "بارگذاری مجدد",
  button_not_ready_ms: "انتظار برای دکمه",
  reservation_button_ready_ms: "آماده شدن دکمه",
  reservation_button_click_ms: "انتخاب قطار",
  reservation_confirm_click_ms: "ادامه خرید",
  match_to_lock_request_ms: "یافتن قطار تا ارسال درخواست قفل",
  lock_response_ms: "انتظار برای پاسخ قفل",
  match_to_reservation_ms: "یافتن قطار تا ورود به صفحه مسافر",
  capacity_rejected_ms: "ظرفیت کافی نبود",
  card_unavailable_ms: "گزینهٔ رزرو در صفحه موجود نبود",
  reservation_uncertain_ms: "نتیجه نامشخص است",
  search_error_ms: "اختلال در جست‌وجو",
  rate_limited: "توقف موقت به دلیل محدودیت درخواست",
  status_monitoring: "در حال رصد",
  status_match_train: "قطار پیدا شد",
  status_captcha: "منتظر تکمیل اطلاعات و پرداخت",
  status_review: "نیاز به بررسی دستی در رجا",
  review_window_open: "مرورگر برای بررسی دستی باز است. پیش از هر اقدام وضعیت رزرو را کنترل کنید.",
  review_window_closed: "مهلت بررسی پایان یافت یا پنجره بسته شد. وضعیت رزرو را در رجا بررسی کنید.",
  status_failed: "اجرا متوقف شد",
  status_redirect_gateway: "هدایت به درگاه",
  reservation_open: "فرم مسافران باز شد",
  passengers_filled: "اطلاعات وارد شد",
  waiting_for_operator: "منتظر اپراتور",
} as const;

export type Stage = keyof typeof stages;
export type Timing = { stage: Stage; elapsed_ms: number };

export function parseTiming(line: string): Timing | null {
  const match = /^stage=([a-z_]{2,50}) elapsed_ms=(\d{1,9}(?:\.\d)?)$/.exec(line);
  if (!match || !Object.hasOwn(stages, match[1])) return null;
  return { stage: match[1] as Stage, elapsed_ms: Number(match[2]) };
}

export function exportTimings(rows: Timing[]) {
  return JSON.stringify({
    version: 1,
    timings: rows
      .filter(({ stage, elapsed_ms }) =>
        typeof stage === "string" && Object.hasOwn(stages, stage) &&
        Number.isFinite(elapsed_ms) && elapsed_ms >= 0 && elapsed_ms < 1_000_000_000)
      .slice(-150)
      .map(({ stage, elapsed_ms }) => ({ stage, elapsed_ms })),
  }, null, 2);
}

export function canDelete(status: string) {
  return ["waiting_start", "pending", "monitoring", "failed", "cancelled"].includes(status);
}
