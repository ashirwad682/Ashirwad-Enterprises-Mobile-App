import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

// Prevent the browser from restoring scroll position after a page refresh.
if (typeof window !== 'undefined') {
  window.history.scrollRestoration = 'manual';
}

export default function ScrollToTop() {
  const location = useLocation();

  useEffect(() => {
    const resetScroll = () => {
      try {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      } catch (_) {
        window.scrollTo(0, 0);
      }
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
      
      const scrollContainers = document.querySelectorAll('main, [data-scroll-container], #root, .dashboard-container, .app-container');
      scrollContainers.forEach(el => {
        if (el) el.scrollTop = 0;
      });
    };

    // Immediate execution
    resetScroll();

    // Secondary reset on next animation frame
    const rafId = requestAnimationFrame(resetScroll);

    // Multi-stage timeout fallbacks to account for React Suspense / lazy components / mobile layout rendering
    const t1 = setTimeout(resetScroll, 20);
    const t2 = setTimeout(resetScroll, 80);
    const t3 = setTimeout(resetScroll, 180);

    // Synchronize global root and body theme classes for seamless dashboard background
    const isDashboard = location.pathname.startsWith('/dashboard') || location.pathname.startsWith('/refund');
    if (isDashboard) {
      document.body?.classList.add('user-dashboard-active');
      document.documentElement?.classList.add('user-dashboard-active');
    } else {
      document.body?.classList.remove('user-dashboard-active');
      document.documentElement?.classList.remove('user-dashboard-active');
    }

    // Synchronize seamless background for corporate & support pages (About, Contact, Support Ticket)
    const isCorporatePage = location.pathname === '/about'
      || location.pathname === '/contact'
      || location.pathname === '/support/ticket'
      || location.pathname.startsWith('/support');
    if (isCorporatePage) {
      document.body?.classList.add('corporate-page-active');
      document.documentElement?.classList.add('corporate-page-active');
    } else {
      document.body?.classList.remove('corporate-page-active');
      document.documentElement?.classList.remove('corporate-page-active');
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [location.pathname, location.search, location.hash, location.key]);

  return null;
}
