import type { ReactNode } from 'react';

export function SectionHeading({
  id,
  title,
  text,
  action,
}: {
  id: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h2 id={id} className="text-2xl font-semibold text-balance md:text-3xl">
          {title}
        </h2>
        {text ? <p className="mt-3 text-muted">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}
