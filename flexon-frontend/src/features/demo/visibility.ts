/**
 * D-27: where the Demo dock's button goes. Only on the mock adapter, and only while its demo helper is there
 * (the same check as the login code helper: `auth.demoCodeHint`). On the referee's scorer it sits in the header,
 * clear of the tap zones; everywhere else it floats bottom-left.
 */
export type DockPlacement = 'float' | 'header' | 'none';

export function dockPlacement({
  adapter,
  hasDemoHelper,
  pathname,
}: {
  adapter: string;
  hasDemoHelper: boolean;
  pathname: string;
}): DockPlacement {
  if (adapter !== 'mock' || !hasDemoHelper) return 'none';
  // The venue board is a TV on the wall: no controls of any kind (NEW-019).
  if (/^\/organiser\/board\/?$/.test(pathname)) return 'none';
  return /^\/ref\/court\/[^/]+\/?$/.test(pathname) ? 'header' : 'float';
}
