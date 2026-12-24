import { useCallback, useSyncExternalStore } from 'react';

/** true khi màn hình khớp media query; dùng khi phải render khác nhau (không chỉ ẩn bằng CSS) */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}
