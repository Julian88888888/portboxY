import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { FaExternalLinkAlt } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import { useProfile } from '../hooks/useProfile';
import { getAvatarUrl, getHeaderUrl, upsertProfile } from '../services/profileService';
import { createAlbum, getAlbums, uploadImageToAlbum, deleteAlbum, deleteImage, updateAlbum, getAlbumImages, setCoverImage, normalizeImageUrl, seedStarterAlbumsIfNeeded, trimExcessStarterAlbumsIfNeeded, canCreateAlbum, canUploadImageToAlbum, MAX_ALBUMS_PER_USER, MAX_IMAGES_PER_ALBUM, getMaxAlbumsError, getMaxImagesError } from '../services/albumsService';
import { validateMarkets } from '../utils/markets';
import { getCustomLinks, createCustomLink, updateCustomLink, deleteCustomLink, uploadCustomLinkIcon } from '../services/customLinksService';
import { getBookings, getBookingsAsClient, deleteBooking, updateBooking, formatBookingClientHandle } from '../services/bookingsService';
import { useBookingUnread } from '../hooks/useBookingUnread';
import ProfileSettings from './ProfileSettings';
import BookingChatModal from './BookingChatModal';
import { NewBookingBadge, UnreadMessagesBadge } from './BookingIndicators';
import './Dashboard.css';
import { MAX_IMAGE_SIZE_HINT, validateImageFileSize } from '../utils/imageUploadLimits';
import { formatJobType, isModelJobType } from '../utils/formatJobType';
import { ALBUM_PLACEHOLDER, getAlbumCoverSrc } from '../utils/albumPlaceholder';
import ProfileAvailableForMultiSelect from './ProfileAvailableForMultiSelect';
import ProfileChipMultiSelect from './ProfileChipMultiSelect';
import { formatNicheDisplay } from '../utils/availableFor';
import { getDisplayAge, getMaxDobForInput, normalizeDobForInput } from '../utils/dateOfBirth';
import {
  DISPLAY_SIZE_OPTIONS,
  normalizeDisplaySize,
} from '../utils/displaySize';
import { formatEthnicityLabel } from '../utils/ethnicity';
import {
  NATIONALITY_OPTIONS,
  LEGACY_NATIONALITY_OPTIONS,
  POPULAR_NATIONALITIES,
  normalizeNationalityValue,
  formatNationalityDisplay,
} from '../utils/nationality';
import {
  LANGUAGE_OPTIONS,
  LEGACY_LANGUAGE_OPTIONS,
  POPULAR_LANGUAGES,
  normalizeLanguageValue,
  formatLanguageDisplay,
} from '../utils/languages';
import { BODY_TYPE_OPTIONS, formatBodyTypeLabel } from '../utils/bodyType';
import { SKIN_COMPLEXION_OPTIONS, formatSkinComplexionLabel } from '../utils/skinComplexion';
import { EYE_COLOR_OPTIONS, formatEyeColorLabel } from '../utils/eyeColor';
import {
  BODY_MODIFICATION_OPTIONS,
  LEGACY_BODY_MODIFICATION_OPTIONS,
  normalizeBodyModificationValue,
  formatBodyModificationDisplay,
} from '../utils/bodyModification';
import { formatPayRateDisplay, PAY_RATE_TYPES } from '../utils/payRate';
import { PAY_CURRENCIES } from '../utils/currencies';
import { formatIndustryLabel, INDUSTRY_OPTIONS } from '../utils/industry';
import { formatSkillLevelLabel, SKILL_LEVEL_OPTIONS } from '../utils/skillLevel';
import { formatUnitLabel, formatHeightDisplay } from '../utils/unitLabels';
import {
  SOCIAL_LINK_FIELDS,
  SocialIcon,
  socialFormFieldsFromLinks,
  socialLinksFromForm,
} from '../utils/socialIcons';
import {
  BOOKING_AVAILABLE_FOR_OPTIONS,
  BookingAvailableForIcon,
  normalizeBookingAvailableForTags,
} from '../utils/bookingAvailableFor';
import {
  TRAVEL_LIMIT_OPTIONS,
  TFP_ACCEPTED_OPTIONS,
  REPRESENTATION_STATUS_OPTIONS,
  formatTravelLimitLabel,
  formatTfpAcceptedLabel,
  formatRepresentationLabel,
} from '../utils/bookingStats';

const PERSONAL_STATS_FIELDS = [
  'heightFeet',
  'heightInches',
  'heightUnit',
  'weight',
  'weightUnit',
  'bust',
  'cupSize',
  'bustUnit',
  'waist',
  'waistUnit',
  'hips',
  'hipsUnit',
  'shoe',
  'shoeUnit',
  'hairColor',
  'hairLength',
  'eyeColor',
  'bodyType',
  'skinComplexion',
  'bodyModification',
  'age',
  'gender',
  'ethnicity',
  'nationality',
  'languages',
];

const pickPersonalStats = (src = {}) => {
  const out = {};
  PERSONAL_STATS_FIELDS.forEach((key) => {
    if (src[key] !== undefined && src[key] !== null) out[key] = src[key];
  });
  return out;
};

const TAB_ROUTES = { 'Tab 1': '/profile', 'Tab 2': '/portfolio', 'Tab 3': '/bookings', 'Tab 4': '/links', 'Tab 5': '/settings' };

const DisplaySizePicker = ({ value, onChange, label = 'Display size' }) => (
  <div className="form-group" style={{ marginBottom: '16px' }}>
    <label style={{ display: 'block', marginBottom: '8px' }}>{label}</label>
    <div style={{ display: 'flex', gap: '8px' }}>
      {DISPLAY_SIZE_OPTIONS.map((option) => {
        const selected = normalizeDisplaySize(value) === option.id;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            title={option.hint}
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: '8px',
              border: selected ? '2px solid #783FF3' : '1px solid #e5e7eb',
              background: selected ? '#f3e8ff' : '#fff',
              color: selected ? '#4c1d95' : '#374151',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            {option.label}
            <div style={{ fontSize: '11px', fontWeight: 500, marginTop: '2px', opacity: 0.75 }}>
              {option.hint}
            </div>
          </button>
        );
      })}
    </div>
  </div>
);

/** Set true to show mailto Email on Incoming Bookings cards. */
const SHOW_INCOMING_BOOKING_EMAIL_BUTTON = false;

const BOOKINGS_PAGE_SIZE = 5;

/**
 * Incoming status chip (accepted/rejected/completed).
 * New booking (camera) and unread messages (envelope) are separate icons.
 */
function getIncomingBookingStatusBadge(booking, isOpened, hasMessages) {
  const status = String(booking?.status || 'pending').toLowerCase();
  // New booking without messages → camera icon (rendered separately)
  if (!hasMessages && !isOpened) return null;
  if (status === 'pending') return null;
  if (status === 'accepted') {
    return { label: 'ACCEPTED', backgroundColor: '#e8f5e9', color: '#2e7d32' };
  }
  if (status === 'rejected') {
    return { label: 'REJECTED', backgroundColor: '#ffebee', color: '#c62828' };
  }
  if (status === 'completed') {
    return { label: 'COMPLETED', backgroundColor: '#e3f2fd', color: '#1565c0' };
  }
  return {
    label: status.toUpperCase(),
    backgroundColor: '#e8f5e9',
    color: '#2e7d32',
  };
}

function BookingsPaginationFooter({ page, total, onPageChange, alignEnd }) {
  if (total <= BOOKINGS_PAGE_SIZE) return null;
  const totalPages = Math.ceil(total / BOOKINGS_PAGE_SIZE);
  const safePage = Math.min(Math.max(1, page), totalPages);
  const from = (safePage - 1) * BOOKINGS_PAGE_SIZE + 1;
  const to = Math.min(total, safePage * BOOKINGS_PAGE_SIZE);
  const btnStyle = (disabled) => ({
    padding: '6px 12px',
    fontSize: '13px',
    border: '1px solid #ccc',
    borderRadius: '6px',
    background: '#fff',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.5 : 1
  });
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: alignEnd ? 'flex-end' : 'flex-start',
        gap: '10px',
        marginTop: '16px',
        width: '100%'
      }}
    >
      <span style={{ fontSize: '13px', color: '#666' }}>
        {from}–{to} of {total}
      </span>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button type="button" disabled={safePage <= 1} onClick={() => onPageChange(safePage - 1)} style={btnStyle(safePage <= 1)}>
          Previous
        </button>
        <span style={{ fontSize: '13px', color: '#444' }}>
          Page {safePage} of {totalPages}
        </span>
        <button type="button" disabled={safePage >= totalPages} onClick={() => onPageChange(safePage + 1)} style={btnStyle(safePage >= totalPages)}>
          Next
        </button>
      </div>
    </div>
  );
}

