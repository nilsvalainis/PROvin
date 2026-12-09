import { CLIENT_FETCH_LONG_TIMEOUT_MS, clientFetchWithTimeout } from "@/lib/client-fetch-timeout";

/** OrderDetailWorkspace automātika / AI fallback / scrape - ar termiņu, lai busy finally atbrīvotos. */
export async function adminOrderAutomationFetch(
  input: RequestInfo | URL,
  init?: Omit<RequestInit, "signal">,
): Promise<Response> {
  const result = await clientFetchWithTimeout(input, {
    credentials: "include",
    ...init,
    timeoutMs: CLIENT_FETCH_LONG_TIMEOUT_MS,
  });
  if (!result.ok) {
    throw new TypeError(result.kind === "timeout" ? "timeout" : "Failed to fetch");
  }
  return result.response;
}