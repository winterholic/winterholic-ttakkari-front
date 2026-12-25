// A single GET/HEAD retry only for Playwright's ECONNRESET transport error.
export async function fulfillSafeAreaRoute(route, inset, failures) {
  const request = route.request();
  const url = request.url();
  try {
    const res = await route.fetch({ maxRetries: ['GET', 'HEAD'].includes(request.method()) ? 1 : 0 });
    const type = res.headers()['content-type'] ?? '';
    if (!/css|javascript/.test(type)) return await route.fulfill({ response: res });
    const text = (await res.text())
      .replaceAll('env(safe-area-inset-top)', `${inset.top}px`).replaceAll('env(safe-area-inset-bottom)', `${inset.bottom}px`)
      .replaceAll('env(safe-area-inset-left)', '0px').replaceAll('env(safe-area-inset-right)', '0px');
    return await route.fulfill({ response: res, body: text });
  } catch (error) {
    const failure = { url, error: String(error.message ?? error).split('\n')[0] };
    failures.push(failure);
    // An already cancelled navigation may reject abort, too. Retain both
    // errors in evidence rather than allowing an unhandled route rejection.
    try { await route.abort('failed'); }
    catch (abortError) { failure.abortError = String(abortError.message ?? abortError).split('\n')[0]; }
  }
}
