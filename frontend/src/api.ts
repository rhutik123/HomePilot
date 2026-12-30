import { QueryClient, useQuery } from "@tanstack/react-query";

type Person = { id: number; name: string };
export const app: {
  home: number;
  homes: Person[];
  members: Person[];
  user: string;
  uid: number;
  csrf: string;
  today: string;
  categories: string[][];
  methods: string[][];
} = JSON.parse(document.getElementById("workspace")!.textContent!);
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export const base = "/preview/data/";
export async function request<T>(
  url: string,
  method = "GET",
  body?: FormData | object,
): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch(url, {
    method,
    headers: {
      "X-CSRFToken": app.csrf,
      "X-HomePilot-Household": String(app.home),
      Accept: "application/json",
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Reload the page to check your session and household.");
  const result = await response.json();
  if (!response.ok)
    throw Error(
      result.detail ||
        Object.values(result).flat().join(" ") ||
        "Request failed",
    );
  return result;
}
export function useData<T>(url: string, interval?: number) {
  return useQuery({
    enabled: !!url,
    queryKey: [app.uid, app.home, url],
    queryFn: () => request<T>(url),
    refetchInterval: interval,
  });
}
export const money = (n: string | number, currency = "INR") =>
  Number(n).toLocaleString("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
export const date = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
export const documentUrl = (id: number) =>
  "/api/v1/bills/documents/" + id + "/download/";
export type Bill = {
  id: number;
  name: string;
  due: string;
  assigned: string;
  category: string;
  balance: string;
  paid: string;
  amount: string;
  currency: string;
  status: string;
};
export async function submit<T>(path: string, form: HTMLFormElement) {
  const data = new FormData(form);
  data.set("home_id", String(app.home));
  const result = await request<T & { message: string }>(
    base + path,
    "POST",
    data,
  );
  await client.invalidateQueries();
  return result;
}
