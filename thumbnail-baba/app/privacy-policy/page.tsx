'use client';

import { ShieldCheck } from 'lucide-react';
import PageShell from '@/components/layout/PageShell';

export default function PrivacyPolicyPage() {
  return (
    <PageShell title="Privacy Policy" subtitle="Last updated: November 2025" icon={ShieldCheck} maxWidth="narrow">
      <div className="bg-white rounded-2xl p-6 sm:p-10 shadow-sm prose prose-gray max-w-none">
        <h2 className="font-bold text-gray-900">What we collect</h2>
        <p className="text-gray-700">We collect your phone number for authentication, your designs and downloads to provide the service, and basic analytics to improve the app. We do not sell personal data to third parties.</p>

        <h2 className="font-bold text-gray-900 mt-6">How we use your data</h2>
        <ul className="text-gray-700 list-disc pl-6 space-y-1">
          <li>Authenticate you and keep your account secure</li>
          <li>Store your designs, templates, and downloads</li>
          <li>Send transactional updates (e.g., download receipts, billing)</li>
          <li>Improve our products through aggregated, anonymized analytics</li>
        </ul>

        <h2 className="font-bold text-gray-900 mt-6">Cookies</h2>
        <p className="text-gray-700">We use essential cookies for authentication and session management. We do not use third-party advertising cookies.</p>

        <h2 className="font-bold text-gray-900 mt-6">Data security</h2>
        <p className="text-gray-700">Data is stored on Google Firebase with industry-standard encryption in transit and at rest.</p>

        <h2 className="font-bold text-gray-900 mt-6">Your rights</h2>
        <p className="text-gray-700">You can export, modify, or delete your data anytime. Contact <a className="text-indigo-600" href="mailto:privacy@thumbnailbaba.in">privacy@thumbnailbaba.in</a> for requests.</p>

        <h2 className="font-bold text-gray-900 mt-6">Updates to this policy</h2>
        <p className="text-gray-700">We may update this policy. Material changes will be notified via in-app notification and email.</p>
      </div>
    </PageShell>
  );
}