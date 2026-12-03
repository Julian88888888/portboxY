import React from 'react';
import { formatUnreadCount } from '../hooks/useBookingUnread';
import './BookingIndicators.css';

const CameraIcon = ({ size = 12 }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 8.5h3.2l1.3-2h7l1.3 2H20a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5z" />
    <circle cx="12" cy="13.5" r="3.2" />
  </svg>
);

const EnvelopeIcon = ({ size = 12 }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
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
 * New incoming booking badge (camera).
 * - count: show number (sidebar / tabs)
 * - showLabel: also show "NEW" text (cards)
 */
export function NewBookingBadge({ className = '', count, showLabel = false }) {
  const countLabel = count != null ? formatUnreadCount(count) : '';
  if (count != null && !countLabel) return null;

  return (
    <span
      className={`booking-indicator booking-indicator--camera ${showLabel ? 'booking-indicator--with-label' : ''} ${className}`.trim()}
      title={countLabel ? `${countLabel} new bookings` : 'New booking'}
      aria-label={countLabel ? `${countLabel} new bookings` : 'New booking'}
    >
      <CameraIcon />
      {showLabel ? <span className="booking-indicator__label">NEW</span> : null}
      {countLabel ? <span className="booking-indicator__count">{countLabel}</span> : null}
    </span>
  );
}

/** Unread chat messages */
export function UnreadMessagesBadge({ count, className = '', title, showCount = true }) {
  const label = formatUnreadCount(count);
  if (!label) return null;

  return (
    <span
      className={`booking-indicator booking-indicator--envelope ${className}`.trim()}
      title={title || `${label} unread messages`}
      aria-label={`${label} unread messages`}
    >
      <EnvelopeIcon />
      {showCount ? <span className="booking-indicator__count">{label}</span> : null}
    </span>
  );
}

/** @deprecated use UnreadMessagesBadge — kept as alias for existing imports */
export default function UnreadBadge(props) {
  return <UnreadMessagesBadge {...props} />;
}
