import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';

type Params = Record<string, string | number | boolean>;
type Gtag = (...args: unknown[]) => void;

const GA_ID = import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined;
const isProd = import.meta.env.PROD;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: Gtag;
  }
}

if (isProd) {
  // First-party, cookieless page analytics on Vercel (needs Web Analytics enabled for the project).
  inject({ mode: 'production' });
  injectSpeedInsights();
}

if (GA_ID && /^G-[A-Z0-9]+$/.test(GA_ID)) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  // Consent Mode v2: no ad storage anywhere; analytics cookies off by default in the EEA/UK/CH,
  // where GA then sends cookieless pings only.
  const optIn = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH'];
  window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
  window.gtag('consent', 'default', { analytics_storage: 'denied', region: optIn });
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(s);
}

/** Sends a GA4 event when GA is configured; a no-op otherwise. */
export function track(name: string, params: Params = {}) {
  window.gtag?.('event', name, params);
}
