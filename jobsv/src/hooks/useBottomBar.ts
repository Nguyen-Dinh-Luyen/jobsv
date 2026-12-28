import { useCallback } from 'react';

/**
 * Gắn vào thanh dính đáy: ghi chiều cao của thanh vào biến CSS để trang chừa chỗ,
 * các thanh và nút nổi khác xếp lên trên thay vì che nhau.
 * Khi thanh không còn dính đáy (màn hình rộng) thì giá trị là 0.
 */
export function useBottomBar(cssVar: '--compare-h' | '--action-h') {
  return useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      const root = document.documentElement;
      const update = () =>
        root.style.setProperty(cssVar, getComputedStyle(el).position === 'fixed' ? `${el.offsetHeight}px` : '0px');
      const observer = new ResizeObserver(update);
      observer.observe(el);
      window.addEventListener('resize', update);
      update();
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', update);
        root.style.removeProperty(cssVar);
      };
    },
    [cssVar],
  );
}
