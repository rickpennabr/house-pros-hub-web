'use client';

import { useState, useEffect, useRef, useMemo, type ReactNode } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ProbotChatList } from '@/components/probot/ProbotChatList';
import { ChevronDown, ChevronLeft, ChevronRight, MessageCircle, Users, Building2, User, X, MoreVertical, Check, CheckCheck, Camera, Paperclip, Mic, SquarePen, AudioLines } from 'lucide-react';
import { ProBotVoicePicker } from '@/components/probot/ProBotVoicePicker';
import { startNewProbotChat } from '@/lib/chat/probot-chats-store';
import { TypingSearchInput } from '@/components/common/TypingSearchInput';
import { PROBOT_ASSETS } from '@/lib/constants/probot';
import { createClient } from '@/lib/supabase/client';
import { sortContactsByActivity, type ContactPreview } from '@/lib/chat/contact-activity';

export interface ProBotContact {
  id: string;
  name: string;
  isProBot: boolean;
  businessId?: string;
  slug?: string;
  /** Logo URL for display in sidebar (business logo or ProBot image path) */
  logo?: string;
  /** Online status for business contacts; ProBot is always online */
  online?: boolean;
  /** When set, this contact is a customer (admin/contractor view); open this conversation when selected */
  conversationId?: string;
  visitorId?: string;
  /** Customer contact avatar from profile */
  profile_user_picture?: string | null;
  /** Newest message in this chat (ISO). Drives the WhatsApp-style order: newest chat first under ProBot. */
  lastActivityAt?: string;
  /** Stays directly under ProBot. Used for the pro's own personal account. */
  pinned?: boolean;
  /** The signed-in pro's personal account. */
  self?: boolean;
}

/** One entry in a contact's ⋮ menu. */
type SidebarSection = 'probot' | 'chats';
/** A section header in the contact list (ProBot chats / Chats). */
type SectionRow = { section: SidebarSection; count: number };
const SECTIONS_KEY = 'hph-probot-sidebar-sections';

export interface ProBotContactAction {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  destructive?: boolean;
}

/** Admin conversation list item (from GET /api/chat/admin/conversations). Only includes conversations where admin (ProBot) sent or received a message. */
export interface ProBotRecentConversation {
  id: string;
  visitor_id: string;
  lastMessage: { body: string; created_at: string; sender: string } | null;
  /** First message sent by the visitor (customer/contractor) – shown as preview in History Chat */
  firstVisitorMessage?: { body: string; created_at: string } | null;
  /** Number of visitor messages not yet read by admin (WhatsApp-style badge) */
  unread_count?: number;
  updated_at: string;
  visitor_online?: boolean;
  /** 'customer' | 'contractor' - contractor when any message in the thread was to/from a business */
  participant_type?: 'customer' | 'contractor';
  /** Set when participant_type is 'contractor' */
  business_name?: string;
  /** Business ID when participant_type is 'contractor' (for Reply as Business) */
  business_id?: string;
  /** Business logo URL when participant_type is 'contractor' */
  business_logo?: string | null;
  /** Real name when known (e.g. from signup or when sent with a message) */
  visitor_display_name?: string | null;
  /** Signed-in hub user when the visitor has an account */
  user_id?: string | null;
  /** From profiles when conversation.user_id is set */
  profile_first_name?: string | null;
  profile_last_name?: string | null;
  profile_user_picture?: string | null;
  /** When true, the visitor is the current admin—show as ProBot only, never personal name */
  display_as_probot?: boolean;
}

const COLLAPSED_WIDTH = 52;
const EXPANDED_WIDTH = 320;
/** Phones: the chat list fills the screen under the ProBot header, like WhatsApp. */
const MOBILE_WIDTH = '100vw';

