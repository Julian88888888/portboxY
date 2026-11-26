import React from 'react';
import { formatUnreadCount } from '../hooks/useBookingUnread';
import './UnreadBadge.css';

const EnvelopeIcon = () => (
  <svg
    className="unread-badge__envelope"
    viewBox="0 0 24 24"
    width="12"
    height="12"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 6.5h16v11H4z" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

/**
 * Unread messages indicator — envelope icon (+ optional count).
 */
export default function UnreadBadge({ count, className = '', title, showCount = true }) {
  const label = formatUnreadCount(count);
  if (!label) return null;

  return (
    <span
      className={`unread-badge unread-badge--envelope ${className}`.trim()}
      title={title || `${label} unread`}
      aria-label={`${label} unread messages`}
    >
      <EnvelopeIcon />
      {showCount ? <span className="unread-badge__count">{label}</span> : null}
    </span>
  );
}
