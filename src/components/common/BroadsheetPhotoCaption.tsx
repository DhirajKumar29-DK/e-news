'use client';

import React from 'react';

/**
 * Total vertical pixels reserved below a broadsheet slot image when a 1-line caption is present
 * (2px top margin + 18px line box height). Must match layout.client.js caption metrics 1:1.
 */
export const BROADSHEET_PHOTO_CAPTION_HEIGHT = 20;

interface BroadsheetPhotoCaptionProps {
  caption?: string | null;
  width?: string;
  marginLeft?: string;
}

/**
 * Renders a crisp single-line photo caption / source attribution aligned to its parent photo width.
 */
export default function BroadsheetPhotoCaption({
  caption,
  width = '100%',
  marginLeft = '0px',
}: BroadsheetPhotoCaptionProps) {
  const clean = (caption || '').trim();
  if (!clean) return null;

  return (
    <div
      style={{
        width,
        marginLeft,
        marginTop: '2px',
        height: '18px',
        lineHeight: '17px',
        paddingTop: '1px',
        fontSize: '9.5px',
        fontFamily: "'Mukta', 'Noto Sans Devanagari', sans-serif",
      }}
      className="text-slate-600 italic font-medium border-b border-slate-200 px-0.5 truncate select-none"
      title={clean}
    >
      {clean}
    </div>
  );
}