/** Format ISO date as WhatsApp-style time (e.g. "6:43 PM") or relative day for older. */
function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const then = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.floor((today.getTime() - then.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: true });
  }
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString(undefined, { weekday: 'short' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface ProBotSidebarProps {
  contacts: ProBotContact[];
  selectedContactId: string;
  onSelectContact: (contact: ProBotContact) => void;
  /** When true/false, show online/offline next to ProBot contact; undefined = hide indicator */
  hubOnline?: boolean | null;
  /** When admin: recent conversations (customer messages) to show in History Chat; enables history list */
  recentConversations?: ProBotRecentConversation[] | null;
  /** When admin clicks a history item: which conversation is selected (show in chat area) */
  selectedConversationIdForAdmin?: string | null;
  /** When admin clicks a history item, call with conversation id (stay on page, load in chat area) */
  onSelectConversation?: (conversationId: string) => void;
  /** When admin: number of conversations with unread (new) messages; badge shown on History Chat */
  unreadCount?: number;
  /** When admin: conversation ids that have unread messages; show dot per item in History list */
  unreadConversationIds?: Set<string>;
  /** When visitor (not admin): the ProBot conversation to show in History (ProBot logo + name) */
  visitorProBotConversation?: { id: string; preview?: string; lastMessageTime?: string; unread?: boolean; unreadCount?: number } | null;
  /** When visitor: total unread count for ProBot (so collapsed icon badge shows even when visitorProBotConversation is null) */
  visitorUnreadCount?: number;
  /** When visitor clicks the ProBot history item */
  onSelectVisitorProBot?: () => void;
  /** When true, show skeleton loaders in History Chat (admin list loading) */
  historyChatLoading?: boolean;
  /** When provided, sidebar open state is controlled by parent (e.g. so ChatArea can open sidebar) */
  sidebarOpen?: boolean;
  /** Called when sidebar open state should change (use with sidebarOpen for controlled mode) */
  onSidebarOpenChange?: (open: boolean) => void;
  /** When true and mobile, hide the expand-sidebar tab (layout shows back chevron to welcome instead) */
  inChatView?: boolean;
  /** Actions for the ⋮ menu on each contact (none = no menu). */
  getContactActions?: (contact: ProBotContact) => ProBotContactAction[];
}

export default function ProBotSidebar({
  contacts,
  selectedContactId,
  onSelectContact,
  hubOnline,
  recentConversations,
  selectedConversationIdForAdmin,
  onSelectConversation,
  unreadCount = 0,
  unreadConversationIds,
  visitorProBotConversation,
  visitorUnreadCount = 0,
  onSelectVisitorProBot,
  historyChatLoading = false,
  sidebarOpen: controlledSidebarOpen,
  onSidebarOpenChange,
  inChatView = false,
  getContactActions,
}: ProBotSidebarProps) {
  const [unreadByContact, setUnreadByContact] = useState<Record<string, number>>({});
  const [latestByContact, setLatestByContact] = useState<Record<string, string>>({});
  const [previewByContact, setPreviewByContact] = useState<Record<string, ContactPreview>>({});
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [contactMenuId, setContactMenuId] = useState<string | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  /** Reloads badges, order and last-message previews; the realtime listener below calls it too. */
  const loadBadgesRef = useRef<() => void>(() => {});
  /** Realtime delivered a message here, so the poll is only a once-a-minute safety net. */
  const [badgesLive, setBadgesLive] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch('/api/chat/unread-by-contact', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : { counts: {} }))
        .then((data) => {
          if (cancelled) return;
          setUnreadByContact(data.counts ?? {});
          setLatestByContact(data.latest ?? {});
          setPreviewByContact(data.previews ?? {});
        })
        .catch(() => {});
    loadBadgesRef.current = load;
    void load();
    const timer = window.setInterval(load, badgesLive ? 60_000 : 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [selectedContactId, badgesLive]);
  // New messages for this person arrive over realtime (the database only sends rows they may read:
  // migration 195). Several at once reload the list once.
  useEffect(() => {
    const supabase = createClient();
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel('probot-chat-list')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'probot_messages' }, () => {
        setBadgesLive(true);
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => loadBadgesRef.current(), 800);
      })
      .subscribe();
    return () => {
      if (debounce) clearTimeout(debounce);
      void supabase.removeChannel(channel);
    };
  }, []);
  const t = useTranslations('probot');
  const tList = useTranslations('probot.chatList');
  // Start collapsed so mobile loads with sidebar closed; desktop expands after mount (see effect).
  const [internalSidebarOpen, setInternalSidebarOpen] = useState(false);
  const isControlled = controlledSidebarOpen !== undefined && onSidebarOpenChange !== undefined;
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const update = () => setIsDesktop(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);
  // PC: the contact list is always open (no collapse). Phones open and close it.
  const sidebarOpen = isDesktop || (isControlled ? controlledSidebarOpen : internalSidebarOpen);
  const setSidebarOpen = isControlled ? onSidebarOpenChange! : setInternalSidebarOpen;
  const [contactsOpen, setContactsOpen] = useState(true);
  // Single search bar at top (mobile and desktop); filters both history and contacts.
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const sidebarSearchInputRef = useRef<HTMLInputElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile (sidebar hidden by default; show tab to open). Desktop: sidebar visible.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  // On desktop (md and up), expand sidebar after mount. Mobile stays collapsed (tab to open).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isDesktop = window.matchMedia('(min-width: 768px)').matches;
    if (isDesktop) setSidebarOpen(true);
  }, []);

  const unreadFor = (contact: ProBotContact): number =>
    contact.isProBot
      ? unreadByContact.probot ?? 0
      : (contact.businessId && unreadByContact[`business:${contact.businessId}`]) ||
        unreadByContact[contact.id] ||
        (contact.conversationId ? unreadByContact[`conv:${contact.conversationId}`] ?? 0 : 0);
  /** Last message for a contact, under any key it is known by. */
  const previewFor = (contact: ProBotContact): ContactPreview | undefined => {
    if (contact.isProBot) {
      return visitorProBotConversation?.preview
        ? {
            body: visitorProBotConversation.preview,
            at: visitorProBotConversation.lastMessageTime ?? '',
            fromMe: false,
            read: true,
            attachments: 0,
            voice: false,
          }
        : undefined;
    }
    const keys = [
      contact.businessId ? `business:${contact.businessId}` : '',
      contact.id,
      contact.conversationId ? `conv:${contact.conversationId}` : '',
    ].filter(Boolean);
    let best: ContactPreview | undefined;
    for (const key of keys) {
      const p = previewByContact[key];
      if (p && (!best || Date.parse(p.at) > Date.parse(best.at))) best = p;
    }
    return best;
  };

  const qContacts = sidebarSearchQuery.trim().toLowerCase();
  const filteredContacts = useMemo(() => {
    const ordered = sortContactsByActivity(contacts, latestByContact);
    const searched = qContacts ? ordered.filter((c) => c.name.toLowerCase().includes(qContacts)) : ordered;
    return filter === 'unread' ? searched.filter((c) => unreadFor(c) > 0) : searched;
    // unreadFor reads unreadByContact
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, latestByContact, qContacts, filter, unreadByContact]);
  const unreadChats = contacts.filter((c) => unreadFor(c) > 0).length;

  // Two sections, each folds: ProBot (its row and its chats) and everyone else. Remembered per browser.
  const [closedSections, setClosedSections] = useState<Record<SidebarSection, boolean>>({ probot: false, chats: false });
  // Read after the first render, so the server and the browser draw the same list (no hydration mismatch).
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SECTIONS_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of a saved preference after mount
      if (saved) setClosedSections((current) => ({ ...current, ...JSON.parse(saved) }));
    } catch {
      /* nothing saved, or a private window */
    }
  }, []);
  const toggleSection = (section: SidebarSection) => {
    setClosedSections((current) => {
      const next = { ...current, [section]: !current[section] };
      try {
        window.localStorage.setItem(SECTIONS_KEY, JSON.stringify(next));
      } catch {
        /* private window: just not remembered */
      }
      return next;
    });
  };
  const sidebarRows = useMemo(() => {
    const probot = filteredContacts.filter((contact) => contact.isProBot);
    const others = filteredContacts.filter((contact) => !contact.isProBot);
    const rows: (ProBotContact | SectionRow)[] = [];
    // A search or the Unread filter can empty a section: then its header goes too.
    if (probot.length) {
      rows.push({ section: 'probot', count: probot.length });
      if (!closedSections.probot) rows.push(...probot);
    }
    if (others.length) {
      rows.push({ section: 'chats', count: others.length });
      if (!closedSections.chats) rows.push(...others);
    }
    return rows;
  }, [filteredContacts, closedSections]);

  // Only expand on hover on desktop (md+). On mobile, no hover—expand only via chevron tap.
  const handlePointerEnter = (e: React.PointerEvent) => {
    if (typeof window === 'undefined') return;
    const isDesktop = window.matchMedia('(min-width: 768px)').matches;
    if (isDesktop && e.pointerType === 'mouse' && !sidebarOpen) setSidebarOpen(true);
  };

  // Badge on collapsed message icon: admin uses unreadCount; visitor uses visitorUnreadCount or visitorProBotConversation
  const collapsedMessageBadgeCount =
    unreadCount > 0
      ? unreadCount
      : visitorUnreadCount > 0
        ? visitorUnreadCount
        : visitorProBotConversation
          ? visitorProBotConversation.unreadCount ?? (visitorProBotConversation.unread ? 1 : 0)
          : 0;

  return (
    <>
      {/* Mobile: small tab on left edge to open sidebar; hide when in chat (layout shows back chevron to welcome instead) */}
      {isMobile && !sidebarOpen && !inChatView && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="fixed left-0 top-[60px] z-40 w-7 h-[60px] rounded-r-md bg-white border-2 border-black border-l-0 flex items-center justify-center text-black shadow-md touch-manipulation"
          aria-label={t('expandSidebar')}
          title={t('expandSidebar')}
        >
          <ChevronRight className="w-4 h-4 text-black" aria-hidden />
        </button>
      )}
      {/* Mobile: backdrop when sidebar is open; tap to close (full height when sidebar is full height) */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed right-0 top-0 bottom-0 z-40 md:hidden bg-black/40"
          style={{ left: MOBILE_WIDTH }}
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => e.key === 'Escape' && setSidebarOpen(false)}
          aria-hidden
        />
      )}
      <div
        className={`flex flex-col border-r-2 border-black bg-white shrink-0 transition-[width] duration-200 ease-out relative ${
          sidebarOpen ? 'overflow-hidden' : 'overflow-visible'
        } ${
          isMobile && !sidebarOpen ? 'w-0 min-w-0 overflow-hidden' : ''
        } ${
          // Phones: the list sits in the page right under the header (full width), no top gap.
          isMobile && sidebarOpen ? 'z-50' : ''
        }`}
        style={
          !isMobile
            ? { width: sidebarOpen ? EXPANDED_WIDTH : COLLAPSED_WIDTH }
            : isMobile && sidebarOpen
              ? { width: MOBILE_WIDTH }
              : { width: 0 }
        }
        onPointerEnter={handlePointerEnter}
      >
      {/* PC: collapse tab on right edge when sidebar is expanded */}
      {!isMobile && !isDesktop && sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="absolute right-0 top-1/2 z-10 -translate-y-1/2 translate-x-full w-7 h-14 flex items-center justify-center rounded-r-md bg-white border-2 border-black border-l-0 text-black shadow-md hover:bg-gray-50 transition-colors cursor-pointer"
          aria-label={t('collapseSidebar')}
          title={t('collapseSidebar')}
        >
          <ChevronLeft className="w-4 h-4 text-black" aria-hidden />
        </button>
      )}
      {/* PC: expand tab on right edge when sidebar is collapsed */}
      {!isMobile && !isDesktop && !sidebarOpen && (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="absolute right-0 top-1/2 z-10 -translate-y-1/2 translate-x-full w-7 h-14 flex items-center justify-center rounded-r-md bg-white border-2 border-black border-l-0 text-black shadow-md hover:bg-gray-50 transition-colors cursor-pointer"
          aria-label={t('expandSidebar')}
          title={t('expandSidebar')}
        >
          <ChevronRight className="w-4 h-4 text-black" aria-hidden />
        </button>
      )}

      {/* When mobile and sidebar closed, render nothing (tab only). Otherwise show content (no "Chat" header; search bar first when open). */}
      {(!isMobile || sidebarOpen) && (
      <>
      {!sidebarOpen && (
        <div className="flex flex-col items-center py-3 gap-4 flex-1 min-h-0 overflow-visible">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="relative flex flex-col items-center justify-center w-10 h-10 rounded-lg bg-gray-100 text-gray-600 cursor-pointer hover:bg-gray-200 transition-colors"
            title={t('contacts')}
            aria-label={t('contacts')}
          >
            <MessageCircle className="w-5 h-5" aria-hidden />
            {collapsedMessageBadgeCount > 0 && (
              <span
                className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1.5 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-semibold shadow-sm ring-2 ring-white z-10"
                aria-label={collapsedMessageBadgeCount === 1 ? '1 unread message' : `${collapsedMessageBadgeCount} unread messages`}
              >
                {collapsedMessageBadgeCount > 99 ? '99+' : collapsedMessageBadgeCount}
              </span>
            )}
          </button>
        </div>
      )}

      {sidebarOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Search bar at top - mobile and PC when sidebar is expanded */}
          <div className="shrink-0 min-h-[60px] w-full px-2 py-2 flex items-center justify-center border-b-2 border-black bg-white">
            <TypingSearchInput
              value={sidebarSearchQuery}
              onChange={setSidebarSearchQuery}
              placeholder={t('searchContacts')}
              clearLabel={t('closeSearch')}
              inputRef={sidebarSearchInputRef}
              className="relative w-full min-w-0"
              inputClassName="h-10 w-full min-w-0 rounded-lg border-2 border-black bg-white pl-9 pr-8 text-base text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-400 focus:border-transparent"
              iconClassName="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500"
            />
          </div>

          {/* WhatsApp-style filters */}
          <div className="flex shrink-0 gap-2 border-b border-gray-300 px-3 py-2">
            {(['all', 'unread'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={`rounded-lg border-2 border-black px-3 py-1 text-sm font-medium transition-colors ${
                  filter === key ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-100'
                }`}
              >
                {tList(key)}
                {key === 'unread' && unreadChats > 0 ? <span className="ml-1">{unreadChats}</span> : null}
              </button>
            ))}
          </div>

          {/* Contacts list; on mobile search bar at top filters contacts */}
          <div className="flex flex-col flex-1 min-h-0 flex overflow-hidden">
            {(contactsOpen || isMobile) && (
              <div className="flex flex-1 flex-col overflow-y-auto">
                {filteredContacts.length === 0 && filter === 'unread' ? (
                  <p className="px-4 py-8 text-center text-sm text-gray-500">{tList('noUnread')}</p>
                ) : null}
                {sidebarRows.map((row) => {
                  if ('section' in row) {
                    const open = !closedSections[row.section];
                    return (
                      <button
                        key={`section-${row.section}`}
                        type="button"
                        onClick={() => toggleSection(row.section)}
                        aria-expanded={open}
                        className="flex w-full cursor-pointer items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 hover:bg-gray-100"
                      >
                        <span className="flex-1">{row.section === 'probot' ? 'ProBot chats' : 'Chats'}</span>
                        {row.section === 'chats' ? <span className="font-normal text-gray-500">{row.count}</span> : null}
                        <ChevronDown className={`h-4 w-4 transition-transform ${open ? '' : '-rotate-90'}`} aria-hidden />
                      </button>
                    );
                  }
                  const contact = row;
                  const isSelected = selectedContactId === contact.id;
                  const unreadForContact = isSelected ? 0 : unreadFor(contact);
                  const preview = previewFor(contact);
                  // Business contacts: logo only (never pro personal photo). Customer contacts: profile picture or logo.
                  const logoSrc = contact.isProBot ? PROBOT_ASSETS.avatar : (contact.businessId ? contact.logo : (contact.logo ?? contact.profile_user_picture ?? undefined));
                  const isCustomerContact = contact.conversationId != null;
                  const isOnline = contact.isProBot || Boolean(contact.online);
                  const actions = getContactActions?.(contact) ?? [];
                  // Phone: New chat is the icon left of ⋮, and Voices lives in that menu. The rows stay on PC.
                  const phoneProbotTools = isMobile && contact.isProBot;
                  const menuActions = phoneProbotTools ? actions.filter((action) => action.id !== 'new-chat') : actions;
                  const menuOpen = contactMenuId === contact.id;
                  const previewText = preview
                    ? preview.voice && !preview.body
                      ? tList('voice')
                      : preview.body || (preview.attachments > 0 ? tList('photo') : tList('attachment'))
                    : contact.self
                      ? t('selfContactHint')
                      : tList('tapToChat');
                  return (
                    <div key={contact.id} className="relative">
                    <button
                      type="button"
                      onClick={() => onSelectContact(contact)}
                      className={`flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 ${actions.length ? 'pr-9' : ''} ${contact.isProBot ? 'max-md:pr-[4.75rem]' : ''} text-left transition-colors ${
                        // PC: the open chat gets a red bar on the left and a darker row, like WhatsApp Web's selected chat.
                        isSelected ? 'bg-gray-100 md:bg-gray-200 md:shadow-[inset_4px_0_0_#dc2626]' : 'bg-white md:hover:bg-gray-50'
                      }`}
                    >
                      <span className="relative shrink-0">
                        <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white">
                          {logoSrc ? (
                            contact.isProBot ? (
                              <Image src={logoSrc} alt="" width={48} height={48} className="h-full w-full object-contain" />
                            ) : (
                              <img src={logoSrc} alt="" width={48} height={48} className="h-full w-full object-cover" />
                            )
                          ) : isCustomerContact ? (
                            <User className="h-6 w-6 text-gray-400" aria-hidden />
                          ) : (
                            <Building2 className="h-6 w-6 text-gray-400" aria-hidden />
                          )}
                        </span>
                        {isOnline ? (
                          <span
                            className="absolute -bottom-0.5 -right-0.5 z-10 h-3.5 w-3.5 rounded-full border-2 border-white bg-green-500"
                            title={t('online')}
                            aria-label={t('online')}
                          />
                        ) : null}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5 border-b border-gray-100 pb-2.5 pt-0.5">
                        <span className="flex items-baseline gap-2">
                          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-gray-900">{contact.name}</span>
                          {preview?.at ? (
                            <span className={`shrink-0 text-xs ${unreadForContact > 0 ? 'font-semibold text-green-600' : 'text-gray-500'}`}>
                              {formatMessageTime(preview.at)}
                            </span>
                          ) : null}
                        </span>
                        <span className="flex items-center gap-1">
                          {preview?.fromMe ? (
                            preview.read ? (
                              <CheckCheck className="h-4 w-4 shrink-0 text-sky-500" aria-label="Read" />
                            ) : (
                              <Check className="h-4 w-4 shrink-0 text-gray-400" aria-label="Sent" />
                            )
                          ) : null}
                          {preview?.voice && !preview.body ? (
                            <Mic className="h-4 w-4 shrink-0 text-sky-500" aria-hidden />
                          ) : preview && !preview.body && preview.attachments > 0 ? (
                            <Camera className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                          ) : preview && !preview.body ? (
                            <Paperclip className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
                          ) : null}
                          <span className={`min-w-0 flex-1 truncate text-sm ${unreadForContact > 0 ? 'font-medium text-gray-900' : 'text-gray-500'}`}>
                            {previewText}
                          </span>
                          {unreadForContact > 0 ? (
                            <span
                              className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-green-500 px-1.5 text-[11px] font-bold leading-none text-white"
                              aria-label={t('unreadMessages', { count: unreadForContact })}
                            >
                              {unreadForContact > 99 ? '99+' : unreadForContact}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </button>
                    {contact.isProBot ? (
                      <button
                        type="button"
                        onClick={() => {
                          startNewProbotChat();
                          onSelectContact(contact);
                        }}
                        className="absolute right-10 top-3 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-gray-700 hover:bg-gray-100 md:hidden"
                        aria-label={t('contactNewProBotChat')}
                        title={t('contactNewProBotChat')}
                      >
                        <SquarePen className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                    {actions.length > 0 || phoneProbotTools ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setContactMenuId(menuOpen ? null : contact.id)}
                          className="absolute right-1 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
                          aria-label={t('contactActions')}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {menuOpen ? (
                          <>
                            <div className="fixed inset-0 z-30" onClick={() => setContactMenuId(null)} aria-hidden />
                            <div
                              role="menu"
                              // Under the ⋮ (top-3 + 32px), not under the row box: ProBot's row box also holds its chat list.
                              className="absolute right-1 top-12 z-40 w-52 overflow-hidden rounded-lg border-2 border-black bg-white py-1 shadow-lg"
                            >
                              {phoneProbotTools ? (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setContactMenuId(null);
                                    setVoiceOpen(true);
                                  }}
                                  className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm text-gray-800 hover:bg-gray-50"
                                >
                                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                                    <AudioLines className="h-4 w-4" />
                                  </span>
                                  {t('contactVoices')}
                                </button>
                              ) : null}
                              {menuActions.map((action) => (
                                <button
                                  key={action.id}
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setContactMenuId(null);
                                    action.onSelect();
                                  }}
                                  className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 ${
                                    action.destructive ? 'text-red-600' : 'text-gray-800'
                                  }`}
                                >
                                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">{action.icon}</span>
                                  {action.label}
                                </button>
                              ))}
                            </div>
                          </>
                        ) : null}
                      </>
                    ) : null}
                    {contact.isProBot ? <ProbotChatList onOpen={() => onSelectContact(contact)} /> : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      </>
      )}
    </div>
      <ProBotVoicePicker isOpen={voiceOpen} onClose={() => setVoiceOpen(false)} />
      {/* Mobile: collapse tab outside sidebar, aligned with search bar (below 60px header) */}
      {isMobile && sidebarOpen && selectedContactId === 'probot' && (
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="fixed top-[60px] z-[60] w-7 h-[64px] min-h-[64px] rounded-r-md bg-white border-2 border-black border-l-0 flex items-center justify-center text-black shadow-md touch-manipulation md:hidden"
          style={{ left: MOBILE_WIDTH }}
          aria-label={t('collapseSidebar')}
          title={t('collapseSidebar')}
        >
          <ChevronLeft className="w-4 h-4 text-black" aria-hidden />
        </button>
      )}
    </>
  );
}
