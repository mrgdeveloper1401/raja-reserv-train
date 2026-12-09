import axios from "axios";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import gregorian from "react-date-object/calendars/gregorian";
import gregorian_en from "react-date-object/locales/gregorian_en";
import { DateObject } from "react-multi-date-picker";
export const baseUrl = process.env.NEXT_PUBLIC_BASE_API_URL || "http://localhost:8000/api/v1";
export const prodNextUrl = process.env.NEXT_PUBLIC_URL || "http://localhost:3000";
export const api = axios.create({
    baseURL: baseUrl,
    headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
    },
});
export const toEnglishDigits = (str: string) => {
    const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
    const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
    return str.replace(/[۰-۹٠-٩]/g, (d) => {
        const index = persianDigits.indexOf(d);
        if (index > -1)
            return index.toString();
        return arabicDigits.indexOf(d).toString();
    });
};
export const convertIntoDate = (d: string) => {
    const date = new DateObject({
        date: d,
        calendar: gregorian,
        locale: gregorian_en,
    });
    return date.convert(persian, persian_fa);
};
export function formatTomanFa(value: string) {
    const digits = toEnglishDigits(value).replace(/\D/g, "");
    if (!digits)
        return "";
    return Number(digits).toLocaleString("fa-IR");
}
