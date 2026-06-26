'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/stores/authStore';

export function withAuth<T extends object>(Component: React.ComponentType<T>) {
  return function ProtectedPage(props: T) {
    const { user, loading } = useAuthStore();
    const router = useRouter();

    useEffect(() => {
      if (!loading && !user) router.replace('/');
    }, [user, loading, router]);

    if (loading || !user) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <svg className="animate-spin h-8 w-8 text-indigo-600" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
            <p className="text-gray-400 text-sm">Loading...</p>
          </div>
        </div>
      );
    }
    return <Component {...props} />;
  };
}

export function withAdmin<T extends object>(Component: React.ComponentType<T>) {
  return function AdminPage(props: T) {
    const { user, loading } = useAuthStore();
    const router = useRouter();

    useEffect(() => {
      if (!loading) {
        if (!user) router.replace('/');
        else if (user.role !== 'admin') router.replace('/');
      }
    }, [user, loading, router]);

    if (loading || !user) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <svg className="animate-spin h-8 w-8 text-indigo-600" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
            <p className="text-gray-400 text-sm">Checking permissions...</p>
          </div>
        </div>
      );
    }

    if (user.role !== 'admin') {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
          <div className="text-center max-w-md">
            <div className="text-6xl mb-4">🔒</div>
            <h2 className="text-gray-900 font-bold text-2xl mb-2">Access Denied</h2>
            <p className="text-gray-500 text-sm">You don&apos;t have permission to view this page. This area is restricted to administrators only.</p>
          </div>
        </div>
      );
    }
    return <Component {...props} />;
  };
}
