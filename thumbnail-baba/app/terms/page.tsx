'use client';

import { FileCheck } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function TermsPage() {
  return (
    <PageShell title="Terms of Use" subtitle="Last updated: November 2025" icon={FileCheck} maxWidth="narrow">
      <div className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm prose prose-gray max-w-none">
        <h2 className="font-bold text-gray-900">Accepting these terms</h2>
        <p className="text-gray-700">By using Thumbnail BABA, you agree to be bound by these Terms of Use and our Privacy Policy.</p>

        <h2 className="font-bold text-gray-900 mt-6">Your account</h2>
        <p className="text-gray-700">You're responsible for keeping your phone number, password, and account secure. Don't share your account with anyone else.</p>

        <h2 className="font-bold text-gray-900 mt-6">License to your content</h2>
        <p className="text-gray-700">You own your designs and uploaded images. You grant us a license to store, process, and display them inside the product to provide the service.</p>

        <h2 className="font-bold text-gray-900 mt-6">License to our content</h2>
        <p className="text-gray-700">Templates and elements we provide can be used for personal and commercial purposes after download. You may not resell our templates as-is.</p>

        <h2 className="font-bold text-gray-900 mt-6">Prohibited use</h2>
        <ul className="text-gray-700 list-disc pl-6 space-y-1">
          <li>Don't use the service to create illegal, hateful, or misleading content</li>
          <li>Don't scrape, reverse-engineer, or attempt to disrupt the service</li>
          <li>Don't share Pro subscription benefits with other users</li>
        </ul>

        <h2 className="font-bold text-gray-900 mt-6">Payments and credits</h2>
        <p className="text-gray-700">Credits and subscriptions are non-transferable. See our Refund Policy for refund eligibility.</p>

        <h2 className="font-bold text-gray-900 mt-6">Termination</h2>
        <p className="text-gray-700">We may suspend or terminate accounts that violate these terms. You may close your account anytime from settings.</p>

        <h2 className="font-bold text-gray-900 mt-6">Limitation of liability</h2>
        <p className="text-gray-700">The service is provided "as is". We are not liable for indirect damages or loss of data beyond what is required by applicable law.</p>

        <h2 className="font-bold text-gray-900 mt-6">Contact</h2>
        <p className="text-gray-700">Questions? <a className="text-indigo-600" href="mailto:legal@thumbnailbaba.in">legal@thumbnailbaba.in</a></p>
      </div>
    </PageShell>
  );
}