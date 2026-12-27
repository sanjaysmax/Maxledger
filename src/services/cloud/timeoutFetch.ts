/**
 * fetch with a time limit, so a stuck connection or an overloaded server ends
 * in an error the screens can show, not a spinner that never stops. The limit
 * is generous because a large ledger on a slow phone network takes a while.
 */
export const REQUEST_TIMEOUT_MS = 120_000;

export const timeoutFetch: typeof fetch = async (input, init) => {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const caller = init?.signal;

  if (caller?.aborted) stop();
  else caller?.addEventListener("abort", stop, { once: true });

  const timer = setTimeout(stop, REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });

    // Read the body inside the limit too: it can stall after the headers.
    const body = await response.arrayBuffer();

    return new Response([101, 204, 205, 304].includes(response.status) ? null : body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers
    });
  } finally {
    clearTimeout(timer);
    caller?.removeEventListener("abort", stop);
  }
};
