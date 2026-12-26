import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
export type Item = {
  id: string;
  name: string;
  bytes: number;
  folder?: boolean;
  favorite?: boolean;
  parent?: string | null;
  mime?: string;
  modified: string;
  created: string;
  trashed?: string;
  sender?: string;
  duplicate?: boolean;
};
export type Workspace = {
  user: { id: string; email: string; name: string; quota: number };
  items: Item[];
  inbox: Item[];
  events: { action: string; label: string; request_id: string; at: string }[];
  shares: { id: string; item: string; expires: string; email?: string }[];
};
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
export const api = axios.create({
  baseURL: "/api",
  headers: { "X-Mini-Drive": "1" },
});
export const refresh = () =>
  client.invalidateQueries({ queryKey: ["workspace"] });
export const bytes = (n: number) =>
  n >= 1048576
    ? +(n / 1048576).toFixed(2) + " MB"
    : n >= 1024
      ? +(n / 1024).toFixed(1) + " KB"
      : n + " B";
export const date = (v: string) =>
  new Date(v).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const download = (item: Item) => "/api/items/" + item.id + "/download";
export function problem(e: unknown) {
  if (axios.isAxiosError(e)) {
    if (e.response?.status === 401 && !e.config?.url?.startsWith("/auth/"))
      client.setQueryData(["workspace"], null);
    return (
      e.response?.data?.message || "Cannot reach Mini Drive. Please retry."
    );
  }
  return e instanceof Error ? e.message : "Please try again";
}