export default function Dashboard({ activeTab: propActiveTab, onTabChange }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, updateProfile, uploadPortfolioAlbum, updatePortfolioAlbum, deletePortfolioAlbum } = useAuth();
  const { data: profile } = useProfile();
  const [activeTab, setActiveTab] = useState(propActiveTab || 'Tab 1');
  const [activeBookingTab, setActiveBookingTab] = useState('Tab 1');
  const [isPortfolioModalOpen, setIsPortfolioModalOpen] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState(null);
  const [portfolioFormData, setPortfolioFormData] = useState({
    title: '',
    description: '',
    tag: 'Fashion',
    imageFile: null,
    imagePreview: null
  });
  
  // New albums API state
  const [albums, setAlbums] = useState([]);
  const [albumsLoading, setAlbumsLoading] = useState(false);
  const [isNewAlbumModalOpen, setIsNewAlbumModalOpen] = useState(false);
  const [newAlbumFormData, setNewAlbumFormData] = useState({
    title: '',
    description: '',
    imageFile: null,
    imagePreview: null,
    displaySize: 'L'
  });
  const [isEditAlbumModalOpen, setIsEditAlbumModalOpen] = useState(false);
  const [editAlbumFormData, setEditAlbumFormData] = useState({
    id: null,
    title: '',
    description: ''
  });
  const [editAlbumSaving, setEditAlbumSaving] = useState(false);
  const [isUploadImageModalOpen, setIsUploadImageModalOpen] = useState(false);
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [uploadImageFile, setUploadImageFile] = useState(null);
  const [uploadImagePreview, setUploadImagePreview] = useState(null);
  const [uploadImageDisplaySize, setUploadImageDisplaySize] = useState('L');
  const [albumImages, setAlbumImages] = useState({}); // albumId -> images array
  const [isViewImagesModalOpen, setIsViewImagesModalOpen] = useState(false);
  const [viewingAlbum, setViewingAlbum] = useState(null);
  
  // Custom Links state
  const [customLinks, setCustomLinks] = useState([]);
  const [customLinksLoading, setCustomLinksLoading] = useState(false);
  const [isCustomLinkModalOpen, setIsCustomLinkModalOpen] = useState(false);
  const [editingCustomLink, setEditingCustomLink] = useState(null);
  const [customLinkFormData, setCustomLinkFormData] = useState({
    title: '',
    url: '',
    icon_url: '',
    enabled: true
  });
  const [customLinkIconUploading, setCustomLinkIconUploading] = useState(false);

  // Bookings state
  const [bookings, setBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingsAsClient, setBookingsAsClient] = useState([]);
  const [bookingsAsClientLoading, setBookingsAsClientLoading] = useState(false);
  const [bookingChatOpen, setBookingChatOpen] = useState(false);
  const [selectedBookingForChat, setSelectedBookingForChat] = useState(null);
  const { data: bookingUnread, isSuccess: bookingUnreadReady } = useBookingUnread();
  const unreadByBooking = bookingUnread?.by_booking || {};
  const hasMessagesByBooking = bookingUnread?.has_messages_by_booking || {};
  const unreadIncomingTotal = bookingUnread?.incoming_total || 0;
  const unreadOutgoingTotal = bookingUnread?.outgoing_total || 0;
  const openedBookingIdsFromServer = bookingUnread?.opened_booking_ids || [];
  const [locallyOpenedBookingIds, setLocallyOpenedBookingIds] = useState(() => new Set());
  const isBookingOpened = (bookingId) =>
    locallyOpenedBookingIds.has(bookingId) || openedBookingIdsFromServer.includes(bookingId);
  const bookingHasMessages = (bookingId) => !!hasMessagesByBooking[bookingId];

  /**
   * Camera (new booking) appears when ALL are true:
   * 1) unread summary finished loading (no flash before data)
   * 2) Incoming booking
   * 3) chat has 0 messages
   * 4) user has not opened this booking yet
   * Otherwise, if there are unread messages → envelope.
   */
  const isNewIncomingBooking = (bookingId) => {
    if (!bookingUnreadReady) return false;
    if ((Number(unreadByBooking[bookingId]) || 0) > 0) return false;
    if (bookingHasMessages(bookingId)) return false;
    if (isBookingOpened(bookingId)) return false;
    return true;
  };
  const newIncomingCount = bookingUnreadReady
    ? (bookings || []).filter((b) => isNewIncomingBooking(b.id)).length
    : 0;
  const markBookingOpenedLocally = (bookingId) => {
    if (!bookingId) return;
    setLocallyOpenedBookingIds((prev) => {
      if (prev.has(bookingId)) return prev;
      const next = new Set(prev);
      next.add(bookingId);
      return next;
    });
  };
  const [outgoingBookingsPage, setOutgoingBookingsPage] = useState(1);
  const [incomingBookingsPage, setIncomingBookingsPage] = useState(1);
  /** Mobile-only: which bookings list is visible ('outgoing' | 'incoming') */
  const [mobileBookingsListTab, setMobileBookingsListTab] = useState('outgoing');

  // Sync with prop changes - this ensures the tab reflects the current page
  useEffect(() => {
    if (propActiveTab && propActiveTab !== activeTab) {
      setActiveTab(propActiveTab);
    }
  }, [propActiveTab]);

  // Load albums from new API
  useEffect(() => {
    const loadAlbums = async () => {
      if (!user?.id) {
        setAlbums([]);
        setAlbumImages({});
        setAlbumsLoading(false);
        return;
      }

      setAlbumsLoading(true);
      console.log('Loading albums...');

      await seedStarterAlbumsIfNeeded(user.id);
      await trimExcessStarterAlbumsIfNeeded(user.id);

      const result = await getAlbums(user.id);
      console.log('Albums loaded:', result);
      
      if (result.success) {
        const albumsData = result.data || [];
        console.log('Albums data:', albumsData.length, 'albums');
        setAlbums(albumsData);
        
        // Load images for each album
        if (albumsData.length > 0) {
          const imagesPromises = albumsData.map(async (album) => {
            const imagesResult = await getAlbumImages(album.id);
            return { albumId: album.id, images: imagesResult.success ? imagesResult.data : [] };
          });
          
          const imagesResults = await Promise.all(imagesPromises);
          const imagesMap = {};
          imagesResults.forEach(({ albumId, images }) => {
            imagesMap[albumId] = images;
          });
          setAlbumImages(imagesMap);
          console.log('Images loaded for', Object.keys(imagesMap).length, 'albums');
        }
      } else {
        console.error('Failed to load albums:', result.error);
        setAlbums([]);
      }
      setAlbumsLoading(false);
    };
    loadAlbums();
  }, [user?.id]);

  // Load custom links
  useEffect(() => {
    const loadCustomLinks = async () => {
      // Only load if user is authenticated
      if (!user) {
        console.log('Dashboard: User not authenticated, skipping custom links load');
        setCustomLinks([]);
        setCustomLinksLoading(false);
        return;
      }

      setCustomLinksLoading(true);
      const result = await getCustomLinks();
      if (result.success) {
        setCustomLinks(result.data || []);
      } else {
        console.error('Failed to load custom links:', result.error);
        if (result.requiresAuth) {
          console.warn('Custom links require authentication - user may need to log in again');
        }
        setCustomLinks([]);
      }
      setCustomLinksLoading(false);
    };
    loadCustomLinks();
  }, [user?.id]); // Use user.id instead of user object to prevent unnecessary re-renders

  // Load bookings (as model) and as client
  useEffect(() => {
    if (!user) {
      setBookings([]);
      setBookingsAsClient([]);
      setBookingsLoading(false);
      setBookingsAsClientLoading(false);
      return;
    }
    const loadBookings = async () => {
      setBookingsLoading(true);
      const result = await getBookings();
      if (result.success) setBookings(result.data || []);
      else setBookings([]);
      setBookingsLoading(false);
    };
    const loadBookingsAsClient = async () => {
      setBookingsAsClientLoading(true);
      const result = await getBookingsAsClient();
      if (result.success) setBookingsAsClient(result.data || []);
      else setBookingsAsClient([]);
      setBookingsAsClientLoading(false);
    };
    loadBookings();
    loadBookingsAsClient();
  }, [user?.id]);

  useEffect(() => {
    const tp = Math.max(1, Math.ceil(bookingsAsClient.length / BOOKINGS_PAGE_SIZE));
    setOutgoingBookingsPage((p) => Math.min(p, tp));
  }, [bookingsAsClient.length]);

  useEffect(() => {
    const tp = Math.max(1, Math.ceil(bookings.length / BOOKINGS_PAGE_SIZE));
    setIncomingBookingsPage((p) => Math.min(p, tp));
  }, [bookings.length]);

  const handleTabChange = (tab) => {
    if (onTabChange) {
      onTabChange(tab);
    }
    setActiveTab(tab);
    const path = TAB_ROUTES[tab];
    if (path) {
      navigate(path);
    }
  };
  const [formData, setFormData] = useState({
    username: '',
    name: '',
    bio: '',
    jobType: 'Model',
    showProfilePhoto: true,
    showHeaderPhoto: true,
    showProfileDescription: true,
    instagram: '',
    twitter: '',
    facebook: '',
    youtube: '',
    tiktok: '',
    twitch: '',
    snapchat: '',
    linkedin: '',
    onlyfans: '',
    spotify: '',
    vimeo: '',
    cashapp: '',
    paypal: '',
    amazon: '',
    website: '',
    emailSocial: '',
    showSocialLinks: true,
    industry: '',
    status: '',
    markets: '',
    availableFor: '',
    showProfileStats: true,
    showModelStats: true,
    heightFeet: '',
    heightInches: '',
    heightUnit: 'FeetInches',
    weight: '',
    weightUnit: '',
    bust: '',
    cupSize: '',
    bustUnit: '',
    waist: '',
    waistUnit: '',
    hips: '',
    hipsUnit: '',
    shoe: '',
    shoeUnit: '',
    hairColor: '',
    hairLength: '',
    eyeColor: '',
    bodyType: '',
    skinComplexion: '',
    bodyModification: [],
    age: '',
    gender: '',
    ethnicity: '',
    nationality: [],
    languages: [],
    showPortfolioSection: true,
    showPortfolioWidget: true,
    showPortfolioTitle: true,
    showAlbumBadge: true,
    showAlbumTitle: true,
    showAlbumDescription: true,
    portfolioDisplaySize: 'M',
    showBookMeButton: true,
    showBookMeProfileSection: true,
    showBookMePortfolioSection: true,
    showBookMeLinksSection: true,
    showBookMeCustomLinksSection: true,
    enableBookingsWidget: true,
    enableBookingsTitle: true,
    bookingsTitle: 'BOOKINGS',
    hometown: '',
    showHometown: true,
    travelLimit: '',
    tfpAccepted: '',
    representationStatus: '',
    bookingDescription: '',
    showRequestDescription: true,
    availableForBooking: '',
    availableForTags: [],
    showAvailableFor: true,
    showCustomLinksWidget: true,
    showCustomLinksTitle: true,
    email: '',
    password: '',
    confirmPassword: ''
  });

  useEffect(() => {
    if (user) {
      // Social links: Auth stores in user_metadata.socialLinks, also check profile
      const sl = user.socialLinks || user.user_metadata?.socialLinks || profile?.social_links || profile?.socialLinks || profile?.personal_stats?.socialLinks || {};
      const socialForm = socialFormFieldsFromLinks(sl);
      const meta = user.user_metadata || {};
      setFormData(prev => ({
        ...prev,
        username: user.username || profile?.username || '',
        name: user.name || profile?.display_name || '',
        bio: user.bio || profile?.description || '',
        industry: user.industry || meta.industry || '',
        status: user.status || meta.status || '',
        markets: user.markets || meta.markets || '',
        availableFor: user.availableFor || meta.availableFor || '',
        showModelStats:
          profile?.show_model_stats !== undefined
            ? profile.show_model_stats
            : user.showModelStats !== undefined
              ? user.showModelStats
              : (user.user_metadata?.showModelStats !== undefined ? user.user_metadata.showModelStats : true),
        showProfileStats:
          profile?.show_profile_stats !== undefined
            ? profile.show_profile_stats
            : user.showProfileStats !== undefined
              ? user.showProfileStats
              : (user.user_metadata?.showProfileStats !== undefined ? user.user_metadata.showProfileStats : true),
        showBookMeButton:
          profile?.show_book_me_button !== undefined
            ? profile.show_book_me_button
            : user.showBookMeButton !== undefined
              ? user.showBookMeButton
              : user.user_metadata?.showBookMeButton !== undefined
                ? user.user_metadata.showBookMeButton
                : (prev.showBookMeButton ?? true),
        showBookMeProfileSection:
          profile?.show_book_me_profile_section !== undefined
            ? profile.show_book_me_profile_section
            : user.user_metadata?.showBookMeProfileSection !== undefined
              ? user.user_metadata.showBookMeProfileSection
              : (prev.showBookMeProfileSection ?? true),
        showBookMePortfolioSection:
          profile?.show_book_me_portfolio !== undefined
            ? profile.show_book_me_portfolio
            : user.user_metadata?.showBookMePortfolioSection !== undefined
              ? user.user_metadata.showBookMePortfolioSection
              : (prev.showBookMePortfolioSection ?? true),
        showBookMeLinksSection:
          profile?.show_book_me_links_section !== undefined
            ? profile.show_book_me_links_section
            : user.user_metadata?.showBookMeLinksSection !== undefined
              ? user.user_metadata.showBookMeLinksSection
              : (prev.showBookMeLinksSection ?? true),
        showBookMeCustomLinksSection:
          profile?.show_book_me_custom_links_section !== undefined
            ? profile.show_book_me_custom_links_section
            : user.user_metadata?.showBookMeCustomLinksSection !== undefined
              ? user.user_metadata.showBookMeCustomLinksSection
              : (prev.showBookMeCustomLinksSection ?? true),
        showCustomLinksTitle:
          profile?.show_custom_links_title !== undefined
            ? profile.show_custom_links_title
            : user.showCustomLinksTitle !== undefined
              ? user.showCustomLinksTitle
              : (user.user_metadata?.showCustomLinksTitle !== undefined ? user.user_metadata.showCustomLinksTitle : true),
        showSocialLinks:
          profile?.show_social_links !== undefined
            ? profile.show_social_links
            : user.showSocialLinks !== undefined
              ? user.showSocialLinks
              : (user.user_metadata?.showSocialLinks !== undefined ? user.user_metadata.showSocialLinks : true),
        showPortfolioSection:
          profile?.show_portfolio_section !== undefined
            ? profile.show_portfolio_section
            : (profile?.personal_stats?.showPortfolioSection !== undefined
              ? profile.personal_stats.showPortfolioSection
              : (user.showPortfolioSection !== undefined
                ? user.showPortfolioSection
                : (user.user_metadata?.showPortfolioSection !== undefined
                  ? user.user_metadata.showPortfolioSection
                  : (prev.showPortfolioSection ?? true)))),
        showAlbumBadge: profile?.show_album_badge !== undefined
          ? profile.show_album_badge
          : (profile?.showAlbumBadge !== undefined
            ? profile.showAlbumBadge
            : (user.showAlbumBadge !== undefined
              ? user.showAlbumBadge
              : (user.user_metadata?.showAlbumBadge !== undefined ? user.user_metadata.showAlbumBadge : prev.showAlbumBadge))),
        showAlbumTitle: profile?.show_album_title !== undefined
          ? profile.show_album_title
          : (profile?.showAlbumTitle !== undefined
            ? profile.showAlbumTitle
            : (user.showAlbumTitle !== undefined
              ? user.showAlbumTitle
              : (user.user_metadata?.showAlbumTitle !== undefined ? user.user_metadata.showAlbumTitle : prev.showAlbumTitle))),
        showAlbumDescription: profile?.show_album_description !== undefined
          ? profile.show_album_description
          : (profile?.showAlbumDescription !== undefined
            ? profile.showAlbumDescription
            : (user.showAlbumDescription !== undefined
              ? user.showAlbumDescription
              : (user.user_metadata?.showAlbumDescription !== undefined ? user.user_metadata.showAlbumDescription : prev.showAlbumDescription))),
        portfolioDisplaySize:
          profile?.portfolio_display_size === 'S' ||
          profile?.portfolio_display_size === 'M' ||
          profile?.portfolio_display_size === 'L'
            ? profile.portfolio_display_size
            : (profile?.portfolioDisplaySize === 'S' ||
              profile?.portfolioDisplaySize === 'M' ||
              profile?.portfolioDisplaySize === 'L'
              ? profile.portfolioDisplaySize
              : (prev.portfolioDisplaySize || 'M')),
        heightFeet: (profile?.personal_stats?.heightFeet ?? user.heightFeet) || '',
        heightInches: (profile?.personal_stats?.heightInches ?? user.heightInches) || '',
        heightUnit: (profile?.personal_stats?.heightUnit ?? user.heightUnit) || 'FeetInches',
        weight: (profile?.personal_stats?.weight ?? user.weight) || '',
        weightUnit: (profile?.personal_stats?.weightUnit ?? user.weightUnit) || '',
        bust: (profile?.personal_stats?.bust ?? user.bust) || '',
        cupSize: (profile?.personal_stats?.cupSize ?? user.cupSize ?? user.bustSize) || '',
        bustUnit: (profile?.personal_stats?.bustUnit ?? user.bustUnit) || '',
        waist: (profile?.personal_stats?.waist ?? user.waist) || '',
        waistUnit: (profile?.personal_stats?.waistUnit ?? user.waistUnit) || '',
        hips: (profile?.personal_stats?.hips ?? user.hips) || '',
        hipsUnit: (profile?.personal_stats?.hipsUnit ?? user.hipsUnit) || '',
        shoe: (profile?.personal_stats?.shoe ?? user.shoe) || '',
        shoeUnit: (profile?.personal_stats?.shoeUnit ?? user.shoeUnit) || '',
        hairColor: (profile?.personal_stats?.hairColor ?? user.hairColor ?? user.user_metadata?.hairColor) || '',
        hairLength: (profile?.personal_stats?.hairLength ?? user.hairLength ?? user.user_metadata?.hairLength) || '',
        eyeColor: (profile?.personal_stats?.eyeColor ?? user.eyeColor ?? user.user_metadata?.eyeColor) || '',
        bodyType: (profile?.personal_stats?.bodyType ?? user.bodyType ?? user.user_metadata?.bodyType) || '',
        skinComplexion:
          (profile?.personal_stats?.skinComplexion ??
            user.skinComplexion ??
            user.user_metadata?.skinComplexion) ||
          '',
        bodyModification: (() => {
          const stats = profile?.personal_stats;
          if (stats && typeof stats === 'object' && Object.prototype.hasOwnProperty.call(stats, 'bodyModification')) {
            return normalizeBodyModificationValue(stats.bodyModification);
          }
          const fromUser = normalizeBodyModificationValue(
            user.bodyModification ?? user.user_metadata?.bodyModification
          );
          if (fromUser.length > 0) return fromUser;
          if (Array.isArray(prev.bodyModification) && prev.bodyModification.length > 0) {
            return prev.bodyModification;
          }
          return [];
        })(),
        age: (profile?.personal_stats?.age ?? user.age ?? user.user_metadata?.age) || '',
        gender: (profile?.personal_stats?.gender ?? user.gender ?? user.user_metadata?.gender) || '',
        ethnicity: (profile?.personal_stats?.ethnicity ?? user.ethnicity ?? user.user_metadata?.ethnicity) || '',
        nationality: (() => {
          const stats = profile?.personal_stats;
          if (stats && typeof stats === 'object' && Object.prototype.hasOwnProperty.call(stats, 'nationality')) {
            return normalizeNationalityValue(stats.nationality);
          }
          const fromUser = normalizeNationalityValue(
            user.nationality ?? user.user_metadata?.nationality
          );
          if (fromUser.length > 0) return fromUser;
          if (Array.isArray(prev.nationality) && prev.nationality.length > 0) return prev.nationality;
          return [];
        })(),
        languages: (() => {
          const stats = profile?.personal_stats;
          if (stats && typeof stats === 'object' && Object.prototype.hasOwnProperty.call(stats, 'languages')) {
            return normalizeLanguageValue(stats.languages);
          }
          const fromUser = normalizeLanguageValue(
            user.languages ?? user.user_metadata?.languages
          );
          if (fromUser.length > 0) return fromUser;
          if (Array.isArray(prev.languages) && prev.languages.length > 0) return prev.languages;
          return [];
        })(),
        email: user.email || '',
        ...socialForm,
        bookingsTitle:
          profile?.bookings_title ??
          user.user_metadata?.bookingsTitle ??
          'BOOKINGS',
        hometown:
          profile?.hometown ??
          user.user_metadata?.hometown ??
          user.currentCity ??
          '',
        travelLimit:
          profile?.personal_stats?.travelLimit ??
          user.user_metadata?.travelLimit ??
          '',
        tfpAccepted:
          profile?.personal_stats?.tfpAccepted ??
          user.user_metadata?.tfpAccepted ??
          '',
        representationStatus:
          profile?.personal_stats?.representationStatus ??
          user.user_metadata?.representationStatus ??
          '',
        bookingDescription:
          profile?.booking_description ?? user.user_metadata?.bookingDescription ?? '',
        enableBookingsTitle:
          profile?.show_bookings_title !== undefined
            ? profile.show_bookings_title
            : user.user_metadata?.enableBookingsTitle !== undefined
              ? user.user_metadata.enableBookingsTitle
              : (prev.enableBookingsTitle ?? true),
        showHometown:
          profile?.show_hometown !== undefined
            ? profile.show_hometown
            : (profile?.personal_stats?.showBookingStats !== undefined
              ? profile.personal_stats.showBookingStats
              : (user.user_metadata?.showHometown !== undefined
                ? user.user_metadata.showHometown
                : prev.showHometown)),
        showRequestDescription:
          profile?.show_booking_description !== undefined
            ? profile.show_booking_description
            : (user.user_metadata?.showRequestDescription !== undefined
              ? user.user_metadata.showRequestDescription
              : prev.showRequestDescription),
        availableForTags: (() => {
          const fromProfile = profile?.available_for_tags;
          const fromMeta = user.user_metadata?.availableForTags;
          const raw = Array.isArray(fromProfile) && fromProfile.length > 0 ? fromProfile : fromMeta;
          if (!Array.isArray(raw)) return [];
          return normalizeBookingAvailableForTags(raw);
        })(),
        showAvailableFor:
          profile?.show_available_for !== undefined
            ? profile.show_available_for
            : (user.user_metadata?.showAvailableFor !== undefined
              ? user.user_metadata.showAvailableFor
              : prev.showAvailableFor),
      }));
    }
  }, [user, profile]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  // Optimistic toggle for simple visibility switches to avoid "flip back" from stale full-form saves.
  const handleQuickToggle = async (fieldName, profileFieldName = null) => {
    const previousValue = formData[fieldName] ?? true;
    const nextValue = !previousValue;
    setFormData((prev) => ({ ...prev, [fieldName]: nextValue }));
    try {
      const result = profileFieldName
        ? await upsertProfile({ [profileFieldName]: nextValue })
        : await updateProfile({ [fieldName]: nextValue });
      const isSuccess = profileFieldName ? !!result : !!result?.success;
      if (!isSuccess) {
        setFormData((prev) => ({ ...prev, [fieldName]: previousValue }));
      } else if (profileFieldName) {
        queryClient.invalidateQueries({ queryKey: ['profile'] });
        const u = String(profile?.username || formData.username || '')
          .trim()
          .replace(/^@+/, '');
        if (u) queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
      }
    } catch (error) {
      setFormData((prev) => ({ ...prev, [fieldName]: previousValue }));
    }
  };

  /** Master bookings widget on public page (BOOKINGS block only, not Book Me). */
  const persistBookingsWidgetToggle = async () => {
    const previousValue = formData.enableBookingsTitle ?? true;
    const nextValue = !previousValue;
    setFormData((prev) => ({ ...prev, enableBookingsTitle: nextValue }));
    try {
      let dbOk = false;
      try {
        const dbResult = await upsertProfile({ show_bookings_title: nextValue });
        dbOk = !!dbResult;
      } catch (err) {
        console.warn('profiles upsert failed for bookings widget:', err?.message || err);
        try {
          const merged = {
            ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
              ? profile.personal_stats
              : {}),
            enableBookingsTitle: nextValue,
          };
          const dbResult2 = await upsertProfile({ personal_stats: merged });
          dbOk = !!dbResult2;
        } catch (err2) {
          console.warn('personal_stats bookings fallback failed:', err2?.message || err2);
        }
      }
      const metaResult = await updateProfile({ enableBookingsTitle: nextValue });
      const metaOk = !!metaResult?.success;
      if (!dbOk && !metaOk) {
        setFormData((prev) => ({ ...prev, enableBookingsTitle: previousValue }));
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      const u = String(profile?.username || formData.username || '')
        .trim()
        .replace(/^@+/, '');
      if (u) {
        queryClient.setQueryData(['publicProfile', u], (prev) => {
          if (!prev || typeof prev !== 'object') return prev;
          const prevStats =
            prev.personal_stats && typeof prev.personal_stats === 'object'
              ? prev.personal_stats
              : {};
          return {
            ...prev,
            show_bookings_title: nextValue,
            personal_stats: {
              ...prevStats,
              enableBookingsTitle: nextValue,
            },
          };
        });
        queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
      }
      if (!dbOk) {
        alert(
          'Saved to your login session, but not to the public profile DB.\n' +
            'In Supabase SQL Editor run add_bookings_public_display_columns.sql, then toggle again.'
        );
      }
    } catch (err) {
      console.warn('Bookings widget toggle failed:', err);
      setFormData((prev) => ({ ...prev, enableBookingsTitle: previousValue }));
    }
  };

  /** My Links / social icons: DB for public (logged-out) visitors + metadata for own-page fallback. */
  const persistLinksVisibilityToggle = async (formKey, dbKey, metaKey) => {
    const previousValue = formData[formKey] ?? true;
    const nextValue = !previousValue;
    setFormData((prev) => ({ ...prev, [formKey]: nextValue }));
    try {
      let dbOk = false;
      try {
        const dbResult = await upsertProfile({ [dbKey]: nextValue });
        dbOk = !!dbResult;
      } catch (err) {
        console.warn(`profiles upsert failed for ${dbKey}:`, err?.message || err);
        // Fallback: tuck flag into personal_stats JSONB if dedicated column is missing
        try {
          const merged = {
            ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
              ? profile.personal_stats
              : {}),
            [metaKey]: nextValue,
          };
          const dbResult2 = await upsertProfile({ personal_stats: merged });
          dbOk = !!dbResult2;
        } catch (err2) {
          console.warn('personal_stats visibility fallback failed:', err2?.message || err2);
        }
      }
      const metaResult = await updateProfile({ [metaKey]: nextValue });
      const metaOk = !!metaResult?.success;
      if (!dbOk && !metaOk) {
        setFormData((prev) => ({ ...prev, [formKey]: previousValue }));
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      const u = String(profile?.username || formData.username || '')
        .trim()
        .replace(/^@+/, '');
      if (u) {
        queryClient.setQueryData(['publicProfile', u], (prev) => {
          if (!prev || typeof prev !== 'object') return prev;
          const prevStats =
            prev.personal_stats && typeof prev.personal_stats === 'object'
              ? prev.personal_stats
              : {};
          return {
            ...prev,
            [dbKey]: nextValue,
            personal_stats: {
              ...prevStats,
              [metaKey]: nextValue,
            },
          };
        });
        queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
      }
      if (!dbOk) {
        const sqlHint =
          dbKey === 'show_portfolio_section'
            ? 'add_portfolio_section_column.sql'
            : 'add_links_visibility_columns.sql (and add_personal_stats_column.sql if needed)';
        alert(
          'Saved to your login session, but not to the public profile DB.\n' +
            `In Supabase SQL Editor run ${sqlHint}, then toggle again.`
        );
      }
    } catch (err) {
      console.warn('Links visibility toggle failed:', err);
      setFormData((prev) => ({ ...prev, [formKey]: previousValue }));
    }
  };

  /** Book Me master + per-section: DB row + user_metadata for public page fallbacks. */
  const persistBookMeVisibilityToggle = async (formKey, dbKey, metaKey) => {
    const previousValue = formData[formKey] ?? true;
    const nextValue = !previousValue;
    setFormData((prev) => ({ ...prev, [formKey]: nextValue }));
    try {
      let dbOk = false;
      try {
        const dbResult = await upsertProfile({ [dbKey]: nextValue });
        dbOk = !!dbResult;
      } catch (err) {
        console.warn('profiles upsert failed for Book Me toggle (missing column or RLS?):', dbKey, err?.message || err);
      }
      const metaResult = await updateProfile({ [metaKey]: nextValue });
      const metaOk = !!metaResult?.success;
      if (!dbOk && !metaOk) {
        setFormData((prev) => ({ ...prev, [formKey]: previousValue }));
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      const u = String(profile?.username || formData.username || '')
        .trim()
        .replace(/^@+/, '');
      if (u) queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
    } catch (err) {
      console.warn('Book Me visibility toggle failed:', err);
      setFormData((prev) => ({ ...prev, [formKey]: previousValue }));
    }
  };

  const toggleAvailableForTag = (tagId) => {
    setFormData((prev) => {
      const cur = Array.isArray(prev.availableForTags) ? [...prev.availableForTags] : [];
      const i = cur.indexOf(tagId);
      if (i >= 0) cur.splice(i, 1);
      else cur.push(tagId);
      return { ...prev, availableForTags: cur };
    });
  };

  /** Bookings tab: avoid sending entire formData to user_metadata (size / serialization limits). DB first so @username sees tags even if metadata fails. */
  const saveBookingsSettings = async () => {
    const tags = Array.isArray(formData.availableForTags) ? [...formData.availableForTags] : [];
    const showTags = formData.showAvailableFor !== false;
    const personal_stats = {
      ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
        ? profile.personal_stats
        : {}),
      availableForTags: tags,
    };
    const bookingsMeta = {
      bookingsTitle: formData.bookingsTitle ?? 'BOOKINGS',
      bookingDescription: formData.bookingDescription ?? '',
      showRequestDescription: formData.showRequestDescription ?? true,
      enableBookingsTitle: formData.enableBookingsTitle ?? true,
      availableForTags: tags,
      showAvailableFor: showTags,
    };
    try {
      await upsertProfile({
        available_for_tags: tags,
        show_available_for: showTags,
        bookings_title: bookingsMeta.bookingsTitle,
        booking_description: bookingsMeta.bookingDescription,
        show_bookings_title: bookingsMeta.enableBookingsTitle !== false,
        show_booking_description: bookingsMeta.showRequestDescription !== false,
        personal_stats,
      });
    } catch (dbErr) {
      console.error('profiles.available_for_tags update:', dbErr);
      alert(
        'Could not save to public profile (database). In Supabase SQL Editor run:\n' +
          '• add_available_for_tags_columns.sql (if not yet)\n' +
          '• add_bookings_public_display_columns.sql\n\n' +
          (dbErr.message || String(dbErr))
      );
      return;
    }
    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['publicProfile'] });
    const publicUsername = String(profile?.username || formData.username || '')
      .trim()
      .replace(/^@+/, '');
    if (publicUsername) {
      queryClient.setQueryData(['publicProfile', publicUsername], (prev) => {
        if (!prev || typeof prev !== 'object') return prev;
        return {
          ...prev,
          available_for_tags: tags,
          show_available_for: showTags,
          bookings_title: bookingsMeta.bookingsTitle,
          booking_description: bookingsMeta.bookingDescription,
          show_bookings_title: bookingsMeta.enableBookingsTitle !== false,
          show_booking_description: bookingsMeta.showRequestDescription !== false,
          personal_stats,
        };
      });
    }
    const result = await updateProfile(bookingsMeta);
    if (result.success) {
      alert('Settings saved successfully! Your public page will show the selected tags.');
    } else {
      alert(
        'Public profile was updated, but syncing to your login session failed: ' +
          (result.error || 'Unknown error') +
          '\nRefresh the page and try Save again if settings look wrong.'
      );
    }
  };

  const saveBookingStats = async () => {
    const hometown = formData.hometown ?? '';
    const showHometown = formData.showHometown ?? true;
    const travelLimit = formData.travelLimit ?? '';
    const tfpAccepted = formData.tfpAccepted ?? '';
    const representationStatus = formData.representationStatus ?? '';
    const personal_stats = {
      ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
        ? profile.personal_stats
        : {}),
      travelLimit,
      tfpAccepted,
      representationStatus,
      showBookingStats: showHometown !== false,
    };

    try {
      await upsertProfile({
        hometown,
        show_hometown: showHometown !== false,
        personal_stats,
      });
    } catch (dbErr) {
      console.error('Booking stats save:', dbErr);
      alert(
        'Could not save booking stats to public profile.\n\n' +
          (dbErr.message || String(dbErr))
      );
      return;
    }

    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['publicProfile'] });
    const publicUsername = String(profile?.username || formData.username || '')
      .trim()
      .replace(/^@+/, '');
    if (publicUsername) {
      queryClient.setQueryData(['publicProfile', publicUsername], (prev) => {
        if (!prev || typeof prev !== 'object') return prev;
        return {
          ...prev,
          hometown,
          show_hometown: showHometown !== false,
          personal_stats,
        };
      });
    }

    const result = await updateProfile({
      hometown,
      showHometown: showHometown !== false,
      travelLimit,
      tfpAccepted,
      representationStatus,
    });
    if (result.success) {
      alert('Booking stats saved successfully!');
    } else {
      alert(
        'Booking stats were saved to your public profile, but syncing login session failed: ' +
          (result.error || 'Unknown error')
      );
    }
  };

  const handleSubmit = async (e, formType) => {
    e.preventDefault();
    if (formType === 'bookings') {
      await saveBookingsSettings();
      return;
    }
    // Markets only apply to Profile Stats, not Personal Stats
    if (formType === 'stats') {
      const marketsCheck = validateMarkets(formData.markets);
      if (!marketsCheck.valid) {
        alert(marketsCheck.error);
        return;
      }
    }
    try {
      const payload = formType === 'social'
        ? {
            ...formData,
            socialLinks: socialLinksFromForm(formData),
          }
        : formData;

      if (formType === 'social') {
        const socialLinks = socialLinksFromForm(formData);
        try {
          const merged = {
            ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
              ? profile.personal_stats
              : {}),
            socialLinks,
          };
          await upsertProfile({ personal_stats: merged });
          queryClient.setQueryData(['profile'], (prev) => {
            const base = prev && typeof prev === 'object' ? prev : {};
            return { ...base, personal_stats: merged };
          });
          const u = String(profile?.username || formData.username || '')
            .trim()
            .replace(/^@+/, '');
          if (u) {
            queryClient.setQueryData(['publicProfile', u], (prev) => {
              if (!prev || typeof prev !== 'object') return prev;
              return { ...prev, personal_stats: merged };
            });
            queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
          }
        } catch (err) {
          console.warn('Could not persist social links to public profile:', err?.message || err);
        }
      }

      if (formType === 'model-stats') {
        const picked = pickPersonalStats(formData);
        const personal_stats = {
          ...(profile?.personal_stats && typeof profile.personal_stats === 'object'
            ? profile.personal_stats
            : {}),
          ...picked,
          nationality: normalizeNationalityValue(formData.nationality),
          languages: normalizeLanguageValue(formData.languages),
          bodyModification: normalizeBodyModificationValue(formData.bodyModification),
        };

        try {
          const saved = await upsertProfile({
            personal_stats,
            show_model_stats: formData.showModelStats !== false,
          });

          queryClient.setQueryData(['profile'], (prev) => {
            const base = prev && typeof prev === 'object' ? prev : {};
            return {
              ...base,
              ...(saved && typeof saved === 'object' ? saved : {}),
              personal_stats,
              show_model_stats: formData.showModelStats !== false,
            };
          });
          queryClient.invalidateQueries({ queryKey: ['profile'] });

          const u = String(profile?.username || formData.username || '')
            .trim()
            .replace(/^@+/, '');
          if (u) {
            queryClient.setQueryData(['publicProfile', u], (prev) => {
              if (!prev || typeof prev !== 'object') return prev;
              return {
                ...prev,
                personal_stats,
                show_model_stats: formData.showModelStats !== false,
              };
            });
            queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
          }

          setFormData((prev) => ({
            ...prev,
            ...picked,
            nationality: personal_stats.nationality,
            languages: personal_stats.languages,
            bodyModification: personal_stats.bodyModification,
          }));
        } catch (dbErr) {
          console.error('profiles.personal_stats update:', dbErr);
          alert(
            'Could not save personal stats to public profile. In Supabase SQL Editor run add_personal_stats_column.sql\n\n' +
              (dbErr.message || String(dbErr))
          );
          return;
        }

        const result = await updateProfile({
          ...picked,
          nationality: personal_stats.nationality,
          languages: personal_stats.languages,
          bodyModification: personal_stats.bodyModification,
          showModelStats: formData.showModelStats !== false,
        });
        if (result.success) {
          alert('Settings saved successfully!');
        } else {
          alert(
            'Personal stats were saved to your public profile, but syncing login session failed: ' +
              (result.error || 'Unknown error')
          );
        }
        return;
      }

      const result = await updateProfile(payload);
      if (result.success) {
        if (formType === 'stats') {
          setFormData((prev) => ({
            ...prev,
            industry: payload.industry ?? prev.industry,
            status: payload.status ?? prev.status,
            markets: payload.markets ?? prev.markets,
            availableFor: payload.availableFor ?? prev.availableFor,
          }));
        }
        alert('Settings saved successfully!');
      } else {
        alert('Error saving settings: ' + (result.error || 'Unknown error'));
      }
    } catch (error) {
      alert('Error saving settings: ' + error.message);
    }
  };

  const getProfileImage = () => {
    // Dashboard avatar always shows the uploaded photo (show_profile_photo only hides it on the public page)
    if (profile?.profile_photo_path) {
      return getAvatarUrl(profile.profile_photo_path);
    }
    
    // Fallback to old method (profilePhotos) if profile settings not available
    if (user?.profilePhotos && user.profilePhotos.length > 0) {
      const mainPhoto = user.profilePhotos.find(photo => photo.isMain);
      return mainPhoto ? mainPhoto.url : user.profilePhotos[0].url;
    }
    return '/images/default-avatar.svg';
  };

  // Get header photo URL for background (only if toggle is ON)
  const getHeaderBackgroundUrl = () => {
    const showHeader = profile?.show_profile_header ?? profile?.show_header_photo ?? true;
    if (!showHeader) return null;
    const headerPath = profile?.profile_header_path || profile?.header_photo_path;
    if (!headerPath) return null;
    return getHeaderUrl(headerPath);
  };

  const headerBackgroundUrl = getHeaderBackgroundUrl();

  const outgoingTotalPages = Math.max(1, Math.ceil(bookingsAsClient.length / BOOKINGS_PAGE_SIZE));
  const outgoingPageClamped = Math.min(outgoingBookingsPage, outgoingTotalPages);
  const outgoingPaged = bookingsAsClient.slice(
    (outgoingPageClamped - 1) * BOOKINGS_PAGE_SIZE,
    outgoingPageClamped * BOOKINGS_PAGE_SIZE
  );

  const incomingTotalPages = Math.max(1, Math.ceil(bookings.length / BOOKINGS_PAGE_SIZE));
  const incomingPageClamped = Math.min(incomingBookingsPage, incomingTotalPages);
  const incomingPaged = bookings.slice(
    (incomingPageClamped - 1) * BOOKINGS_PAGE_SIZE,
    incomingPageClamped * BOOKINGS_PAGE_SIZE
  );

  const myPublicPagePath = useMemo(() => {
    const raw = profile?.username || formData.username || '';
    const handle = String(raw).trim().replace(/^@+/, '').toLowerCase();
    return handle ? `/@${handle}` : '/profile';
  }, [profile?.username, formData.username]);

  const isModelProfile = isModelJobType(profile?.job_type || formData.jobType);

  return (
    <div className="section full_sec dashboard-profile-page">
      <div className="w-layout-hflex mainheader">
        <div className="headerbar" style={{ justifyContent: 'center' }}>
          <Link
            to={myPublicPagePath}
            className="w-inline-block"
            title="View your public page"
            aria-label="View your public page"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '10px',
              textDecoration: 'none'
            }}
          >
            <img 
              src={getProfileImage()} 
              loading="lazy" 
              alt={profile?.display_name || formData.name || 'Profile'} 
              className="prodile_image small_img"
              onError={(e) => {
                e.target.src = '/images/default-avatar.svg';
              }}
            />
            <FaExternalLinkAlt
              size={16}
              color="#783FF3"
              aria-hidden="true"
              style={{ flexShrink: 0 }}
            />
          </Link>
        </div>
      </div>
      
      <section>
        <div className={activeTab === 'Tab 1' ? 'spacing_16' : 'spacing_48'}></div>
        <div className="tabs w-tabs">
          <div className="tabs-content w-tab-content">
            {/* Tab 1: Profile */}
            {activeTab === 'Tab 1' && (
              <div className="w-tab-pane w--tab-active">
                <div className="w-layout-vflex flex-block-8">
                  {/* Profile Settings */}
                  <div className="settingssection">
                    <h3 style={{ textAlign: 'left', margin: '0 0 24px' }}>Profile Settings</h3>
                    <div className="text_wrapper text_align_center" style={{ width: '100%' }}>
                      <div className="flex_wrapper flex_center" style={{ justifyContent: 'center' }}>
                        <h3 style={{ margin: 0 }}>{profile?.display_name || formData.name || 'User Name'}</h3>
                        <span className="button_icon accent_button small_btn">
                          <span>{formatJobType(profile?.job_type || formData.jobType || 'Model')}</span>
                        </span>
                      </div>
                      <div className="spacing_8"></div>
                      {(profile?.username || formData.username) && (
                        <p className="username_txt">@{profile?.username || formData.username}</p>
                      )}
                    </div>
                    <div className="spacing_24"></div>
                    {/* Profile Photo and Header Settings Component */}
                    <ProfileSettings />
                  </div>

                  {/* Book Me Button (master + per section) */}
                  <div className="settingssection">
                    <div className="spacing_24"></div>
                    <h3>Book Me Button</h3>
                    <p className="text_color_grey" style={{ margin: '0 0 12px', fontSize: '14px' }}>
                      Control the Book Me call-to-action on your public page. Turn off the master switch to hide it everywhere.
                    </p>
                    {[
                      {
                        label: 'Show Book Me on public page',
                        formKey: 'showBookMeButton',
                        dbKey: 'show_book_me_button',
                        metaKey: 'showBookMeButton',
                        section: false,
                      },
                      {
                        label: 'Show in profile section',
                        formKey: 'showBookMeProfileSection',
                        dbKey: 'show_book_me_profile_section',
                        metaKey: 'showBookMeProfileSection',
                        section: true,
                      },
                      {
                        label: 'Show in portfolio section',
                        formKey: 'showBookMePortfolioSection',
                        dbKey: 'show_book_me_portfolio',
                        metaKey: 'showBookMePortfolioSection',
                        section: true,
                      },
                      {
                        label: 'Show in bookings / links block',
                        formKey: 'showBookMeLinksSection',
                        dbKey: 'show_book_me_links_section',
                        metaKey: 'showBookMeLinksSection',
                        section: true,
                      },
                      {
                        label: 'Show in My Links section',
                        formKey: 'showBookMeCustomLinksSection',
                        dbKey: 'show_book_me_custom_links_section',
                        metaKey: 'showBookMeCustomLinksSection',
                        section: true,
                      },
                    ].map(({ label, formKey, dbKey, metaKey, section }) => {
                      const masterOff = (formData.showBookMeButton ?? true) === false;
                      const disabled = section && masterOff;
                      const on = (formData[formKey] ?? true) !== false;
                      return (
                        <div
                          key={formKey}
                          className="w-layout-hflex flex-block-9"
                          style={{
                            alignItems: 'center',
                            gap: '12px',
                            marginBottom: '10px',
                            opacity: disabled ? 0.45 : 1,
                            pointerEvents: disabled ? 'none' : 'auto',
                          }}
                        >
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              cursor: disabled ? 'default' : 'pointer',
                              gap: '10px',
                              userSelect: 'none',
                              flex: '0 0 auto',
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              if (disabled) return;
                              persistBookMeVisibilityToggle(formKey, dbKey, metaKey);
                            }}
                          >
                            <div
                              style={{
                                width: '44px',
                                height: '24px',
                                borderRadius: '12px',
                                backgroundColor: on ? '#783FF3' : '#ccc',
                                position: 'relative',
                                cursor: disabled ? 'default' : 'pointer',
                                transition: 'background-color 0.2s',
                                flexShrink: 0,
                              }}
                            >
                              <div
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '50%',
                                  backgroundColor: 'white',
                                  position: 'absolute',
                                  top: '2px',
                                  left: on ? '22px' : '2px',
                                  transition: 'left 0.2s',
                                  boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                                }}
                              />
                            </div>
                          </label>
                          <p style={{ margin: 0 }}>{label}</p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Social Links */}
                  <div className="settingssection">
                    <div className="spacing_24"></div>
                    <h3>Social Links</h3>
                    <div className="w-form">
                      <form onSubmit={(e) => handleSubmit(e, 'social')} style={{ marginTop: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
                          <label
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              cursor: 'pointer',
                              gap: '8px',
                              userSelect: 'none',
                              flex: '0 0 auto'
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              void persistLinksVisibilityToggle(
                                'showSocialLinks',
                                'show_social_links',
                                'showSocialLinks'
                              );
                            }}
                          >
                            <div
                              style={{
                                width: '40px',
                                height: '22px',
                                borderRadius: '11px',
                                backgroundColor: (formData.showSocialLinks ?? true) ? '#783FF3' : '#ccc',
                                position: 'relative',
                                cursor: 'pointer',
                                transition: 'background-color 0.2s',
                                flexShrink: 0
                              }}
                            >
                              <div
                                style={{
                                  width: '18px',
                                  height: '18px',
                                  borderRadius: '50%',
                                  backgroundColor: 'white',
                                  position: 'absolute',
                                  top: '2px',
                                  left: (formData.showSocialLinks ?? true) ? '20px' : '2px',
                                  transition: 'left 0.2s',
                                  boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                }}
                              />
                            </div>
                            <span style={{ margin: 0, fontSize: '13px', fontWeight: 500 }}>Show Social Links</span>
                          </label>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px 20px', marginBottom: '16px' }}>
                          {SOCIAL_LINK_FIELDS.map(({ id, name, label, placeholder }) => (
                            <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              <label
                                htmlFor={id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  fontSize: '12px',
                                  fontWeight: 500,
                                  color: '#555',
                                }}
                              >
                                <SocialIcon platform={name === 'emailSocial' ? 'email' : name} size={18} />
                                {label}
                              </label>
                              <input
                                className="w-input"
                                maxLength={256}
                                name={name}
                                placeholder={placeholder}
                                type={name === 'emailSocial' ? 'email' : 'text'}
                                id={id}
                                value={formData[name] || ''}
                                onChange={handleInputChange}
                                style={{ padding: '8px 10px', fontSize: '13px' }}
                              />
                            </div>
                          ))}
                        </div>
                        <input type="submit" className="submit-button w-button" value="Save Social Links" style={{ marginTop: '4px' }} />
                      </form>
                      <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                        <div>Thank you! Your submission has been received!</div>
                      </div>
                      <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                        <div>Oops! Something went wrong while submitting the form.</div>
                      </div>
                    </div>
                  </div>

                  {/* Profile Stats */}
                  <div className="settingssection">
                    <div className="spacing_24"></div>
                    <h3>Profile Stats</h3>
                    <div className="spacing_24"></div>
                    <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          cursor: 'pointer',
                          gap: '10px',
                          userSelect: 'none',
                          flex: '0 0 auto'
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          handleQuickToggle('showProfileStats', 'show_profile_stats');
                        }}
                      >
                        <div
                          style={{
                            width: '44px',
                            height: '24px',
                            borderRadius: '12px',
                            backgroundColor: (formData.showProfileStats ?? true) ? '#783FF3' : '#ccc',
                            position: 'relative',
                            cursor: 'pointer',
                            transition: 'background-color 0.2s',
                            flexShrink: 0
                          }}
                        >
                          <div
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              backgroundColor: 'white',
                              position: 'absolute',
                              top: '2px',
                              left: (formData.showProfileStats ?? true) ? '22px' : '2px',
                              transition: 'left 0.2s',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                            }}
                          />
                        </div>
                      </label>
                      <p style={{ margin: 0 }}>Show Profile Stats</p>
                    </div>
                    <div className="w-form">
                      <div style={{marginBottom: '12px'}}>
                        <div className="stats_wrap" style={{
                          display: 'grid',
                          maxWidth: '500px',
                          margin: '0 auto'
                        }}>
                          <div className="stat_item">
                            <div className="stat_label">INDUSTRY</div>
                            <div className="stat_value">{formatIndustryLabel(formData.industry)}</div>
                          </div>
                          <div className="stat_item">
                            <div className="stat_label">SKILL</div>
                            <div className="stat_value">{formatSkillLevelLabel(formData.status) || '—'}</div>
                          </div>
                          <div className="stat_item">
                            <div className="stat_label">MARKETS</div>
                            <div className="stat_value">
                              {(formData.markets || 'Miami, Los Angeles, New York').split(',').map((market, idx, arr) => (
                                <div key={idx}>
                                  {market.trim()}
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="stat_item">
                            <div className="stat_label">NICHE</div>
                            <div className="stat_value">
                              {formatNicheDisplay(formData.availableFor)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <form onSubmit={(e) => handleSubmit(e, 'stats')} style={{marginTop: '12px'}}>
                        <label htmlFor="industry" style={{fontSize: '12px', fontWeight: '500', marginBottom: '4px', display: 'block'}}>Industry</label>
                        <select 
                          id="industry" 
                          name="industry" 
                          className="dropdowntxt w-select"
                          value={formData.industry}
                          onChange={handleInputChange}
                          style={{fontSize: '13px', padding: '8px', marginBottom: '12px'}}
                        >
                          <option value="">-- select one --</option>
                          {INDUSTRY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <label htmlFor="skillLevel" style={{fontSize: '12px', fontWeight: '500', marginBottom: '4px', display: 'block'}}>Skill</label>
                        <select 
                          id="skillLevel" 
                          name="status" 
                          className="dropdowntxt w-select"
                          value={formData.status}
                          onChange={handleInputChange}
                          style={{fontSize: '13px', padding: '8px', marginBottom: '12px'}}
                        >
                          <option value="">Select one...</option>
                          {SKILL_LEVEL_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <label htmlFor="markets" style={{fontSize: '12px', fontWeight: '500', marginBottom: '4px', display: 'block'}}>Markets</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="markets" 
                          placeholder="Type Markets: i.e. Miami, Los Angeles, New York (Max 3)" 
                          type="text" 
                          id="markets"
                          value={formData.markets}
                          onChange={handleInputChange}
                          style={{fontSize: '13px', padding: '8px', marginBottom: '12px'}}
                        />
                        <label htmlFor="niche" style={{ fontSize: '12px', fontWeight: '500', marginBottom: '8px', display: 'block' }}>Niche</label>
                        <ProfileAvailableForMultiSelect
                          id="niche"
                          value={formData.availableFor}
                          onChange={(nextValue) => setFormData((prev) => ({ ...prev, availableFor: nextValue }))}
                          selectionLimit={6}
                        />
                        <input type="submit" className="submit-button w-button" value="Save Profile Stats" style={{fontSize: '14px', padding: '10px 20px', marginTop: '8px'}} />
                      </form>
                      <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                        <div>Thank you! Your submission has been received!</div>
                      </div>
                      <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                        <div>Oops! Something went wrong while submitting the form.</div>
                      </div>
                    </div>
                  </div>

                  {/* Model Stats */}
                  <div className="settingssection">
                    <div className="spacing_24"></div>
                    <h3>Personal Stats</h3>
                    <div className="spacing_24"></div>
                    {isModelProfile && (
                    <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                      <label 
                        style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          cursor: 'pointer', 
                          gap: '10px',
                          userSelect: 'none',
                          flex: '0 0 auto'
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          void persistBookMeVisibilityToggle(
                            'showModelStats',
                            'show_model_stats',
                            'showModelStats'
                          );
                        }}
                      >
                        <div
                          style={{
                            width: '44px',
                            height: '24px',
                            borderRadius: '12px',
                            backgroundColor: (formData.showModelStats ?? true) ? '#783FF3' : '#ccc',
                            position: 'relative',
                            cursor: 'pointer',
                            transition: 'background-color 0.2s',
                            flexShrink: 0
                          }}
                        >
                          <div
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              backgroundColor: 'white',
                              position: 'absolute',
                              top: '2px',
                              left: (formData.showModelStats ?? true) ? '22px' : '2px',
                              transition: 'left 0.2s',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                            }}
                          />
                        </div>
                      </label>
                      <p style={{ margin: 0 }}>Show Personal Stats</p>
                    </div>
                    )}
                    <div
                      className="w-layout-hflex flex-block-9"
                      style={{
                        alignItems: 'center',
                        gap: '12px',
                        marginTop: '12px',
                        marginBottom: '8px',
                        opacity: (formData.showBookMeButton ?? true) ? 1 : 0.45,
                        pointerEvents: (formData.showBookMeButton ?? true) ? 'auto' : 'none',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                          gap: '10px',
                          userSelect: 'none',
                          flex: '0 0 auto',
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          if (!(formData.showBookMeButton ?? true)) return;
                          persistBookMeVisibilityToggle(
                            'showBookMeProfileSection',
                            'show_book_me_profile_section',
                            'showBookMeProfileSection'
                          );
                        }}
                      >
                        <div
                          style={{
                            width: '44px',
                            height: '24px',
                            borderRadius: '12px',
                            backgroundColor: (formData.showBookMeProfileSection ?? true) ? '#783FF3' : '#ccc',
                            position: 'relative',
                            cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                            transition: 'background-color 0.2s',
                            flexShrink: 0,
                          }}
                        >
                          <div
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              backgroundColor: 'white',
                              position: 'absolute',
                              top: '2px',
                              left: (formData.showBookMeProfileSection ?? true) ? '22px' : '2px',
                              transition: 'left 0.2s',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            }}
                          />
                        </div>
                      </label>
                      <p style={{ margin: 0 }}>Show Book Me in profile section</p>
                    </div>
                    <p className="text_color_grey" style={{ margin: '0 0 16px', fontSize: '13px', maxWidth: '560px' }}>
                      Controls the Book Me button in the top profile area on your public page (near your headline and stats). Turn off the master Book Me switch in Profile settings to hide every Book Me button.
                    </p>
                    <div className="stat_container">
                      <div className="personal_stats">
                        {isModelProfile && (
                          <>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>HEIGHT</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatHeightDisplay(
                              formData.heightFeet,
                              formData.heightInches,
                              formData.heightUnit
                            )}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>WEIGHT</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formData.weight
                              ? `${formData.weight} ${formatUnitLabel(formData.weightUnit, 'lbs')}`
                              : '135 lbs'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>BUST</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formData.bust
                              ? `${formData.bust}${formData.cupSize || ''}${formData.bustUnit ? ` ${formatUnitLabel(formData.bustUnit)}` : ''}`
                              : '23A'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>WAIST</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formData.waist
                              ? `${formData.waist} ${formatUnitLabel(formData.waistUnit, 'in')}`
                              : '26 in'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>HIPS</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formData.hips
                              ? `${formData.hips} ${formatUnitLabel(formData.hipsUnit, 'in')}`
                              : '36 in'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>SHOE</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formData.shoe
                              ? `${formData.shoe} ${formatUnitLabel(formData.shoeUnit, 'US')}`
                              : '7 US'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>HAIR COLOR</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>{formData.hairColor || 'Black'}</div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>HAIR LENGTH</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>{formData.hairLength || 'Long'}</div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>EYE COLOR</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatEyeColorLabel(formData.eyeColor) || '—'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>BODY TYPE</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatBodyTypeLabel(formData.bodyType) || '—'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>SKIN COMPLEXION</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatSkinComplexionLabel(formData.skinComplexion) || '—'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>BODY MODIFICATION</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatBodyModificationDisplay(formData.bodyModification) || '—'}
                          </div>
                        </div>
                          </>
                        )}
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>AGE</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>{getDisplayAge(formData.age)}</div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>GENDER</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>{formData.gender || 'Female'}</div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>ETHNICITY</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>{formatEthnicityLabel(formData.ethnicity)}</div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>NATIONALITY</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatNationalityDisplay(formData.nationality) || '—'}
                          </div>
                        </div>
                        <div className="stat_item">
                          <div className="stat_label" style={{fontWeight: '700'}}>LANGUAGES</div>
                          <div className="stat_value" style={{fontWeight: '400'}}>
                            {formatLanguageDisplay(formData.languages) || '—'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="w-form">
                      <div className="spacing_24"></div>
                      <form onSubmit={(e) => handleSubmit(e, 'model-stats')}>
                        <label htmlFor="age">Date of Birth</label>
                        <input
                          id="age"
                          className="w-input dob-date-input"
                          name="age"
                          type="date"
                          max={getMaxDobForInput()}
                          value={normalizeDobForInput(formData.age)}
                          onChange={handleInputChange}
                          onClick={(e) => {
                            try {
                              e.currentTarget.showPicker?.();
                            } catch (_) {
                              /* ignore if browser blocks showPicker */
                            }
                          }}
                          onFocus={(e) => {
                            try {
                              e.currentTarget.showPicker?.();
                            } catch (_) {
                              /* ignore if browser blocks showPicker */
                            }
                          }}
                        />
                        <label htmlFor="gender">Gender</label>
                        <select 
                          id="gender" 
                          name="gender" 
                          className="dropdowntxt w-select"
                          value={formData.gender}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="Female">Female</option>
                          <option value="Male">Male</option>
                        </select>
                        <label htmlFor="ethnicity">Ethnicity</label>
                        <select 
                          id="ethnicity" 
                          name="ethnicity" 
                          className="dropdowntxt w-select"
                          value={formData.ethnicity}
                          onChange={handleInputChange}
                        >
                          <option value="">-- select one --</option>
                          <option value="black" label="Black / African Descent">Black</option>
                          <option value="white" label="White / European Descent or East Slavic">White</option>
                          <option value="hispanic" label="Latin American / Hispanic / Spaniards">Hispanic</option>
                          <option value="middle eastern" label="MENA (Middle East and North Africa)">MENA</option>
                          <option value="asian-northeast" label="Northeast Asian (Tibetan, Korean, Japanese)">Asian (Northeast)</option>
                          <option value="asian-southeast" label="Southeast Asian (Chinese, Thai, Malay, Filipino)">Asian (Southeast)</option>
                          <option value="asian-central" label="Central Asian (Turkic, Iranian, Kazakhs, Uzbeks)">Asian (Central)</option>
                          <option value="asian-south" label="South Asian / Indian (Pakistan, Bangladesh, Sri Lanka)">Indian / Asian (South)</option>
                          <option value="asian-southwest" label="SWANA (Southwest Asia and North Africa)">SWANA</option>
                          <option value="pacific islander" label="NHPI (Native Hawaiian and Pacific Islander)">NHPI</option>
                          <option value="asian-american" label="AAPI (Asian American and Pacific Islander)">AAPI</option>
                          <option value="native american" label="AIAN (American Indians and Alaska Natives)">Native American</option>
                          <option value="indigenous-arctic" label=" Arctic (Inuit, Saami, Aleut)">Arctic</option>
                          <option value="indigenous-other" label="Other Indigenous Peoples">Indigenous Peoples</option>
                          <option value="multiracial" label="Multiracial / Ethnically Ambiguous">Multiracial</option>
                        </select>
                        <ProfileChipMultiSelect
                          id="nationality"
                          label="Nationality"
                          options={NATIONALITY_OPTIONS}
                          legacyOptions={LEGACY_NATIONALITY_OPTIONS}
                          popularIds={POPULAR_NATIONALITIES}
                          value={formData.nationality}
                          onChange={(nextValue) =>
                            setFormData((prev) => ({ ...prev, nationality: nextValue }))
                          }
                          placeholder="Search nationality"
                          emptyRecordMsg="No nationalities found"
                          selectionLimit={5}
                        />
                        <ProfileChipMultiSelect
                          id="languages"
                          label="Languages"
                          options={LANGUAGE_OPTIONS}
                          legacyOptions={LEGACY_LANGUAGE_OPTIONS}
                          popularIds={POPULAR_LANGUAGES}
                          value={formData.languages}
                          onChange={(nextValue) =>
                            setFormData((prev) => ({ ...prev, languages: nextValue }))
                          }
                          placeholder="Search language, e.g. Ukrainian or Українська"
                          emptyRecordMsg="No languages found"
                          selectionLimit={10}
                        />
                        {isModelProfile && (
                          <>
                        <div className="line_divider" style={{ margin: '24px 0' }} />
                        <label htmlFor="heightFeet">Height</label>
                        {(!formData.heightUnit || formData.heightUnit === 'FeetInches') ? (
                          <>
                            <input
                              className="w-input"
                              maxLength="256"
                              name="heightFeet"
                              id="heightFeet"
                              placeholder="i.e. 5"
                              type="text"
                              value={formData.heightFeet}
                              onChange={handleInputChange}
                            />
                            <input
                              className="w-input"
                              maxLength="256"
                              name="heightInches"
                              id="heightInches"
                              placeholder={'i.e. 11"'}
                              type="text"
                              value={formData.heightInches}
                              onChange={handleInputChange}
                            />
                          </>
                        ) : (
                          <input
                            className="w-input"
                            maxLength="256"
                            name="heightFeet"
                            id="heightFeet"
                            placeholder={
                              formData.heightUnit === 'Centimeters'
                                ? 'i.e. 180'
                                : formData.heightUnit === 'Meters'
                                  ? 'i.e. 1.75'
                                  : 'i.e. 71'
                            }
                            type="text"
                            value={formData.heightFeet}
                            onChange={handleInputChange}
                          />
                        )}
                        <select
                          id="heightUnit"
                          name="heightUnit"
                          className="dropdowntxt w-select"
                          value={formData.heightUnit || 'FeetInches'}
                          onChange={handleInputChange}
                        >
                          <option value="FeetInches">Feet (&apos;) &amp; Inches (&quot;)</option>
                          <option value="Centimeters">Centimeters (cm)</option>
                          <option value="Inches">Inches (in)</option>
                          <option value="Meters">Meters (m)</option>
                        </select>
                        <label htmlFor="weight">Weight</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="weight" 
                          placeholder="i.e 135" 
                          type="text" 
                          value={formData.weight}
                          onChange={handleInputChange}
                        />
                        <select 
                          id="weightUnit" 
                          name="weightUnit" 
                          className="dropdowntxt w-select"
                          value={formData.weightUnit}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="Pounds">lbs</option>
                          <option value="Kilograms">kg</option>
                          <option value="Grams">g</option>
                        </select>
                        <label htmlFor="bust">Bust</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="bust" 
                          placeholder="i.e 30" 
                          type="text" 
                          value={formData.bust}
                          onChange={handleInputChange}
                        />
                        <select 
                          id="cupSize" 
                          name="cupSize" 
                          className="dropdowntxt w-select"
                          value={formData.cupSize}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="A">A</option>
                          <option value="B">B</option>
                          <option value="C">C</option>
                          <option value="D">D</option>
                          <option value="DD">DD</option>
                          <option value="E">E</option>
                          <option value="DDD">DDD</option>
                          <option value="F">F</option>
                          <option value="G">G</option>
                          <option value="H">H</option>
                          <option value="FF">FF</option>
                          <option value="I">I</option>
                          <option value="J">J</option>
                          <option value="GG">GG</option>
                          <option value="K">K</option>
                        </select>
                        <select
                          id="bustUnit"
                          name="bustUnit"
                          className="dropdowntxt w-select"
                          value={formData.bustUnit}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="US">US</option>
                          <option value="UK">UK</option>
                          <option value="EU">EU</option>
                          <option value="FR">FR</option>
                          <option value="AU">AU</option>
                          <option value="Centimeters">cm</option>
                          <option value="Inches">in</option>
                        </select>
                        <label htmlFor="waist">Waist Size</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="waist" 
                          placeholder="i.e 27" 
                          type="text" 
                          value={formData.waist}
                          onChange={handleInputChange}
                        />
                        <select 
                          id="waistUnit" 
                          name="waistUnit" 
                          className="dropdowntxt w-select"
                          value={formData.waistUnit}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="Centimeters">cm</option>
                          <option value="Inches">in</option>
                        </select>
                        <label htmlFor="hips">Hip Size</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="hips" 
                          placeholder="i.e 36" 
                          type="text" 
                          value={formData.hips}
                          onChange={handleInputChange}
                        />
                        <select 
                          id="hipsUnit" 
                          name="hipsUnit" 
                          className="dropdowntxt w-select"
                          value={formData.hipsUnit}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="Centimeters">cm</option>
                          <option value="Inches">in</option>
                        </select>
                        <label htmlFor="shoe">Shoe Size</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="shoe" 
                          placeholder="i.e 7" 
                          type="text" 
                          value={formData.shoe}
                          onChange={handleInputChange}
                        />
                        <select 
                          id="shoeUnit" 
                          name="shoeUnit" 
                          className="dropdowntxt w-select"
                          value={formData.shoeUnit}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="US">US</option>
                          <option value="UK">UK</option>
                          <option value="EU">EU</option>
                          <option value="CN">CN</option>
                          <option value="JP">JP</option>
                          <option value="AU">AU</option>
                          <option value="KR">KR</option>
                          <option value="Millimeters">mm</option>
                          <option value="Centimeters">cm</option>
                          <option value="Inches">in</option>
                        </select>
                        <label htmlFor="hairColor">Hair Color</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="hairColor" 
                          placeholder="i.e Black" 
                          type="text" 
                          value={formData.hairColor}
                          onChange={handleInputChange}
                        />
                        <label htmlFor="hairLength">Hair Length</label>
                        <select
                          id="hairLength"
                          name="hairLength"
                          className="dropdowntxt w-select"
                          value={formData.hairLength}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          <option value="No Hair">No Hair</option>
                          <option value="Buzz Cut">Buzz Cut</option>
                          <option value="Short Hair">Short Hair</option>
                          <option value="Ear Length">Ear Length</option>
                          <option value="Chin Length">Chin Length</option>
                          <option value="Neck Line">Neck Line</option>
                          <option value="Shoulder Length">Shoulder Length</option>
                          <option value="Past Shoulder">Past Shoulder</option>
                          <option value="Shoulder Blades">Shoulder Blades</option>
                          <option value="Mid Back">Mid Back</option>
                          <option value="Waist Line">Waist Line</option>
                          <option value="Lower Back">Lower Back</option>
                          <option value="Down To Bottom">Down To Bottom</option>
                          <option value="Tail Bone">Tail Bone</option>
                          <option value="Hips">Hips</option>
                          <option value="Classic Length">Classic Length</option>
                          <option value="Mid Thigh">Mid Thigh</option>
                          <option value="Knee Length">Knee Length</option>
                          <option value="Calf Length">Calf Length</option>
                          <option value="Ankle Length">Ankle Length</option>
                          <option value="Floor Length">Floor Length</option>
                        </select>
                        <label htmlFor="eyeColor">Eye Color</label>
                        <select
                          id="eyeColor"
                          name="eyeColor"
                          className="dropdowntxt w-select"
                          value={formData.eyeColor}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          {EYE_COLOR_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <label htmlFor="bodyType">Body Type</label>
                        <select
                          id="bodyType"
                          name="bodyType"
                          className="dropdowntxt w-select"
                          value={formData.bodyType}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          {BODY_TYPE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <label htmlFor="skinComplexion">Skin Complexion</label>
                        <select
                          id="skinComplexion"
                          name="skinComplexion"
                          className="dropdowntxt w-select"
                          value={formData.skinComplexion}
                          onChange={handleInputChange}
                        >
                          <option value="">Select one...</option>
                          {SKIN_COMPLEXION_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <ProfileChipMultiSelect
                          id="bodyModification"
                          label="Body Modification"
                          options={BODY_MODIFICATION_OPTIONS}
                          legacyOptions={LEGACY_BODY_MODIFICATION_OPTIONS}
                          value={formData.bodyModification}
                          onChange={(nextValue) =>
                            setFormData((prev) => ({ ...prev, bodyModification: nextValue }))
                          }
                          placeholder="Search body modifications"
                          emptyRecordMsg="No modifications found"
                          selectionLimit={10}
                        />
                          </>
                        )}
                        <input type="submit" className="submit-button w-button" value="Save Personal Stats" />
                      </form>
                      <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                        <div>Thank you! Your submission has been received!</div>
                      </div>
                      <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                        <div>Oops! Something went wrong while submitting the form.</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: Portfolio */}
            {activeTab === 'Tab 2' && (
              <div className="w-tab-pane w--tab-active">
                <div className="w-layout-vflex flex-block-8">
                  <h3 style={{ color: '#000' }}>Portfolio Settings</h3>
                  <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                    <label
                      style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }}
                      onClick={(e) => {
                        e.preventDefault();
                        void persistLinksVisibilityToggle(
                          'showPortfolioSection',
                          'show_portfolio_section',
                          'showPortfolioSection'
                        );
                      }}
                    >
                      <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showPortfolioSection ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showPortfolioSection ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                      </div>
                      <p style={{ margin: 0 }}>Show Portfolio Section</p>
                    </label>
                  </div>
                  <p className="text_color_grey" style={{ margin: '8px 0 16px', fontSize: '13px', maxWidth: '560px' }}>
                    Shows or hides the Portfolio albums block on your public page.
                  </p>
                  <div className="spacing_24"></div>
                  <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); handleQuickToggle('showAlbumBadge', 'show_album_badge'); }}>
                      <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showAlbumBadge ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showAlbumBadge ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                      </div>
                      <p style={{ margin: 0 }}>Show Album Badge</p>
                    </label>
                  </div>
                  <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); handleQuickToggle('showAlbumTitle', 'show_album_title'); }}>
                      <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showAlbumTitle ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showAlbumTitle ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                      </div>
                      <p style={{ margin: 0 }}>Show Album Title</p>
                    </label>
                  </div>
                  <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); handleQuickToggle('showAlbumDescription', 'show_album_description'); }}>
                      <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showAlbumDescription ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', flexShrink: 0 }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showAlbumDescription ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                      </div>
                      <p style={{ margin: 0 }}>Show Album Description</p>
                    </label>
                  </div>
                  <div style={{ marginTop: '16px', maxWidth: '280px' }}>
                    <label htmlFor="portfolioDisplaySize" style={{ display: 'block', marginBottom: '6px', fontSize: '14px', fontWeight: 500 }}>
                      Size
                    </label>
                    <select
                      id="portfolioDisplaySize"
                      name="portfolioDisplaySize"
                      className="w-select"
                      value={
                        formData.portfolioDisplaySize === 'S' ||
                        formData.portfolioDisplaySize === 'M' ||
                        formData.portfolioDisplaySize === 'L'
                          ? formData.portfolioDisplaySize
                          : 'M'
                      }
                      onChange={async (e) => {
                        const nextSize = normalizeDisplaySize(e.target.value);
                        const previousSize = formData.portfolioDisplaySize || 'M';
                        setFormData((prev) => ({ ...prev, portfolioDisplaySize: nextSize }));
                        try {
                          await upsertProfile({ portfolio_display_size: nextSize });
                          queryClient.invalidateQueries({ queryKey: ['profile'] });
                          const u = String(profile?.username || formData.username || '')
                            .trim()
                            .replace(/^@+/, '');
                          if (u) queryClient.invalidateQueries({ queryKey: ['publicProfile', u] });
                        } catch (err) {
                          console.error('Error updating portfolio_display_size:', err);
                          setFormData((prev) => ({ ...prev, portfolioDisplaySize: previousSize }));
                          alert(
                            err?.message ||
                              'Failed to update portfolio size. Run add_portfolio_display_size_column.sql in Supabase if needed.'
                          );
                        }
                      }}
                      style={{ width: '100%', marginBottom: '8px' }}
                    >
                      {DISPLAY_SIZE_OPTIONS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.hint}
                        </option>
                      ))}
                    </select>
                    <p className="text_color_grey" style={{ margin: 0, fontSize: '13px' }}>
                      Album card size on your public Portfolio.
                    </p>
                  </div>
                  
                  {/* New Albums API Section */}
                  <div className="settingssection" style={{ marginTop: '32px', paddingTop: '32px', borderTop: '1px solid #e0e0e0' }}>
                    <div className="spacing_24"></div>
                    <h3>Image Albums</h3>
                    <p className="text_color_grey" style={{ marginBottom: '16px' }}>
                      Create albums and upload multiple images to each album (max {MAX_ALBUMS_PER_USER} albums, {MAX_IMAGES_PER_ALBUM} images per album)
                    </p>
                    
                    {albumsLoading ? (
                      <p className="text_color_grey">Loading albums...</p>
                    ) : (
                      <>
                        {albums.length === 0 ? (
                          <p className="text_color_grey" style={{ marginBottom: '24px' }}>No albums yet. Create your first album!</p>
                        ) : (
                          <div className="dashboard-albums-grid">
                            {albums.map((album, index) => (
                              <div key={album.id || index} className="dashboard-album-card" style={{ position: 'relative' }}>
                                <a href="#" className="product_item w-inline-block">
                                  <div className="product_image_wrapper">
                                    <img 
                                      src={getAlbumCoverSrc(album.cover_image_url, normalizeImageUrl)} 
                                      alt={`${profile?.display_name || formData.name || 'Profile'} - ${album.title || 'Album'}`} 
                                      className="product_image fashionphoto"
                                      onError={(e) => {
                                        e.target.src = ALBUM_PLACEHOLDER;
                                      }}
                                    />
                                    <div className="discount_tag">Album</div>
                                  </div>
                                  <div className="spacing_16"></div>
                                  <div className="font_weight_bold">{album.title || 'Untitled'}</div>
                                  <div className="spacing_4"></div>
                                  <p className="text_color_grey">{album.description || 'No description'}</p>
                                </a>
                                <div style={{ position: 'absolute', top: '8px', right: '8px', display: 'flex', gap: '4px', flexDirection: 'column' }}>
                                  <button
                                    onClick={async (e) => {
                                      e.preventDefault();
                                      setViewingAlbum(album);
                                      // Load images if not already loaded
                                      if (!albumImages[album.id] || albumImages[album.id].length === 0) {
                                        const imagesResult = await getAlbumImages(album.id);
                                        if (imagesResult.success) {
                                          setAlbumImages(prev => ({
                                            ...prev,
                                            [album.id]: imagesResult.data || []
                                          }));
                                        }
                                      }
                                      setIsViewImagesModalOpen(true);
                                    }}
                                    style={{
                                      background: 'rgba(40,167,69,0.8)',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      color: 'white',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      marginBottom: '4px'
                                    }}
                                    title="View Images"
                                  >
                                    👁️ View
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.preventDefault();
                                      const imageCount = albumImages[album.id]?.length || 0;
                                      if (!canUploadImageToAlbum(imageCount)) {
                                        alert(getMaxImagesError());
                                        return;
                                      }
                                      setSelectedAlbumId(album.id);
                                      setUploadImageFile(null);
                                      setUploadImagePreview(null);
                                      setUploadImageDisplaySize('L');
                                      setIsUploadImageModalOpen(true);
                                    }}
                                    style={{
                                      background: 'rgba(0,123,255,0.8)',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      color: 'white',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      marginBottom: '4px'
                                    }}
                                    title={`Upload Images — ${MAX_IMAGE_SIZE_HINT}`}
                                  >
                                    📷 Add Images
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setEditAlbumFormData({
                                        id: album.id,
                                        title: album.title || '',
                                        description: album.description || ''
                                      });
                                      setIsEditAlbumModalOpen(true);
                                    }}
                                    style={{
                                      background: 'rgba(120,63,243,0.9)',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      color: 'white',
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      marginBottom: '4px'
                                    }}
                                    title="Edit album title and description"
                                  >
                                    ✏️ Edit
                                  </button>
                                  <button
                                    onClick={async (e) => {
                                      e.preventDefault();
                                      if (window.confirm('Are you sure you want to delete this album?')) {
                                        const result = await deleteAlbum(album.id);
                                        if (result.success) {
                                          // Reload albums
                                          const reloadResult = await getAlbums(user?.id);
                                          if (reloadResult.success) {
                                            setAlbums(reloadResult.data || []);
                                            // Remove from images map
                                            const newImagesMap = { ...albumImages };
                                            delete newImagesMap[album.id];
                                            setAlbumImages(newImagesMap);
                                          }
                                        } else {
                                          alert(result.error || 'Failed to delete album');
                                        }
                                      }
                                    }}
                                    style={{
                                      background: 'rgba(220,53,69,0.8)',
                                      border: 'none',
                                      borderRadius: '4px',
                                      padding: '4px 8px',
                                      color: 'white',
                                      cursor: 'pointer',
                                      fontSize: '12px'
                                    }}
                                    title="Delete Album"
                                  >
                                    🗑️ Delete
                                  </button>
                                </div>
                                {/* Show image count */}
                                {albumImages[album.id] && albumImages[album.id].length > 0 && (
                                  <div style={{ 
                                    position: 'absolute', 
                                    bottom: '8px', 
                                    right: '8px',
                                    background: 'rgba(0,0,0,0.7)',
                                    color: 'white',
                                    padding: '4px 8px',
                                    borderRadius: '4px',
                                    fontSize: '11px'
                                  }}>
                                    {albumImages[album.id].length} {albumImages[album.id].length === 1 ? 'image' : 'images'}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                        
                        <button
                          onClick={() => {
                            if (!canCreateAlbum(albums.length)) {
                              alert(getMaxAlbumsError());
                              return;
                            }
                            setNewAlbumFormData({
                              title: '',
                              description: '',
                              imageFile: null,
                              imagePreview: null
                            });
                            setIsNewAlbumModalOpen(true);
                          }}
                          className="submit-button w-button"
                          disabled={!canCreateAlbum(albums.length)}
                          style={!canCreateAlbum(albums.length) ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        >
                          + Create New Album
                        </button>
                        {!canCreateAlbum(albums.length) && (
                          <p className="text_color_grey" style={{ marginTop: '8px', fontSize: '13px' }}>
                            {getMaxAlbumsError()}
                          </p>
                        )}
                      </>
                    )}
                    <div
                      className="w-layout-hflex flex-block-9"
                      style={{
                        alignItems: 'center',
                        gap: '12px',
                        marginTop: '24px',
                        marginBottom: '12px',
                        opacity: (formData.showBookMeButton ?? true) ? 1 : 0.45,
                        pointerEvents: (formData.showBookMeButton ?? true) ? 'auto' : 'none',
                      }}
                    >
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                          gap: '10px',
                          userSelect: 'none',
                          flex: '0 0 auto',
                        }}
                        onClick={(e) => {
                          e.preventDefault();
                          if (!(formData.showBookMeButton ?? true)) return;
                          persistBookMeVisibilityToggle(
                            'showBookMePortfolioSection',
                            'show_book_me_portfolio',
                            'showBookMePortfolioSection'
                          );
                        }}
                      >
                        <div
                          style={{
                            width: '44px',
                            height: '24px',
                            borderRadius: '12px',
                            backgroundColor: (formData.showBookMePortfolioSection ?? true) ? '#783FF3' : '#ccc',
                            position: 'relative',
                            cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                            transition: 'background-color 0.2s',
                            flexShrink: 0,
                          }}
                        >
                          <div
                            style={{
                              width: '20px',
                              height: '20px',
                              borderRadius: '50%',
                              backgroundColor: 'white',
                              position: 'absolute',
                              top: '2px',
                              left: (formData.showBookMePortfolioSection ?? true) ? '22px' : '2px',
                              transition: 'left 0.2s',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            }}
                          />
                        </div>
                      </label>
                      <p style={{ margin: 0 }}>Show Book Me in portfolio section</p>
                    </div>
                    <p className="text_color_grey" style={{ margin: '0 0 16px', fontSize: '13px', maxWidth: '560px' }}>
                      Controls the Book Me button below your image albums on the public page. Turn off the master Book Me switch in Profile settings to hide every Book Me button.
                    </p>
                  </div>
                  
                </div>
              </div>
            )}

            {/* Tab 3: Bookings */}
            {activeTab === 'Tab 3' && (
              <div className="w-tab-pane w--tab-active">
                <div className="w-tabs">
                  <div className="w-tab-menu booking-subtabs" role="tablist" aria-label="Bookings sections">
                    <a 
                      href="#"
                      role="tab"
                      aria-selected={activeBookingTab === 'Tab 1'}
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveBookingTab('Tab 1');
                      }}
                      className={`bookingtabs w-inline-block w-tab-link ${activeBookingTab === 'Tab 1' ? 'w--current' : ''}`}
                    >
                      <svg className="booking-subtab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
                        <path d="M7 2.75a.75.75 0 0 1 .75.75V5h8.5V3.5a.75.75 0 0 1 1.5 0V5H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h1.25V3.5A.75.75 0 0 1 7 2.75M5 9.5v9.5h14V9.5zm3 3h3.5v3.5H8zm5 0H16.5v3.5H13z" />
                      </svg>
                      <span>Bookings</span>
                    </a>
                    <a 
                      href="#"
                      role="tab"
                      aria-selected={activeBookingTab === 'Tab 2'}
                      onClick={(e) => {
                        e.preventDefault();
                        setActiveBookingTab('Tab 2');
                      }}
                      className={`bookingtabs w-inline-block w-tab-link ${activeBookingTab === 'Tab 2' ? 'w--current' : ''}`}
                    >
                      <svg className="booking-subtab-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
                        <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.55-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.69.22l2.39-.96c.5.39 1.04.71 1.62.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.55 1.62-.94l2.39.96c.26.1.55 0 .69-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5" />
                      </svg>
                      <span>Booking Settings</span>
                    </a>
                  </div>
                  <div className="w-tab-content">
                    {activeBookingTab === 'Tab 1' && (
                      <div className={`w-tab-pane ${activeBookingTab === 'Tab 1' ? 'w--tab-active' : ''}`}>
                        <div className="w-layout-vflex flex-block-11">
                          <div className="spacing_48"></div>

                          <div
                            className="dashboard-bookings-mobile-tabs"
                            role="tablist"
                            aria-label="Outgoing or Incoming bookings"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={mobileBookingsListTab === 'outgoing'}
                              className={`dashboard-bookings-mobile-tab ${mobileBookingsListTab === 'outgoing' ? 'is-active' : ''}`}
                              onClick={() => setMobileBookingsListTab('outgoing')}
                            >
                              <span>Outgoing</span>
                              <UnreadMessagesBadge count={unreadOutgoingTotal} className="booking-indicator--nav" />
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={mobileBookingsListTab === 'incoming'}
                              className={`dashboard-bookings-mobile-tab ${mobileBookingsListTab === 'incoming' ? 'is-active' : ''}`}
                              onClick={() => setMobileBookingsListTab('incoming')}
                            >
                              <span>Incoming</span>
                              <NewBookingBadge count={newIncomingCount} className="booking-indicator--nav" />
                              <UnreadMessagesBadge count={unreadIncomingTotal} className="booking-indicator--nav" />
                            </button>
                          </div>

                          <div className={`dashboard-bookings-grid dashboard-bookings-grid--mobile-${mobileBookingsListTab}`}>
                            <div className="dashboard-bookings-panel dashboard-bookings-panel--outgoing" style={{ minWidth: 0, width: '100%', maxWidth: '100%' }}>
                              <h4 className="dashboard-bookings-panel-title" style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600', textAlign: 'left', width: '100%', display: 'flex', alignItems: 'center' }}>
                                Outgoing Bookings
                                <UnreadMessagesBadge count={unreadOutgoingTotal} className="booking-indicator--section" />
                              </h4>
                              <p className="dashboard-bookings-panel-desc" style={{ margin: '0 0 16px 0', color: '#666', fontSize: '14px' }}>Outgoing Bookings will appear here. - Open chat to see more and discuss details</p>
                              {bookingsAsClientLoading ? (
                                <p className="paragraph">Loading...</p>
                              ) : bookingsAsClient.length === 0 ? (
                                <p className="paragraph" style={{ textAlign: 'center' }}>No outgoing bookings sent.</p>
                              ) : (
                                <div style={{ width: '100%' }}>
                                  {outgoingPaged.map((b) => (
                                    <div
                                      key={b.id}
                                      className="dashboard-booking-card-outgoing"
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => {
                                        markBookingOpenedLocally(b.id);
                                        setSelectedBookingForChat({
                                          id: b.id,
                                          name: b.model_display_name || b.model_username || 'Model',
                                          email: b.model_email || b.email || '',
                                          asClient: true,
                                          clientEmail: user?.email || '',
                                          job_type: b.job_type,
                                          dates: b.dates,
                                          location: b.location,
                                          pay_rate: b.pay_rate,
                                          details: b.details,
                                          created_at: b.created_at
                                        });
                                        setBookingChatOpen(true);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          e.currentTarget.click();
                                        }
                                      }}
                                      style={{
                                        padding: '16px',
                                        marginBottom: '12px',
                                        border: '1px solid #e8e8ec',
                                        borderRadius: '8px',
                                        backgroundColor: '#fff',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'flex-start',
                                        flexWrap: 'wrap',
                                        gap: '12px',
                                        width: '100%',
                                        maxWidth: '100%',
                                        boxSizing: 'border-box',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      <div className="dashboard-booking-card-details dashboard-booking-card-details--outgoing" style={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 24px', alignContent: 'start' }}>
                                        <div style={{ marginBottom: '4px', gridColumn: '1 / -1', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                          <strong>{b.model_display_name || b.model_username || 'Model'}</strong>
                                          <span style={{ color: '#666', fontSize: '14px' }}>
                                            {new Date(b.created_at).toLocaleDateString(undefined, {
                                              year: 'numeric',
                                              month: 'short',
                                              day: 'numeric',
                                              hour: '2-digit',
                                              minute: '2-digit'
                                            })}
                                          </span>
                                        </div>

                                        {b.job_type && (
                                          <div style={{ marginBottom: '4px', fontSize: '14px' }}>
                                            <strong>Job Type:</strong> {b.job_type}
                                          </div>
                                        )}

                                        {b.dates && (
                                          <div style={{ marginBottom: '4px', fontSize: '14px' }}>
                                            <strong>Dates:</strong> {b.dates}
                                          </div>
                                        )}

                                        {b.location && (
                                          <div style={{ marginBottom: '4px', fontSize: '14px' }}>
                                            <strong>Location:</strong> {b.location}
                                          </div>
                                        )}

                                        {b.pay_rate && (
                                          <div style={{ marginBottom: '4px', fontSize: '14px' }}>
                                            <strong>Pay Rate:</strong> {formatPayRateDisplay(b.pay_rate)}
                                          </div>
                                        )}

                                        {b.details && (
                                          <div style={{ marginTop: '4px', fontSize: '14px', gridColumn: '1 / -1', whiteSpace: 'pre-wrap' }}>
                                            <strong>Details:</strong> {b.details}
                                          </div>
                                        )}
                                      </div>
                                      <span className="unread-badge-wrap">
                                        <button
                                          type="button"
                                          className="dashboard-booking-open-chat-btn"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            markBookingOpenedLocally(b.id);
                                            setSelectedBookingForChat({
                                              id: b.id,
                                              name: b.model_display_name || b.model_username || 'Model',
                                              email: b.model_email || b.email || '',
                                              asClient: true,
                                              clientEmail: user?.email || '',
                                              job_type: b.job_type,
                                              dates: b.dates,
                                              location: b.location,
                                              pay_rate: b.pay_rate,
                                              details: b.details,
                                              created_at: b.created_at
                                            });
                                            setBookingChatOpen(true);
                                          }}
                                          style={{
                                            padding: '6px 14px',
                                            backgroundColor: '#783FF3',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '4px',
                                            fontSize: '13px',
                                            cursor: 'pointer'
                                          }}
                                        >
                                          Open chat
                                        </button>
                                        <UnreadMessagesBadge count={unreadByBooking[b.id]} className="booking-indicator--chat" />
                                      </span>
                                    </div>
                                  ))}
                                  <BookingsPaginationFooter
                                    page={outgoingBookingsPage}
                                    total={bookingsAsClient.length}
                                    onPageChange={setOutgoingBookingsPage}
                                  />
                                </div>
                              )}
                            </div>

                            <div className="dashboard-bookings-panel dashboard-bookings-panel--incoming" style={{ minWidth: 0, width: '100%', maxWidth: '100%' }}>
                              <h4 className="dashboard-bookings-incoming-title dashboard-bookings-panel-title" style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600', textAlign: 'right', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                                Incoming Bookings
                                <NewBookingBadge count={newIncomingCount} className="booking-indicator--section" />
                                <UnreadMessagesBadge count={unreadIncomingTotal} className="booking-indicator--section" />
                              </h4>
                              <p className="dashboard-bookings-panel-desc" style={{ margin: '0 0 16px 0', color: '#666', fontSize: '14px', textAlign: 'right' }}>Incoming Bookings will appear here. - Open chat to see more and discuss details</p>
                              {bookingsLoading ? (
                                <p className="paragraph">Loading bookings...</p>
                              ) : bookings.length === 0 ? (
                                <p className="paragraph" style={{ textAlign: 'center' }}>No incoming bookings yet.</p>
                              ) : (
                                <div style={{ width: '100%' }}>
                                  {incomingPaged.map((booking) => (
                                <div 
                                  key={booking.id} 
                                  className="dashboard-booking-card-incoming"
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => {
                                    markBookingOpenedLocally(booking.id);
                                    setSelectedBookingForChat(booking);
                                    setBookingChatOpen(true);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      e.currentTarget.click();
                                    }
                                  }}
                                  style={{
                                    padding: '18px 20px',
                                    marginBottom: '14px',
                                    border: '1px solid #e8e8ec',
                                    borderRadius: '10px',
                                    backgroundColor: 'rgba(255,255,255,0.6)',
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                                    width: '100%',
                                    maxWidth: '100%',
                                    boxSizing: 'border-box',
                                    cursor: 'pointer'
                                  }}
                                >
                                  <div className="dashboard-booking-card-incoming-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', gap: '12px' }}>
                                    <div>
                                      <div style={{ fontSize: '16px', fontWeight: '600', color: '#2d2d2d', marginBottom: '4px' }}>
                                        {booking.name}
                                      </div>
                                      <div style={{ fontSize: '13px', color: '#6b6b6b' }}>
                                        {formatBookingClientHandle(booking)}
                                      </div>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                      {(() => {
                                        const badge = getIncomingBookingStatusBadge(
                                          booking,
                                          isBookingOpened(booking.id),
                                          bookingHasMessages(booking.id)
                                        );
                                        if (!badge) return null;
                                        return (
                                          <span style={{
                                            padding: '4px 10px',
                                            borderRadius: '6px',
                                            fontSize: '11px',
                                            fontWeight: '600',
                                            letterSpacing: '0.02em',
                                            backgroundColor: badge.backgroundColor,
                                            color: badge.color
                                          }}>
                                            {badge.label}
                                          </span>
                                        );
                                      })()}
                                    </div>
                                  </div>
                                  <div className="dashboard-booking-card-details dashboard-booking-card-details--incoming" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 20px', fontSize: '13px', color: '#4a4a4a', marginBottom: '10px' }}>
                                    {booking.job_type && <div><span style={{ color: '#888' }}>Job Type</span> · {booking.job_type}</div>}
                                    {booking.dates && <div><span style={{ color: '#888' }}>Dates</span> · {booking.dates}</div>}
                                    {booking.location && <div><span style={{ color: '#888' }}>Location</span> · {booking.location}</div>}
                                    {booking.pay_rate && <div><span style={{ color: '#888' }}>Pay Rate</span> · {formatPayRateDisplay(booking.pay_rate)}</div>}
                                  </div>
                                  {booking.details && (
                                    <div style={{ marginBottom: '12px', padding: '10px 12px', backgroundColor: 'rgba(0,0,0,0.03)', borderRadius: '6px', fontSize: '13px', color: '#555', whiteSpace: 'pre-wrap', borderLeft: '3px solid #ddd' }}>
                                      {booking.details}
                                    </div>
                                  )}
                                  <div
                                    className="dashboard-booking-incoming-footer"
                                    style={{ 
                                    display: 'flex', 
                                    justifyContent: 'space-between', 
                                    alignItems: 'center',
                                    marginTop: '12px',
                                    paddingTop: '12px',
                                    borderTop: '1px solid #eee'
                                  }}>
                                    <span className="dashboard-booking-incoming-footer-date" style={{ fontSize: '12px', color: '#9a9a9a' }}>
                                      {new Date(booking.created_at).toLocaleString(undefined, {
                                        dateStyle: 'short',
                                        timeStyle: 'short'
                                      })}
                                    </span>
                                    <div className="dashboard-booking-incoming-footer-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                      {SHOW_INCOMING_BOOKING_EMAIL_BUTTON && (
                                        <a
                                          href={`mailto:${encodeURIComponent(booking.email)}?subject=${encodeURIComponent('Re: Your booking request')}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          style={{
                                            padding: '6px 14px',
                                            backgroundColor: 'transparent',
                                            color: '#5a6fc7',
                                            border: '1px solid #9badde',
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            fontSize: '12px',
                                            textDecoration: 'none',
                                            fontWeight: '500'
                                          }}
                                        >
                                          Email
                                        </a>
                                      )}
                                      <span className="unread-badge-wrap">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            markBookingOpenedLocally(booking.id);
                                            setSelectedBookingForChat(booking);
                                            setBookingChatOpen(true);
                                          }}
                                          style={{
                                            padding: '6px 14px',
                                            backgroundColor: 'rgba(120, 63, 243, 0.12)',
                                            color: '#5c4d9e',
                                            border: '1px solid rgba(120, 63, 243, 0.35)',
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            fontSize: '12px',
                                            fontWeight: '500'
                                          }}
                                        >
                                          Chat
                                        </button>
                                        {isNewIncomingBooking(booking.id) ? (
                                          <NewBookingBadge className="booking-indicator--chat" showLabel />
                                        ) : (
                                          <UnreadMessagesBadge count={unreadByBooking[booking.id]} className="booking-indicator--chat" />
                                        )}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          if (window.confirm('Are you sure you want to delete this booking?')) {
                                            const result = await deleteBooking(booking.id);
                                            if (result.success) {
                                              setBookings(bookings.filter(b => b.id !== booking.id));
                                            } else {
                                              alert('Failed to delete booking: ' + result.error);
                                            }
                                          }
                                        }}
                                        style={{
                                          padding: '6px 14px',
                                          backgroundColor: 'rgba(183, 28, 28, 0.08)',
                                          color: '#a63d3d',
                                          border: '1px solid rgba(183, 28, 28, 0.25)',
                                          borderRadius: '6px',
                                          cursor: 'pointer',
                                          fontSize: '12px',
                                          fontWeight: '500'
                                        }}
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                  ))}
                                  <BookingsPaginationFooter
                                    page={incomingBookingsPage}
                                    total={bookings.length}
                                    onPageChange={setIncomingBookingsPage}
                                    alignEnd
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    {activeBookingTab === 'Tab 2' && (
                      <div className={`w-tab-pane ${activeBookingTab === 'Tab 2' ? 'w--tab-active' : ''}`}>
                        <div className="w-layout-vflex flex-block-8">
                          <div className="w-layout-hflex flex-block-9" style={{ display: 'none' }}>
                            <img width="50" height="Auto" alt="" src="/images/smSwitch.png" loading="lazy" />
                            <p>Enable Bookings Widget</p>
                          </div>
                          <h3>Bookings Settings</h3>
                          <div className="settingssection">
                            <div className="w-form">
                              <form
                                noValidate
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void saveBookingsSettings();
                                }}
                              >
                                <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); void persistBookingsWidgetToggle(); }}>
                                    <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.enableBookingsTitle ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0 }}>
                                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.enableBookingsTitle ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                                    </div>
                                    <p style={{ margin: 0 }}>Enable Booking Section</p>
                                  </label>
                                </div>
                                <p className="text_color_grey" style={{ margin: '8px 0 16px', fontSize: '13px', maxWidth: '560px' }}>
                                  Shows or hides the BOOKINGS block on your public page (title, booking stats, description, tags). Book Me is controlled separately.
                                </p>
                                <div
                                  className="w-layout-hflex flex-block-9"
                                  style={{
                                    alignItems: 'center',
                                    gap: '12px',
                                    marginTop: '8px',
                                    marginBottom: '8px',
                                    opacity: (formData.showBookMeButton ?? true) ? 1 : 0.45,
                                    pointerEvents: (formData.showBookMeButton ?? true) ? 'auto' : 'none',
                                  }}
                                >
                                  <label
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                                      gap: '10px',
                                      userSelect: 'none',
                                      flex: '0 0 auto',
                                    }}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      if (!(formData.showBookMeButton ?? true)) return;
                                      persistBookMeVisibilityToggle(
                                        'showBookMeLinksSection',
                                        'show_book_me_links_section',
                                        'showBookMeLinksSection'
                                      );
                                    }}
                                  >
                                    <div
                                      style={{
                                        width: '44px',
                                        height: '24px',
                                        borderRadius: '12px',
                                        backgroundColor: (formData.showBookMeLinksSection ?? true) ? '#783FF3' : '#ccc',
                                        position: 'relative',
                                        cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                                        transition: 'background-color 0.2s',
                                        flexShrink: 0,
                                      }}
                                    >
                                      <div
                                        style={{
                                          width: '20px',
                                          height: '20px',
                                          borderRadius: '50%',
                                          backgroundColor: 'white',
                                          position: 'absolute',
                                          top: '2px',
                                          left: (formData.showBookMeLinksSection ?? true) ? '22px' : '2px',
                                          transition: 'left 0.2s',
                                          boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                                        }}
                                      />
                                    </div>
                                  </label>
                                  <p style={{ margin: 0 }}>Show Book Me in bookings section</p>
                                </div>
                                <p className="text_color_grey" style={{ margin: '0 0 16px', fontSize: '13px', maxWidth: '560px' }}>
                                  Applies on your public page below the bookings block (title, booking stats, description, tags). Turn off the master Book Me switch in Profile settings to hide every Book Me button.
                                </p>
                              </form>
                              <div className="spacing_24"></div>
                              <h3>Booking Stats</h3>
                              <form
                                noValidate
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void saveBookingStats();
                                }}
                              >
                                <div
                                  className="stats_wrap"
                                  style={{
                                    margin: '8px 0 20px',
                                    width: '100%',
                                    maxWidth: '100%',
                                  }}
                                >
                                  <div className="stat_item">
                                    <div className="stat_title">HOMETOWN CITY</div>
                                    <div className="stat_descript">{formData.hometown?.trim() || '—'}</div>
                                  </div>
                                  <div className="stat_item">
                                    <div className="stat_title">TRAVEL LIMIT</div>
                                    <div className="stat_descript">
                                      {formatTravelLimitLabel(formData.travelLimit) || '—'}
                                    </div>
                                  </div>
                                  <div className="stat_item">
                                    <div className="stat_title">TFP ACCEPTED</div>
                                    <div className="stat_descript">
                                      {formatTfpAcceptedLabel(formData.tfpAccepted) || '—'}
                                    </div>
                                  </div>
                                  <div className="stat_item">
                                    <div className="stat_title">REPRESENTATION</div>
                                    <div className="stat_descript">
                                      {formatRepresentationLabel(formData.representationStatus) || '—'}
                                    </div>
                                  </div>
                                </div>
                                <label htmlFor="hometown">Hometown</label>
                                <input
                                  className="w-input"
                                  maxLength="256"
                                  name="hometown"
                                  id="hometown"
                                  placeholder="I.e. Miami"
                                  type="text"
                                  value={formData.hometown}
                                  onChange={handleInputChange}
                                />
                                <label htmlFor="travelLimit">Travel Limit</label>
                                <select
                                  id="travelLimit"
                                  name="travelLimit"
                                  className="dropdowntxt w-select"
                                  value={formData.travelLimit}
                                  onChange={handleInputChange}
                                >
                                  <option value="">Select one...</option>
                                  {TRAVEL_LIMIT_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                                <label htmlFor="tfpAccepted">TFP Accepted</label>
                                <select
                                  id="tfpAccepted"
                                  name="tfpAccepted"
                                  className="dropdowntxt w-select"
                                  value={formData.tfpAccepted}
                                  onChange={handleInputChange}
                                >
                                  <option value="">Select one...</option>
                                  {TFP_ACCEPTED_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                                <label htmlFor="representationStatus">Representation</label>
                                <select
                                  id="representationStatus"
                                  name="representationStatus"
                                  className="dropdowntxt w-select"
                                  value={formData.representationStatus}
                                  onChange={handleInputChange}
                                >
                                  <option value="">Select one...</option>
                                  {REPRESENTATION_STATUS_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                                <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); setFormData(prev => ({ ...prev, showHometown: !(prev.showHometown ?? true) })); }}>
                                    <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showHometown ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0 }}>
                                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showHometown ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                                    </div>
                                    <p style={{ margin: 0 }}>Show Booking Stats</p>
                                  </label>
                                </div>
                                <button type="submit" className="submit-button w-button">
                                  Save Booking Stats
                                </button>
                              </form>
                              <div className="spacing_24"></div>
                              <h3>Booking Information</h3>
                              <form
                                noValidate
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void saveBookingsSettings();
                                }}
                              >
                                <label htmlFor="bookingDescription">Booking Request Description</label>
                                <textarea 
                                  id="bookingDescription" 
                                  name="bookingDescription" 
                                  maxLength="5000" 
                                  placeholder="Example Text" 
                                  className="w-input"
                                  value={formData.bookingDescription}
                                  onChange={handleInputChange}
                                />
                                <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); setFormData(prev => ({ ...prev, showRequestDescription: !(prev.showRequestDescription ?? true) })); }}>
                                    <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showRequestDescription ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0 }}>
                                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showRequestDescription ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                                    </div>
                                    <p style={{ margin: 0 }}>Show Request Description</p>
                                  </label>
                                </div>
                                <div className="spacing_24"></div>
                                <div style={{ fontWeight: 700, fontSize: '16px', marginBottom: '12px', color: '#111' }}>Available For</div>
                                <p style={{ margin: '0 0 14px 0', fontSize: '13px', color: '#666' }}>
                                  These tags appear on your public page and as Job Type options in the Book Me popup. Click Save to apply.
                                </p>
                                <div
                                  role="group"
                                  aria-label="Available for booking types"
                                  style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: '10px',
                                    marginBottom: '16px',
                                  }}
                                >
                                  {BOOKING_AVAILABLE_FOR_OPTIONS.map(({ id, label }) => {
                                    const selected = (formData.availableForTags || []).includes(id);
                                    const iconColor = selected ? '#ffffff' : '#4b5563';
                                    return (
                                      <label
                                        key={id}
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '8px',
                                          padding: '10px 16px',
                                          borderRadius: '999px',
                                          cursor: 'pointer',
                                          fontWeight: 600,
                                          fontSize: '14px',
                                          userSelect: 'none',
                                          backgroundColor: selected ? '#783FF3' : '#d1d5db',
                                          color: selected ? '#fff' : '#374151',
                                          border: selected ? '2px solid transparent' : '2px solid #9ca3af',
                                          transition: 'background-color 0.2s, color 0.2s, border-color 0.2s',
                                        }}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={selected}
                                          onChange={() => toggleAvailableForTag(id)}
                                          style={{ position: 'absolute', opacity: 0, width: 1, height: 1, margin: 0 }}
                                        />
                                        <span>{label}</span>
                                        <BookingAvailableForIcon type={id} color={iconColor} />
                                      </label>
                                    );
                                  })}
                                </div>
                                <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                                  <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', gap: '10px', userSelect: 'none', flex: '0 0 auto' }} onClick={(e) => { e.preventDefault(); setFormData(prev => ({ ...prev, showAvailableFor: !(prev.showAvailableFor ?? true) })); }}>
                                    <div style={{ width: '44px', height: '24px', borderRadius: '12px', backgroundColor: (formData.showAvailableFor ?? true) ? '#783FF3' : '#ccc', position: 'relative', cursor: 'pointer', transition: 'background-color 0.2s', flexShrink: 0 }}>
                                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: 'white', position: 'absolute', top: '2px', left: (formData.showAvailableFor ?? true) ? '22px' : '2px', transition: 'left 0.2s', boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }} />
                                    </div>
                                    <p style={{ margin: 0 }}>Show Available For on public profile</p>
                                  </label>
                                </div>
                                <button type="submit" className="submit-button w-button">
                                  Save
                                </button>
                              </form>
                              <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                                <div>Thank you! Your submission has been received!</div>
                              </div>
                              <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                                <div>Oops! Something went wrong while submitting the form.</div>
                              </div>
                            </div>
                          </div>
                          <div className="spacing_24"></div>
                          <div className="modelpopup" style={{ display: 'none' }}>
                            <h3>Edit Job Request Form</h3>
                            <div className="w-form">
                              <div className="spacing_24"></div>
                              <p className="text_color_grey text_width_medium">Select a job type ⤵</p>
                              <div className="spacing_24"></div>
                              <div className="w-layout-hflex flex-block-4">
                                <a href="#" className="flex_wrapper flex_distribute link_block small_choice w-inline-block">
                                  <div>Photoshoot</div>
                                  <div className="icon_24x24 w-embed">
                                    <svg className="w-6 h-6 text-gray-800 dark:text-white" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">
                                      <path stroke="currentColor" strokeLinejoin="round" strokeWidth="2" d="M4 18V8a1 1 0 0 1 1-1h1.5l1.707-1.707A1 1 0 0 1 8.914 5h6.172a1 1 0 0 1 .707.293L17.5 7H19a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"></path>
                                      <path stroke="currentColor" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"></path>
                                    </svg>
                                  </div>
                                </a>
                                <a href="#" className="flex_wrapper flex_distribute link_block small_choice w-inline-block">
                                  <div>Acting</div>
                                  <div className="icon_24x24 w-embed">
                                    <svg className="w-6 h-6 text-gray-800 dark:text-white" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">
                                      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 6H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1Zm7 11-6-2V9l6-2v10Z"></path>
                                    </svg>
                                  </div>
                                </a>
                                <a href="#" className="flex_wrapper flex_distribute link_block small_choice w-inline-block">
                                  <div>Runway</div>
                                  <div className="icon_24x24 w-embed">
                                    <svg className="w-6 h-6 text-gray-800 dark:text-white" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">
                                      <path stroke="currentColor" strokeLinejoin="round" strokeWidth="2" d="M9 5h-.16667c-.86548 0-1.70761.28071-2.4.8L3.5 8l2 3.5L8 10v9h8v-9l2.5 1.5 2-3.5-2.9333-2.2c-.6924-.51929-1.5346-.8-2.4-.8H15M9 5c0 1.5 1.5 3 3 3s3-1.5 3-3M9 5h6"></path>
                                    </svg>
                                  </div>
                                </a>
                                <a href="#" className="flex_wrapper flex_distribute link_block small_choice w-inline-block">
                                  <div>Promo</div>
                                  <div className="icon_24x24 w-embed">
                                    <svg className="w-6 h-6 text-gray-800 dark:text-white" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 24 24">
                                      <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 9H5a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h6m0-6v6m0-6 5.419-3.87A1 1 0 0 1 18 5.942v12.114a1 1 0 0 1-1.581.814L11 15m7 0a3 3 0 0 0 0-6M6 15h3v5H6v-5Z"></path>
                                    </svg>
                                  </div>
                                </a>
                              </div>
                              <form onSubmit={(e) => handleSubmit(e, 'job-request')}>
                                <label htmlFor="jobTitle">Job Title</label>
                                <input 
                                  className="w-input" 
                                  maxLength="256" 
                                  name="jobTitle" 
                                  placeholder="i.e Fashion Designer Photoshoot" 
                                  type="text" 
                                  id="jobTitle"
                                />
                                <label htmlFor="datesRequesting">Dates Requesting</label>
                                <input 
                                  className="w-input" 
                                  maxLength="256" 
                                  name="datesRequesting" 
                                  placeholder="Dates" 
                                  type="text" 
                                  id="datesRequesting"
                                />
                                <label htmlFor="cityCountry">City/Country</label>
                                <input 
                                  className="w-input" 
                                  maxLength="256" 
                                  name="cityCountry" 
                                  placeholder="Name of City/Country" 
                                  type="text" 
                                  id="cityCountry"
                                />
                                <label htmlFor="payRate">Budget</label>
                                <input 
                                  className="w-input" 
                                  maxLength="256" 
                                  name="offerAmount" 
                                  placeholder="Pay rate for job" 
                                  type="text" 
                                  id="offerAmount"
                                />
                                <select id="currency" name="currency" className="dropdowntxt w-select" defaultValue="USD">
                                  {PAY_CURRENCIES.map((currency) => (
                                    <option key={currency.value} value={currency.value}>
                                      {currency.label}
                                    </option>
                                  ))}
                                </select>
                                <select id="payRate" name="payRate" className="dropdowntxt w-select">
                                  <option value="">Select one...</option>
                                  {PAY_RATE_TYPES.map((rate) => (
                                    <option key={rate.value} value={rate.value}>
                                      {rate.label}
                                    </option>
                                  ))}
                                </select>
                                <label htmlFor="jobDetails">Job Details</label>
                                <textarea 
                                  id="jobDetails" 
                                  name="jobDetails" 
                                  maxLength="5000" 
                                  placeholder="Description of project" 
                                  className="w-input"
                                />
                                <input type="submit" className="submit-button w-button" value="Submit" />
                              </form>
                              <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                                <div>Thank you! Your submission has been received!</div>
                              </div>
                              <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                                <div>Oops! Something went wrong while submitting the form.</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Custom Links */}
            {activeTab === 'Tab 4' && (
              <div className="w-tab-pane w--tab-active">
                <div className="w-layout-vflex flex-block-8">
                  <div style={{ display: 'none' }}>
                    <div className="w-layout-hflex flex-block-9">
                      <img width="50" height="Auto" alt="" src="/images/smSwitch.png" loading="lazy" />
                      <p>Show Custom Links Widget</p>
                    </div>
                  </div>
                  <div className="spacing_24"></div>
                  <h3>Custom Links Settings</h3>
                  <div className="w-layout-hflex flex-block-9" style={{ alignItems: 'center', gap: '12px' }}>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        cursor: 'pointer',
                        gap: '10px',
                        userSelect: 'none',
                        flex: '0 0 auto'
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        void persistLinksVisibilityToggle(
                          'showCustomLinksTitle',
                          'show_custom_links_title',
                          'showCustomLinksTitle'
                        );
                      }}
                    >
                      <div
                        style={{
                          width: '44px',
                          height: '24px',
                          borderRadius: '12px',
                          backgroundColor: (formData.showCustomLinksTitle ?? true) ? '#783FF3' : '#ccc',
                          position: 'relative',
                          cursor: 'pointer',
                          transition: 'background-color 0.2s',
                          flexShrink: 0
                        }}
                      >
                        <div
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: 'white',
                            position: 'absolute',
                            top: '2px',
                            left: (formData.showCustomLinksTitle ?? true) ? '22px' : '2px',
                            transition: 'left 0.2s',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                          }}
                        />
                      </div>
                    </label>
                    <p style={{ margin: 0 }}>Show Custom Links</p>
                  </div>
                  <div
                    className="w-layout-hflex flex-block-9"
                    style={{
                      alignItems: 'center',
                      gap: '12px',
                      marginTop: '12px',
                      opacity: (formData.showBookMeButton ?? true) ? 1 : 0.45,
                      pointerEvents: (formData.showBookMeButton ?? true) ? 'auto' : 'none',
                    }}
                  >
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                        gap: '10px',
                        userSelect: 'none',
                        flex: '0 0 auto',
                      }}
                      onClick={(e) => {
                        e.preventDefault();
                        if (!(formData.showBookMeButton ?? true)) return;
                        persistBookMeVisibilityToggle(
                          'showBookMeCustomLinksSection',
                          'show_book_me_custom_links_section',
                          'showBookMeCustomLinksSection'
                        );
                      }}
                    >
                      <div
                        style={{
                          width: '44px',
                          height: '24px',
                          borderRadius: '12px',
                          backgroundColor: (formData.showBookMeCustomLinksSection ?? true) ? '#783FF3' : '#ccc',
                          position: 'relative',
                          cursor: (formData.showBookMeButton ?? true) ? 'pointer' : 'default',
                          transition: 'background-color 0.2s',
                          flexShrink: 0,
                        }}
                      >
                        <div
                          style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            backgroundColor: 'white',
                            position: 'absolute',
                            top: '2px',
                            left: (formData.showBookMeCustomLinksSection ?? true) ? '22px' : '2px',
                            transition: 'left 0.2s',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                          }}
                        />
                      </div>
                    </label>
                    <p style={{ margin: 0 }}>Show Book Me in My Links section</p>
                  </div>
                  <p className="text_color_grey" style={{ margin: '8px 0 0', fontSize: '13px', maxWidth: '520px' }}>
                    Appears below your custom link buttons on the public page. Turn off the master Book Me switch in Profile settings to hide all Book Me buttons.
                  </p>
                  <div className="spacing_24"></div>
                  
                  {/* Existing Links List */}
                  {customLinksLoading ? (
                    <p className="text_color_grey">Loading links...</p>
                  ) : (
                    <>
                      {customLinks.length === 0 ? (
                        <div className="settingssection" style={{ marginBottom: '24px', textAlign: 'center', padding: '40px' }}>
                          <h4 style={{ marginBottom: '16px' }}>My Links</h4>
                          <p className="text_color_grey">No links added yet.</p>
                        </div>
                      ) : (
                        <div className="settingssection" style={{ marginBottom: '24px' }}>
                          <h4>My Links</h4>
                          <div className="spacing_16"></div>
                          {customLinks.map((link) => (
                            <div 
                              key={link.id} 
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '12px',
                                marginBottom: '8px',
                                background: '#f5f5f5',
                                borderRadius: '8px'
                              }}
                            >
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                                  {link.icon_url && (
                                    <img 
                                      src={link.icon_url} 
                                      alt="" 
                                      style={{ width: '20px', height: '20px', marginRight: '8px', verticalAlign: 'middle' }}
                                      onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                  )}
                                  {link.title}
                                </div>
                                <div style={{ fontSize: '12px', color: '#666' }}>
                                  <a href={link.url} target="_blank" rel="noopener noreferrer" style={{ color: '#007bff' }}>
                                    {link.url}
                                  </a>
                                </div>
                                <div style={{ fontSize: '11px', color: '#999', marginTop: '4px' }}>
                                  {link.enabled ? '✓ Enabled' : '✗ Disabled'}
                                </div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <label
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    cursor: 'pointer',
                                    gap: '6px',
                                    userSelect: 'none',
                                    flexShrink: 0
                                  }}
                                  title={link.enabled ? 'Disable link' : 'Enable link'}
                                  onClick={async (e) => {
                                    e.preventDefault();
                                    const newEnabled = !(link.enabled !== false);
                                    const prevLinks = [...customLinks];
                                    setCustomLinks(prev =>
                                      prev.map(l => l.id === link.id ? { ...l, enabled: newEnabled } : l)
                                    );
                                    const result = await updateCustomLink(link.id, { enabled: newEnabled });
                                    if (!result.success) {
                                      setCustomLinks(prevLinks);
                                      alert(result.error || 'Failed to update link');
                                    }
                                  }}
                                >
                                  <div
                                    style={{
                                      width: '40px',
                                      height: '22px',
                                      borderRadius: '11px',
                                      backgroundColor: (link.enabled !== false) ? '#783FF3' : '#ccc',
                                      position: 'relative',
                                      cursor: 'pointer',
                                      transition: 'background-color 0.2s',
                                      flexShrink: 0
                                    }}
                                  >
                                    <div
                                      style={{
                                        width: '18px',
                                        height: '18px',
                                        borderRadius: '50%',
                                        backgroundColor: 'white',
                                        position: 'absolute',
                                        top: '2px',
                                        left: (link.enabled !== false) ? '20px' : '2px',
                                        transition: 'left 0.2s',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.2)'
                                      }}
                                    />
                                  </div>
                                  <span style={{ fontSize: '12px', color: '#555' }}>Enable</span>
                                </label>
                                <button
                                  onClick={() => {
                                    setEditingCustomLink(link);
                                    setCustomLinkFormData({
                                      title: link.title,
                                      url: link.url,
                                      icon_url: link.icon_url || '',
                                      enabled: link.enabled
                                    });
                                    setIsCustomLinkModalOpen(true);
                                  }}
                                  style={{
                                    padding: '6px 12px',
                                    background: '#007bff',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '12px'
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={async () => {
                                    if (window.confirm('Are you sure you want to delete this link?')) {
                                      const result = await deleteCustomLink(link.id);
                                      if (result.success) {
                                        // Reload links
                                        const reloadResult = await getCustomLinks();
                                        if (reloadResult.success) {
                                          setCustomLinks(reloadResult.data || []);
                                        }
                                      } else {
                                        alert(result.error || 'Failed to delete link');
                                      }
                                    }
                                  }}
                                  style={{
                                    padding: '6px 12px',
                                    background: '#dc3545',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '4px',
                                    cursor: 'pointer',
                                    fontSize: '12px'
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      <div className="linkpanel">
                        <div className="w-form">
                          <div className="spacing_24"></div>
                          <button
                            onClick={() => {
                              setEditingCustomLink(null);
                              setCustomLinkFormData({
                                title: '',
                                url: '',
                                icon_url: '',
                                enabled: true
                              });
                              setIsCustomLinkModalOpen(true);
                            }}
                            className="submit-button w-button"
                            style={{ marginBottom: '24px' }}
                          >
                            {customLinks.length === 0 ? 'Add Your First Link' : '+ Add New Link'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Tab 5: Account Settings */}
            {activeTab === 'Tab 5' && (
              <div className="w-tab-pane w--tab-active">
                <div className="w-layout-vflex flex-block-8">
                  <div className="settingssection">
                    <h3>Account Settings</h3>
                    <div className="w-form">
                      <div className="spacing_24"></div>
                      <form onSubmit={(e) => handleSubmit(e, 'account')}>
                        <label htmlFor="email">Email Address</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="email" 
                          placeholder="Enter Email Address" 
                          type="email" 
                          id="email"
                          value={formData.email}
                          onChange={handleInputChange}
                          required
                        />
                        <label htmlFor="password">Change Password</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="password" 
                          placeholder="Enter Password" 
                          type="password" 
                          id="password"
                          value={formData.password}
                          onChange={handleInputChange}
                          required
                        />
                        <label htmlFor="confirmPassword">Confirm Password</label>
                        <input 
                          className="w-input" 
                          maxLength="256" 
                          name="confirmPassword" 
                          placeholder="Enter Password" 
                          type="password" 
                          id="confirmPassword"
                          value={formData.confirmPassword}
                          onChange={handleInputChange}
                          required
                        />
                        <input type="submit" className="submit-button w-button" value="Save" />
                      </form>
                      <div className="w-form-done" tabIndex="-1" role="region" aria-label="Email Form success">
                        <div>Thank you! Your submission has been received!</div>
                      </div>
                      <div className="w-form-fail" tabIndex="-1" role="region" aria-label="Email Form failure">
                        <div>Oops! Something went wrong while submitting the form.</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      
      <div className="section footer_sec">
        <div className="content_wrapper content_align_center">
          <div className="spacing_24"></div>
          <div className="spacing_48"></div>
          <div className="text_wrapper text_align_center">
            <p className="text_color_grey text_width_medium"><strong>©</strong>2026 Portfolio-In-Link</p>
          </div>
          <div className="spacing_24"></div>
        </div>
      </div>

      {/* Portfolio Album Modal */}
      {isPortfolioModalOpen && (
        <div 
          className="modal-overlay" 
          onClick={() => setIsPortfolioModalOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div 
            className="modal-content" 
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3>{editingAlbum ? 'Edit Album' : 'Add New Album'}</h3>
              <button
                onClick={() => setIsPortfolioModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px'
                }}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!portfolioFormData.imageFile && !portfolioFormData.imagePreview && !editingAlbum) {
                  alert('Please select an image');
                  return;
                }

                const result = editingAlbum
                  ? await updatePortfolioAlbum(editingAlbum.id, {
                      title: portfolioFormData.title,
                      description: portfolioFormData.description,
                      tag: portfolioFormData.tag,
                      imageFile: portfolioFormData.imageFile
                    })
                  : await uploadPortfolioAlbum({
                      title: portfolioFormData.title,
                      description: portfolioFormData.description,
                      tag: portfolioFormData.tag,
                      imageFile: portfolioFormData.imageFile
                    });

                if (result.success) {
                  setIsPortfolioModalOpen(false);
                  setPortfolioFormData({
                    title: '',
                    description: '',
                    tag: 'Fashion',
                    imageFile: null,
                    imagePreview: null
                  });
                  setEditingAlbum(null);
                } else {
                  alert(result.error || 'Failed to save album');
                }
              }}
            >
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="albumTitle">Title</label>
                <input
                  type="text"
                  id="albumTitle"
                  className="w-input"
                  value={portfolioFormData.title}
                  onChange={(e) => setPortfolioFormData({ ...portfolioFormData, title: e.target.value })}
                  placeholder="Album Title"
                  maxLength={25}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="albumTag">Tag/Category</label>
                <select
                  id="albumTag"
                  className="w-select"
                  value={portfolioFormData.tag}
                  onChange={(e) => setPortfolioFormData({ ...portfolioFormData, tag: e.target.value })}
                  required
                >
                  <option value="Fashion">Fashion</option>
                  <option value="Glamour">Glamour</option>
                  <option value="Commercial">Commercial</option>
                  <option value="Editorial">Editorial</option>
                  <option value="Beauty">Beauty</option>
                  <option value="Swimwear">Swimwear</option>
                  <option value="Print">Print</option>
                  <option value="Portfolio">Portfolio</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="albumDescription">Description</label>
                <textarea
                  id="albumDescription"
                  className="w-input"
                  value={portfolioFormData.description}
                  onChange={(e) => setPortfolioFormData({ ...portfolioFormData, description: e.target.value })}
                  placeholder="Album Description"
                  maxLength={100}
                  rows="3"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="albumImage">Image {editingAlbum && '(leave empty to keep current)'}</label>
                <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 8px' }}>{MAX_IMAGE_SIZE_HINT}</p>
                <input
                  type="file"
                  id="albumImage"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) {
                      const sizeCheck = validateImageFileSize(file);
                      if (!sizeCheck.valid) {
                        alert(sizeCheck.error);
                        e.target.value = '';
                        return;
                      }
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        setPortfolioFormData({
                          ...portfolioFormData,
                          imageFile: file,
                          imagePreview: reader.result
                        });
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  required={!editingAlbum}
                />
                {portfolioFormData.imagePreview && (
                  <img
                    src={portfolioFormData.imagePreview}
                    alt="Preview"
                    style={{
                      width: '100%',
                      maxHeight: '300px',
                      objectFit: 'cover',
                      marginTop: '12px',
                      borderRadius: '8px'
                    }}
                  />
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => setIsPortfolioModalOpen(false)}
                  style={{
                    padding: '12px 24px',
                    background: '#f5f5f5',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="submit-button w-button"
                  style={{ flex: 1 }}
                >
                  {editingAlbum ? 'Update Album' : 'Add Album'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Album Modal (New API) */}
      {isNewAlbumModalOpen && (
        <div 
          className="modal-overlay" 
          onClick={() => setIsNewAlbumModalOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div 
            className="modal-content" 
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3>Create New Album</h3>
              <button
                onClick={() => setIsNewAlbumModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px'
                }}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                
                if (!newAlbumFormData.title || newAlbumFormData.title.trim().length === 0) {
                  alert('Please enter an album title');
                  return;
                }

                if (!canCreateAlbum(albums.length)) {
                  alert(getMaxAlbumsError());
                  return;
                }

                // Step 1: Create album
                const albumResult = await createAlbum({
                  title: newAlbumFormData.title,
                  description: newAlbumFormData.description || null
                });

                if (!albumResult.success) {
                  alert(albumResult.error || 'Failed to create album');
                  return;
                }

                const albumId = albumResult.data.id;
                console.log('Album created with ID:', albumId);

                // Step 2: Upload image if provided
                if (newAlbumFormData.imageFile) {
                  const imageResult = await uploadImageToAlbum(
                    albumId,
                    newAlbumFormData.imageFile,
                    null,
                    newAlbumFormData.displaySize || 'L'
                  );
                  if (!imageResult.success) {
                    alert(`Album created but image upload failed: ${imageResult.error}`);
                  } else {
                    console.log('Image uploaded successfully');
                  }
                }

                // Reload all albums and images
                setAlbumsLoading(true);
                const reloadResult = await getAlbums(user?.id);
                console.log('Reload albums result:', reloadResult);
                
                if (reloadResult.success) {
                  const albumsData = reloadResult.data || [];
                  console.log('Loaded albums:', albumsData.length);
                  setAlbums(albumsData);
                  
                  // Load images for all albums
                  const imagesPromises = albumsData.map(async (album) => {
                    const imagesResult = await getAlbumImages(album.id);
                    return { albumId: album.id, images: imagesResult.success ? imagesResult.data : [] };
                  });
                  
                  const imagesResults = await Promise.all(imagesPromises);
                  const imagesMap = {};
                  imagesResults.forEach(({ albumId, images }) => {
                    imagesMap[albumId] = images;
                  });
                  setAlbumImages(imagesMap);
                  console.log('Loaded images for albums:', Object.keys(imagesMap).length);
                } else {
                  console.error('Failed to reload albums:', reloadResult.error);
                  alert('Album created but failed to reload list. Please refresh the page.');
                }
                
                setAlbumsLoading(false);

                setIsNewAlbumModalOpen(false);
                setNewAlbumFormData({
                  title: '',
                  description: '',
                  imageFile: null,
                  imagePreview: null,
                  displaySize: 'L'
                });
              }}
            >
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="newAlbumTitle">Title *</label>
                <input
                  type="text"
                  id="newAlbumTitle"
                  className="w-input"
                  value={newAlbumFormData.title}
                  onChange={(e) => setNewAlbumFormData({ ...newAlbumFormData, title: e.target.value })}
                  placeholder="Album Title"
                  maxLength={25}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="newAlbumDescription">Description</label>
                <textarea
                  id="newAlbumDescription"
                  className="w-input"
                  value={newAlbumFormData.description}
                  onChange={(e) => setNewAlbumFormData({ ...newAlbumFormData, description: e.target.value })}
                  placeholder="Album Description (optional)"
                  maxLength={100}
                  rows="3"
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="newAlbumImage">Cover Image (optional - can add later)</label>
                <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 8px' }}>{MAX_IMAGE_SIZE_HINT}</p>
                <input
                  type="file"
                  id="newAlbumImage"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) {
                      const sizeCheck = validateImageFileSize(file);
                      if (!sizeCheck.valid) {
                        alert(sizeCheck.error);
                        e.target.value = '';
                        return;
                      }
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        setNewAlbumFormData({
                          ...newAlbumFormData,
                          imageFile: file,
                          imagePreview: reader.result
                        });
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                />
                {newAlbumFormData.imagePreview && (
                  <img
                    src={newAlbumFormData.imagePreview}
                    alt="Preview"
                    style={{
                      width: '100%',
                      maxHeight: '300px',
                      objectFit: 'cover',
                      marginTop: '12px',
                      borderRadius: '8px'
                    }}
                  />
                )}
              </div>

              <DisplaySizePicker
                value={newAlbumFormData.displaySize}
                onChange={(displaySize) => setNewAlbumFormData({ ...newAlbumFormData, displaySize })}
                label="Cover image size in album gallery"
              />

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => setIsNewAlbumModalOpen(false)}
                  style={{
                    padding: '12px 24px',
                    background: '#f5f5f5',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="submit-button w-button"
                  style={{ flex: 1 }}
                >
                  Create Album
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Album Title & Description Modal */}
      {isEditAlbumModalOpen && editAlbumFormData.id && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!editAlbumSaving) {
              setIsEditAlbumModalOpen(false);
              setEditAlbumFormData({ id: null, title: '', description: '' });
            }
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ margin: 0 }}>Edit Album</h3>
              <button
                type="button"
                onClick={() => {
                  if (!editAlbumSaving) {
                    setIsEditAlbumModalOpen(false);
                    setEditAlbumFormData({ id: null, title: '', description: '' });
                  }
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px'
                }}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editAlbumFormData.title || editAlbumFormData.title.trim().length === 0) {
                  alert('Please enter an album title');
                  return;
                }
                setEditAlbumSaving(true);
                const result = await updateAlbum(editAlbumFormData.id, {
                  title: editAlbumFormData.title,
                  description: editAlbumFormData.description || null
                });
                setEditAlbumSaving(false);
                if (!result.success) {
                  alert(result.error || 'Failed to update album');
                  return;
                }
                const reloadResult = await getAlbums(user?.id);
                if (reloadResult.success) {
                  setAlbums(reloadResult.data || []);
                  if (viewingAlbum?.id === editAlbumFormData.id) {
                    const updated = (reloadResult.data || []).find((a) => a.id === editAlbumFormData.id);
                    if (updated) setViewingAlbum(updated);
                  }
                }
                setIsEditAlbumModalOpen(false);
                setEditAlbumFormData({ id: null, title: '', description: '' });
              }}
            >
              <div style={{ marginBottom: '16px' }}>
                <label htmlFor="editAlbumTitle" style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                  Album Title
                </label>
                <input
                  id="editAlbumTitle"
                  className="w-input"
                  type="text"
                  maxLength={25}
                  required
                  disabled={editAlbumSaving}
                  value={editAlbumFormData.title}
                  onChange={(e) => setEditAlbumFormData({ ...editAlbumFormData, title: e.target.value })}
                  placeholder="Album title"
                />
              </div>
              <div style={{ marginBottom: '16px' }}>
                <label htmlFor="editAlbumDescription" style={{ display: 'block', marginBottom: '8px', fontWeight: 500 }}>
                  Description
                </label>
                <textarea
                  id="editAlbumDescription"
                  className="w-input"
                  maxLength={100}
                  rows={4}
                  disabled={editAlbumSaving}
                  value={editAlbumFormData.description}
                  onChange={(e) => setEditAlbumFormData({ ...editAlbumFormData, description: e.target.value })}
                  placeholder="Album description (optional)"
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  disabled={editAlbumSaving}
                  onClick={() => {
                    setIsEditAlbumModalOpen(false);
                    setEditAlbumFormData({ id: null, title: '', description: '' });
                  }}
                  style={{
                    padding: '12px 24px',
                    background: '#f5f5f5',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="submit-button w-button"
                  disabled={editAlbumSaving}
                  style={{ flex: 1 }}
                >
                  {editAlbumSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Image to Album Modal */}
      {isUploadImageModalOpen && selectedAlbumId && (
        <div 
          className="modal-overlay" 
          onClick={() => setIsUploadImageModalOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div 
            className="modal-content" 
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h3 style={{ margin: 0 }}>Upload Image to Album</h3>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#666' }}>
                  {(albumImages[selectedAlbumId]?.length || 0)} / {MAX_IMAGES_PER_ALBUM} images
                </p>
              </div>
              <button
                onClick={() => {
                  setIsUploadImageModalOpen(false);
                  setSelectedAlbumId(null);
                  setUploadImageFile(null);
                  setUploadImagePreview(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px'
                }}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                
                if (!uploadImageFile) {
                  alert('Please select an image file');
                  return;
                }

                const currentImageCount = albumImages[selectedAlbumId]?.length || 0;
                if (!canUploadImageToAlbum(currentImageCount)) {
                  alert(getMaxImagesError());
                  return;
                }

                const imageResult = await uploadImageToAlbum(
                  selectedAlbumId,
                  uploadImageFile,
                  currentImageCount,
                  uploadImageDisplaySize
                );
                
                if (!imageResult.success) {
                  alert(imageResult.error || 'Failed to upload image');
                  return;
                }

                console.log('Image uploaded successfully to album:', selectedAlbumId);

                // Reload all albums to update cover images
                setAlbumsLoading(true);
                const albumsResult = await getAlbums(user?.id);
                console.log('Reload albums after image upload:', albumsResult);
                
                if (albumsResult.success) {
                  const albumsData = albumsResult.data || [];
                  setAlbums(albumsData);
                  
                  // Reload images for all albums
                  const imagesPromises = albumsData.map(async (album) => {
                    const imagesResult = await getAlbumImages(album.id);
                    return { albumId: album.id, images: imagesResult.success ? imagesResult.data : [] };
                  });
                  
                  const imagesResults = await Promise.all(imagesPromises);
                  const imagesMap = {};
                  imagesResults.forEach(({ albumId, images }) => {
                    imagesMap[albumId] = images;
                  });
                  setAlbumImages(imagesMap);
                  console.log('Updated images map:', Object.keys(imagesMap).length, 'albums');
                } else {
                  console.error('Failed to reload albums:', albumsResult.error);
                }
                
                setAlbumsLoading(false);

                setIsUploadImageModalOpen(false);
                setSelectedAlbumId(null);
                setUploadImageFile(null);
                setUploadImagePreview(null);
                setUploadImageDisplaySize('L');
              }}
            >
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="uploadImageFile">Select Image *</label>
                <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 8px' }}>{MAX_IMAGE_SIZE_HINT}</p>
                <input
                  type="file"
                  id="uploadImageFile"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (file) {
                      const sizeCheck = validateImageFileSize(file);
                      if (!sizeCheck.valid) {
                        alert(sizeCheck.error);
                        e.target.value = '';
                        return;
                      }

                      const reader = new FileReader();
                      reader.onloadend = () => {
                        setUploadImageFile(file);
                        setUploadImagePreview(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }
                  }}
                  required
                />
                {uploadImagePreview && (
                  <img
                    src={uploadImagePreview}
                    alt="Preview"
                    style={{
                      width: '100%',
                      maxHeight: '300px',
                      objectFit: 'cover',
                      marginTop: '12px',
                      borderRadius: '8px'
                    }}
                  />
                )}
              </div>

              <DisplaySizePicker
                value={uploadImageDisplaySize}
                onChange={setUploadImageDisplaySize}
                label="Display size"
              />

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsUploadImageModalOpen(false);
                    setSelectedAlbumId(null);
                    setUploadImageFile(null);
                    setUploadImagePreview(null);
                    setUploadImageDisplaySize('L');
                  }}
                  style={{
                    padding: '12px 24px',
                    background: '#f5f5f5',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="submit-button w-button"
                  style={{ flex: 1 }}
                >
                  Upload Image
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Images Modal */}
      {isViewImagesModalOpen && viewingAlbum && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '20px'
          }}
          onClick={() => {
            setIsViewImagesModalOpen(false);
            setViewingAlbum(null);
          }}
        >
          <div
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '900px',
              width: '100%',
              maxHeight: '90vh',
              overflow: 'auto',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0 }}>{viewingAlbum.title} - Images</h2>
              <button
                onClick={() => {
                  setIsViewImagesModalOpen(false);
                  setViewingAlbum(null);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  color: '#666'
                }}
              >
                ×
              </button>
            </div>

            {albumImages[viewingAlbum.id] && albumImages[viewingAlbum.id].length > 0 ? (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, 160px)',
                justifyContent: 'center',
                gap: '16px'
              }}>
                {albumImages[viewingAlbum.id].map((image) => (
                  <div
                    key={image.id}
                    style={{
                      position: 'relative',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      border: viewingAlbum.cover_image_id === image.id ? '3px solid #007bff' : '1px solid #ddd',
                      boxShadow: viewingAlbum.cover_image_id === image.id ? '0 0 10px rgba(0,123,255,0.5)' : 'none',
                      aspectRatio: '1 / 1',
                      width: '160px'
                    }}
                  >
                    <img
                      src={normalizeImageUrl(image.url) || ALBUM_PLACEHOLDER}
                      alt={`${profile?.display_name || formData.name || 'Profile'} - ${viewingAlbum.title || 'Album'}`}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block'
                      }}
                      onError={(e) => {
                        console.error('Failed to load image:', image.url, 'Normalized:', normalizeImageUrl(image.url));
                        e.target.src = ALBUM_PLACEHOLDER;
                      }}
                      onLoad={() => {
                        console.log('Image loaded successfully:', normalizeImageUrl(image.url));
                      }}
                    />
                    {viewingAlbum.cover_image_id === image.id && (
                      <div style={{
                        position: 'absolute',
                        top: '8px',
                        left: '8px',
                        background: '#007bff',
                        color: 'white',
                        padding: '4px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 'bold'
                      }}>
                        COVER
                      </div>
                    )}
                    <div style={{
                      position: 'absolute',
                      bottom: '8px',
                      left: '8px',
                      right: '8px',
                      display: 'flex',
                      gap: '6px'
                    }}>
                    <button
                      onClick={async () => {
                        const result = await setCoverImage(viewingAlbum.id, image.id);
                        if (result.success) {
                          // Reload albums to update cover
                          const albumsResult = await getAlbums(user?.id);
                          if (albumsResult.success) {
                            setAlbums(albumsResult.data || []);
                            // Update viewing album
                            const updatedAlbum = albumsResult.data.find(a => a.id === viewingAlbum.id);
                            if (updatedAlbum) {
                              setViewingAlbum(updatedAlbum);
                            }
                            alert('Cover image updated!');
                          }
                        } else {
                          alert(result.error || 'Failed to set cover image');
                        }
                      }}
                      disabled={viewingAlbum.cover_image_id === image.id}
                      style={{
                        flex: 1,
                        background: viewingAlbum.cover_image_id === image.id ? '#6c757d' : '#28a745',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '6px 8px',
                        cursor: viewingAlbum.cover_image_id === image.id ? 'not-allowed' : 'pointer',
                        fontSize: '11px',
                        fontWeight: 'bold'
                      }}
                      title={viewingAlbum.cover_image_id === image.id ? 'This is already the cover' : 'Set as cover image'}
                    >
                      {viewingAlbum.cover_image_id === image.id ? '✓ Cover' : 'Set Cover'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm('Delete this image from the album? This cannot be undone.')) {
                          return;
                        }
                        const albumId = viewingAlbum.id;
                        const result = await deleteImage(image.id, albumId);
                        if (!result.success) {
                          alert(result.error || 'Failed to delete image');
                          return;
                        }
                        const imagesResult = await getAlbumImages(albumId);
                        setAlbumImages((prev) => ({
                          ...prev,
                          [albumId]: imagesResult.success ? (imagesResult.data || []) : []
                        }));
                        const albumsResult = await getAlbums(user?.id);
                        if (albumsResult.success) {
                          setAlbums(albumsResult.data || []);
                          const updatedAlbum = albumsResult.data.find((a) => a.id === albumId);
                          if (updatedAlbum) {
                            setViewingAlbum(updatedAlbum);
                          }
                        }
                      }}
                      style={{
                        flex: '0 0 auto',
                        background: '#dc3545',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '6px 10px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: 'bold'
                      }}
                      title="Delete image"
                    >
                      Delete
                    </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text_color_grey" style={{ textAlign: 'center', padding: '40px' }}>
                No images in this album yet. Upload images to get started!
              </p>
            )}
          </div>
        </div>
      )}

      {/* Custom Link Modal */}
      {isCustomLinkModalOpen && (
        <div 
          className="modal-overlay" 
          onClick={() => setIsCustomLinkModalOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div 
            className="modal-content" 
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'white',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '600px',
              width: '90%',
              maxHeight: '90vh',
              overflow: 'auto'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3>{editingCustomLink ? 'Edit Link' : 'Add New Link'}</h3>
              <button
                onClick={() => {
                  setIsCustomLinkModalOpen(false);
                  setEditingCustomLink(null);
                  setCustomLinkFormData({
                    title: '',
                    url: '',
                    icon_url: '',
                    enabled: true
                  });
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  padding: '0',
                  width: '30px',
                  height: '30px'
                }}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                
                if (!customLinkFormData.title || !customLinkFormData.title.trim()) {
                  alert('Please enter a title');
                  return;
                }

                if (!customLinkFormData.url || !customLinkFormData.url.trim()) {
                  alert('Please enter a URL');
                  return;
                }

                let result;
                if (editingCustomLink) {
                  result = await updateCustomLink(editingCustomLink.id, customLinkFormData);
                } else {
                  result = await createCustomLink(customLinkFormData);
                }

                if (result.success) {
                  // Reload links
                  const reloadResult = await getCustomLinks();
                  if (reloadResult.success) {
                    setCustomLinks(reloadResult.data || []);
                  }
                  
                  setIsCustomLinkModalOpen(false);
                  setEditingCustomLink(null);
                  setCustomLinkFormData({
                    title: '',
                    url: '',
                    icon_url: '',
                    enabled: true
                  });
                } else {
                  alert(result.error || 'Failed to save link');
                }
              }}
            >
              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="customLinkTitle">Title *</label>
                <input
                  type="text"
                  id="customLinkTitle"
                  className="w-input"
                  value={customLinkFormData.title}
                  onChange={(e) => setCustomLinkFormData({ ...customLinkFormData, title: e.target.value })}
                  placeholder="Link Title"
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="customLinkUrl">URL *</label>
                <input
                  type="url"
                  id="customLinkUrl"
                  className="w-input"
                  value={customLinkFormData.url}
                  onChange={(e) => setCustomLinkFormData({ ...customLinkFormData, url: e.target.value })}
                  placeholder="https://example.com"
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label htmlFor="customLinkIconFile">Icon (optional)</label>
                <p style={{ fontSize: '12px', color: '#666', margin: '4px 0 8px' }}>
                  Upload an image · {MAX_IMAGE_SIZE_HINT}
                </p>
                <input
                  type="file"
                  id="customLinkIconFile"
                  accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/svg+xml"
                  disabled={customLinkIconUploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;

                    const sizeCheck = validateImageFileSize(file);
                    if (!sizeCheck.valid) {
                      alert(sizeCheck.error);
                      e.target.value = '';
                      return;
                    }

                    setCustomLinkIconUploading(true);
                    const result = await uploadCustomLinkIcon(file);
                    setCustomLinkIconUploading(false);
                    e.target.value = '';

                    if (!result.success) {
                      alert(result.error || 'Failed to upload icon');
                      return;
                    }

                    setCustomLinkFormData((prev) => ({
                      ...prev,
                      icon_url: result.url,
                    }));
                  }}
                />
                {customLinkIconUploading && (
                  <p style={{ fontSize: '12px', color: '#666', marginTop: '8px' }}>Uploading icon…</p>
                )}
                <label htmlFor="customLinkIcon" style={{ display: 'block', marginTop: '12px' }}>
                  Or paste Icon URL
                </label>
                <input
                  type="url"
                  id="customLinkIcon"
                  className="w-input"
                  value={customLinkFormData.icon_url}
                  onChange={(e) => setCustomLinkFormData({ ...customLinkFormData, icon_url: e.target.value })}
                  placeholder="https://example.com/icon.png"
                />
                {customLinkFormData.icon_url && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px' }}>
                    <img
                      src={customLinkFormData.icon_url}
                      alt="Icon preview"
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '4px',
                        objectFit: 'cover',
                        border: '1px solid #e5e7eb',
                      }}
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setCustomLinkFormData({ ...customLinkFormData, icon_url: '' })}
                      style={{
                        padding: '6px 12px',
                        background: '#f5f5f5',
                        border: '1px solid #ddd',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '12px',
                      }}
                    >
                      Remove icon
                    </button>
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    width: 'auto',
                    maxWidth: 'fit-content',
                    margin: 0,
                    fontSize: '13px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    color: '#444',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={customLinkFormData.enabled}
                    onChange={(e) => setCustomLinkFormData({ ...customLinkFormData, enabled: e.target.checked })}
                    style={{
                      width: '14px',
                      height: '14px',
                      margin: 0,
                      flexShrink: 0,
                      cursor: 'pointer',
                    }}
                  />
                  Enable this link
                </label>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomLinkModalOpen(false);
                    setEditingCustomLink(null);
                    setCustomLinkFormData({
                      title: '',
                      url: '',
                      icon_url: '',
                      enabled: true
                    });
                  }}
                  style={{
                    padding: '12px 24px',
                    background: '#f5f5f5',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    flex: 1
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="submit-button w-button"
                  style={{ flex: 1 }}
                  disabled={customLinkIconUploading}
                >
                  {editingCustomLink ? 'Update Link' : 'Create Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Booking Chat Modal */}
      <BookingChatModal
        isOpen={bookingChatOpen}
        onClose={() => {
          setBookingChatOpen(false);
          setSelectedBookingForChat(null);
        }}
        booking={selectedBookingForChat}
      />
    </div>
  );
}

