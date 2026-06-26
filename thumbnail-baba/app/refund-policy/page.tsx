'use client';

import { CreditCard } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function RefundPolicyPage() {
  return (
    <PageShell title="Refund Policy" subtitle="Last updated: November 2025" icon={CreditCard} maxWidth="narrow">
      <div className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm prose prose-gray max-w-none">
        <h2 className="font-bold text-gray-900">Credit purchases</h2>
        <p className="text-gray-700">Credit packs are non-refundable once purchased, since they're a digital good that can be used immediately. If you experienced a billing error or duplicate charge, contact <a className="text-indigo-600" href="mailto:billing@thumbnailbaba.in">billing@thumbnailbaba.in</a> within 7 days and we'll investigate.</p>

        <h2 className="font-bold text-gray-900 mt-6">Pro subscriptions</h2>
        <p className="text-gray-700">Subscriptions can be canceled anytime — you'll retain Pro access until the end of your current billing cycle. No partial refunds for unused time. If you cancel within 24 hours of your first purchase, we'll refund the full amount.</p>

        <h2 className="font-bold text-gray-900 mt-6">How to request a refund</h2>
        <ol className="text-gray-700 list-decimal pl-6 space-y-1">
          <li>Email <a className="text-indigo-600" href="mailto:billing@thumbnailbaba.in">billing@thumbnailbaba.in</a> with your registered phone number</li>
          <li>Include the transaction ID and reason for the refund</li>
          <li>We'll respond within 2 business days</li>
          <li>Approved refunds are processed within 5–7 business days to the original payment method</li>
        </ol>

        <h2 className="font-bold text-gray-900 mt-6">Disputes</h2>
        <p className="text-gray-700">For disputed transactions, please contact us first before initiating a chargeback. We're committed to fair resolution.</p>
      </div>
    </PageShell>
  );
}