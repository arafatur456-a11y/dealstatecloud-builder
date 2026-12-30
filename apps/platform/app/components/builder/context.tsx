'use client';
import { createContext, useContext } from 'react';
import type { Problem, SiteConfig, SiteContent } from '@dsb/schema';
import type { BT } from '../../../lib/builder-i18n';
import type { Lang } from '../../../lib/i18n';

export interface BuilderEnv {
  siteId: string;
  lang: Lang;
  t: BT;
  config: SiteConfig;
  content: SiteContent;
  problems: Problem[];
  /** Section anchors on the current page, offered as link targets. */
  anchors: string[];
  /** Set in the visual builder's narrow panel: the language of the page being edited, whose texts come first. */
  narrow?: 'en' | 'ar';
  /** Opens the media library (images, or PDF brochures); the chosen file's path is passed to onPick. */
  pickMedia: (onPick: (path: string) => void, kind?: MediaKind) => void;
}

export type MediaKind = 'image' | 'pdf';

export const BuilderContext = createContext<BuilderEnv | null>(null);

export function useBuilder(): BuilderEnv {
  const env = useContext(BuilderContext);
  if (!env) throw new Error('outside the builder');
  return env;
}

/** URL of a media file for thumbnails in the builder. */
export const mediaUrl = (siteId: string, path: string) =>
  path.startsWith('https://')
    ? path
    : `/api/sites/${siteId}/media/${path.split('/').map(encodeURIComponent).join('/')}`;
