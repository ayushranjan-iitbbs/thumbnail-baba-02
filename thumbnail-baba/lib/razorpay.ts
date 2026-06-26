/**
 * Razorpay client-side SDK loader.
 *
 * Razorpay's Checkout is a hosted JS widget that opens an overlay over your site.
 * We lazy-load their script the first time it's needed instead of including it
 * globally in <head>, which avoids slowing down every page.
 */

let loadPromise: Promise<boolean> | null = null;

export function loadRazorpay(): Promise<boolean> {
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<boolean>((resolve) => {
    // Already loaded?
    if (typeof window !== 'undefined' && (window as any).Razorpay) {
      return resolve(true);
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      loadPromise = null; // allow retry
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return loadPromise;
}

/**
 * Razorpay checkout option types — minimal subset of what we use.
 * The full set is at https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/
 */
export interface RazorpayOptions {
  key: string;                    // public Key ID (NEXT_PUBLIC_RAZORPAY_KEY_ID)
  amount: number;                 // in PAISE (₹1 = 100 paise)
  currency: 'INR';
  name: string;                   // merchant name shown on checkout
  description: string;            // line-item label
  order_id: string;               // from /api/razorpay/create-order
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

export interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

/**
 * Opens the Razorpay checkout overlay with the given options.
 * Returns true if the SDK was loaded successfully and the modal was opened.
 */
export async function openRazorpayCheckout(opts: RazorpayOptions): Promise<boolean> {
  const loaded = await loadRazorpay();
  if (!loaded) return false;
  const rzp = new (window as any).Razorpay(opts);
  rzp.open();
  return true;
}