import { useLocalStorage } from "@vueuse/core";

/**
 * The admin token, kept on this device until "Lock" clears it. Read at once:
 * /admin renders on the client only, so there is no hydration to match.
 */
export const useAdminToken = () => useLocalStorage("colorize:admin-token", "");

interface AdminFetchOptions {
  method?: "GET" | "PATCH" | "DELETE";
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
}

/** $fetch for /api/admin routes, sending the stored token */
export const useAdminApi = () => {
  const token = useAdminToken();
  return <T>(url: string, options: AdminFetchOptions = {}) =>
    $fetch<T>(url, {
      ...options,
      headers: { Authorization: `Bearer ${token.value}` },
    });
};

/** HTTP status of a failed $fetch, if it has one */
export const errorStatus = (error: unknown) =>
  (error as { statusCode?: number } | null)?.statusCode;
