'use client';
import Link from 'next/link';
import { useEffect } from 'react';

/** The editor itself failed: said in both languages, because the chosen one may be what could not be read. */
export default function EditError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error('[builder]', error);
  }, [error]);
  return (
    <div role="alert" className="card mx-auto my-16 grid max-w-lg gap-4 text-center">
      <p lang="en" dir="ltr">
        The editor could not be opened. Your saved work is safe.
      </p>
      <p lang="ar" dir="rtl">
        تعذّر فتح المحرر. عملك المحفوظ بأمان.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" className="btn" onClick={reset}>
          Try again · حاول مرة أخرى
        </button>
        <Link href="/dashboard" className="btn-ghost">
          My sites · مواقعي
        </Link>
      </div>
    </div>
  );
}
