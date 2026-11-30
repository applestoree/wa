import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  MessageSquare,
  Settings,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  Video,
  Mic,
  FileText,
  Smile,
  MapPin,
  User,
  MousePointerClick,
  LayoutTemplate,
  Heart,
  Wifi,
  WifiOff,
  Server,
  Database,
  ShieldCheck,
  Search,
  Info
} from 'lucide-react';

// ============================================================================
// 1. SUPABASE CONFIGURATION & DYNAMIC SDK LOADER (GEMINI CANVAS COMPATIBLE)
// ============================================================================
const SUPABASE_URL = "https://kvqukqlyzhokwmkyntad.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_814_KiLbAIS9at8ni-fnlg_SdSlrdfd";
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/whatsapp-messages`;
const SUPABASE_CDN_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.min.js";
const APP_VERSION = "1.0.3";

const API_HEADERS = {
  apikey: SUPABASE_PUBLISHABLE_KEY,
  Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
  "Content-Type": "application/json"
};

let supabaseSingleton = null;
let supabaseLoadPromise = null;

// Memuat Supabase JS SDK via CDN secara dinamis agar kompatibel dengan bundler esbuild Gemini Canvas
const getSupabaseClient = async () => {
  if (supabaseSingleton) return supabaseSingleton;

  if (window.supabase && typeof window.supabase.createClient === 'function') {
    supabaseSingleton = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 10 } }
    });
    return supabaseSingleton;
  }

  if (!supabaseLoadPromise) {
    supabaseLoadPromise = new Promise((resolve, reject) => {
      const existingScript = document.querySelector(`script[src="${SUPABASE_CDN_URL}"]`);
      if (existingScript) {
        if (window.supabase && typeof window.supabase.createClient === 'function') {
          resolve(window.supabase);
          return;
        }
        if (existingScript.dataset.loaded === 'true') {
          reject(new Error("Supabase SDK gagal diinisialisasi setelah script dimuat"));
          return;
        }
        existingScript.addEventListener('load', () => {
          if (window.supabase && typeof window.supabase.createClient === 'function') resolve(window.supabase);
          else reject(new Error("Supabase SDK tidak ditemukan setelah script dimuat"));
        }, { once: true });
        existingScript.addEventListener('error', () => reject(new Error("Gagal memuat SDK Supabase dari CDN")), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = SUPABASE_CDN_URL;
      script.async = true;
      script.onload = () => {
        script.dataset.loaded = 'true';
        if (window.supabase && typeof window.supabase.createClient === 'function') resolve(window.supabase);
        else reject(new Error("Supabase SDK tidak ditemukan setelah script dimuat"));
      };
      script.onerror = () => reject(new Error("Gagal mengunduh Supabase SDK dari CDN"));
      document.head.appendChild(script);
    }).catch((error) => {
      supabaseLoadPromise = null;
      throw error;
    });
  }

  const sdk = await supabaseLoadPromise;
  if (!supabaseSingleton) {
    supabaseSingleton = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 10 } }
    });
  }
  return supabaseSingleton;
};

// ============================================================================
// 2. DATA NORMALIZATION & TIMESTAMP FORMATTERS
// ============================================================================
const formatChatTimestamp = (isoString) => {
  if (!isoString) return "";
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "";

    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    if (isYesterday) {
      return "Kemarin";
    }
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit' });
  } catch {
    return "";
  }
};

const formatMessageTime = (isoString) => {
  if (!isoString) return "--:--";
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "--:--";
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return "--:--";
  }
};

const formatFullDate = (isoString) => {
  if (!isoString) return "Tanggal tidak diketahui";
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return "Tanggal tidak diketahui";
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return "Tanggal tidak diketahui";
  }
};

const getContactDisplayName = (contact) => {
  if (!contact) return "Kontak Tidak Dikenal";
  return contact.profile_name?.trim() || contact.phone_number?.trim() || contact.wa_id || "Tanpa Nama";
};

const getContactInitials = (name) => {
  if (!name) return "?";
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!cleaned) return "#";
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
};

const getAvatarColor = (id) => {
  const colors = [
    'bg-emerald-600',
    'bg-teal-600',
    'bg-cyan-600',
    'bg-sky-600',
    'bg-indigo-600',
    'bg-slate-600'
  ];
  if (!id) return colors[0];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const getMessagePreviewText = (msg) => {
  if (!msg) return "Belum ada pesan";
  const type = (msg.message_type || 'text').toLowerCase();
  if (msg.text_body && msg.text_body.trim().length > 0) {
    return msg.text_body.trim();
  }
  const labels = {
    image: "📷 Foto",
    video: "🎥 Video",
    audio: "🎵 Pesan suara",
    document: "📄 Dokumen",
    sticker: "💟 Stiker",
    location: "📍 Lokasi",
    contacts: "👤 Kontak",
    interactive: "🔘 Pesan interaktif",
    template: "📋 Pesan template",
    reaction: "❤️ Reaksi"
  };
  return labels[type] || `[${type}]`;
};

// ============================================================================
// 3. API HELPERS (SUPABASE EDGE FUNCTION)
// ============================================================================
const checkEdgeHealth = async () => {
  const start = performance.now();
  const response = await fetch(`${EDGE_FUNCTION_URL}?action=health`, {
    method: 'GET',
    headers: API_HEADERS
  });
  const latency = Math.round(performance.now() - start);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const json = await response.json();
  return { ok: true, latency, data: json };
};

const fetchContactsFromEdge = async (limit = 50, offset = 0) => {
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const safeOffset = Math.max(0, offset);
  const url = `${EDGE_FUNCTION_URL}?action=contacts&limit=${safeLimit}&offset=${safeOffset}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: API_HEADERS
  });

  if (!response.ok) {
    throw new Error(`Gagal memuat kontak (HTTP ${response.status})`);
  }

  const json = await response.json();
  return {
    data: Array.isArray(json?.data) ? json.data : [],
    limit: json?.limit ?? safeLimit,
    offset: json?.offset ?? safeOffset
  };
};

const fetchMessagesFromEdge = async ({ limit = 50, offset = 0, contactId = null } = {}) => {
  const safeLimit = Math.min(Math.max(1, limit), 100);
  const safeOffset = Math.max(0, offset);
  let url = `${EDGE_FUNCTION_URL}?action=messages&limit=${safeLimit}&offset=${safeOffset}`;
  if (contactId) {
    url += `&contact_id=${encodeURIComponent(contactId)}`;
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: API_HEADERS
  });

  if (!response.ok) {
    throw new Error(`Gagal memuat pesan (HTTP ${response.status})`);
  }

  const json = await response.json();
  return {
    data: Array.isArray(json?.data) ? json.data : [],
    limit: json?.limit ?? safeLimit,
    offset: json?.offset ?? safeOffset
  };
};

const sendPayloadToEdge = async ({ to, type, payload, idempotencyKey }) => {
  const response = await fetch(EDGE_FUNCTION_URL, {
    method: 'POST',
    headers: API_HEADERS,
    body: JSON.stringify({
      action: type === 'text' ? 'send_text' : 'send_message',
      to,
      ...(type === 'text' ? { text: payload.body } : { type, payload }),
      idempotency_key: idempotencyKey
    })
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result?.error || `Gagal mengirim pesan (HTTP ${response.status})`);
    error.status = response.status;
    error.details = result?.details;
    throw error;
  }
  return result;
};

const sendTextToEdge = ({ to, text, idempotencyKey }) =>
  sendPayloadToEdge({ to, type: 'text', payload: { body: text }, idempotencyKey });

const mergeRowsById = (currentRows, incomingRows, timestampFields = ['updated_at', 'message_timestamp', 'created_at']) => {
  const rows = new Map((currentRows || []).map((row) => [row.id, row]));
  (incomingRows || []).forEach((incoming) => {
    if (!incoming?.id) return;
    const current = rows.get(incoming.id);
    if (!current) {
      rows.set(incoming.id, incoming);
      return;
    }
    const getTimestamp = (row) => {
      for (const field of timestampFields) {
        const value = row?.[field] ? new Date(row[field]).getTime() : NaN;
        if (Number.isFinite(value)) return value;
      }
      return 0;
    };
    rows.set(incoming.id, getTimestamp(incoming) >= getTimestamp(current)
      ? { ...current, ...incoming }
      : { ...incoming, ...current });
  });
  return Array.from(rows.values());
};

const fetchStatusEventsFromSupabase = async (metaMessageIds = []) => {
  const supabase = await getSupabaseClient();
  if (!metaMessageIds || metaMessageIds.length === 0) {
    const { data, error } = await supabase
      .from('whatsapp_message_status_events')
      .select('id, meta_message_id, status, status_timestamp, recipient_id, errors, processed_at, created_at')
      .order('status_timestamp', { ascending: false })
      .limit(100);

    if (error) throw error;
    return data || [];
  }

  const uniqueIds = [...new Set(metaMessageIds.filter(Boolean))];
  if (uniqueIds.length === 0) return [];

  const { data, error } = await supabase
    .from('whatsapp_message_status_events')
    .select('id, meta_message_id, status, status_timestamp, recipient_id, errors, processed_at, created_at')
    .in('meta_message_id', uniqueIds)
    .order('status_timestamp', { ascending: false });

  if (error) throw error;
  return data || [];
};

// ============================================================================
// 4. UI SUB-COMPONENTS (STATUS ICONS, MEDIA PLACEHOLDERS, SKELETONS)
// ============================================================================
const MessageStatusIcon = ({ status, className = "" }) => {
  const normalized = (status || '').toLowerCase();
  switch (normalized) {
    case 'read':
      return <CheckCheck className={`w-4 h-4 text-sky-500 inline-block shrink-0 ${className}`} title="Dibaca (read)" />;
    case 'delivered':
      return <CheckCheck className={`w-4 h-4 text-gray-400 inline-block shrink-0 ${className}`} title="Terkirim ke perangkat (delivered)" />;
    case 'sent':
      return <Check className={`w-4 h-4 text-gray-400 inline-block shrink-0 ${className}`} title="Terkirim ke server (sent)" />;
    case 'failed':
      return <AlertCircle className={`w-4 h-4 text-red-500 inline-block shrink-0 ${className}`} title="Gagal (failed)" />;
    case 'pending':
    case 'queued':
      return <Clock className={`w-3.5 h-3.5 text-gray-400 inline-block shrink-0 ${className}`} title="Menunggu" />;
    default:
      return null;
  }
};

const MediaPlaceholder = ({ type, mediaId }) => {
  const normalizedType = (type || 'unknown').toLowerCase();
  const configMap = {
    image: { icon: ImageIcon, label: "Lampiran Foto", bg: "bg-emerald-50 border-emerald-200 text-emerald-800" },
    video: { icon: Video, label: "Lampiran Video", bg: "bg-purple-50 border-purple-200 text-purple-800" },
    audio: { icon: Mic, label: "Pesan Suara / Audio", bg: "bg-amber-50 border-amber-200 text-amber-800" },
    document: { icon: FileText, label: "Dokumen Lampiran", bg: "bg-blue-50 border-blue-200 text-blue-800" },
    sticker: { icon: Smile, label: "Stiker WhatsApp", bg: "bg-pink-50 border-pink-200 text-pink-800" },
    location: { icon: MapPin, label: "Lokasi Dibagikan", bg: "bg-rose-50 border-rose-200 text-rose-800" },
    contacts: { icon: User, label: "Kartu Kontak", bg: "bg-indigo-50 border-indigo-200 text-indigo-800" },
    interactive: { icon: MousePointerClick, label: "Pesan Interaktif", bg: "bg-cyan-50 border-cyan-200 text-cyan-800" },
    template: { icon: LayoutTemplate, label: "Pesan Template", bg: "bg-slate-100 border-slate-300 text-slate-800" },
    reaction: { icon: Heart, label: "Reaksi Pesan", bg: "bg-red-50 border-red-200 text-red-800" }
  };

  const config = configMap[normalizedType] || {
    icon: FileText,
    label: `Media (${normalizedType})`,
    bg: "bg-gray-100 border-gray-300 text-gray-700"
  };

  const IconComponent = config.icon;

  return (
    <div className={`flex items-center gap-2.5 p-2.5 rounded-lg border mb-1.5 ${config.bg}`}>
      <div className="p-2 rounded-md bg-white/80 shadow-xs shrink-0">
        <IconComponent className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold truncate">{config.label}</p>
        <p className="text-[11px] opacity-75 truncate">
          {mediaId ? `Media ID: ${mediaId}` : "URL media tidak tersedia"}
        </p>
      </div>
    </div>
  );
};

const ChatListSkeleton = () => (
  <div className="divide-y divide-gray-100">
    {[1, 2, 3, 4, 5, 6].map((i) => (
      <div key={i} className="flex items-center gap-3 px-4 py-3.5 animate-pulse">
        <div className="w-12 h-12 rounded-full bg-gray-200 shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex justify-between items-center">
            <div className="h-4 bg-gray-200 rounded w-1/3" />
            <div className="h-3 bg-gray-200 rounded w-12" />
          </div>
          <div className="h-3.5 bg-gray-100 rounded w-3/4" />
        </div>
      </div>
    ))}
  </div>
);

const MessageListSkeleton = () => (
  <div className="p-4 space-y-4 animate-pulse">
    <div className="flex justify-start">
      <div className="w-2/3 h-14 bg-white rounded-xl rounded-tl-none shadow-xs" />
    </div>
    <div className="flex justify-end">
      <div className="w-1/2 h-12 bg-[#d9fdd3] rounded-xl rounded-tr-none shadow-xs" />
    </div>
    <div className="flex justify-start">
      <div className="w-3/5 h-16 bg-white rounded-xl rounded-tl-none shadow-xs" />
    </div>
    <div className="flex justify-end">
      <div className="w-2/3 h-12 bg-[#d9fdd3] rounded-xl rounded-tr-none shadow-xs" />
    </div>
  </div>
);

// ============================================================================
// 5. PAGE A — CHATS LIST COMPONENT
// ============================================================================
const ChatsPage = ({
  conversations,
  loading,
  error,
  onRetry,
  onSelectContact,
  searchQuery,
  setSearchQuery,
  hasMoreContacts,
  loadingMoreContacts,
  onLoadMoreContacts
}) => {
  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter(({ contact, lastMessage }) => {
      const name = getContactDisplayName(contact).toLowerCase();
      const phone = (contact.phone_number || '').toLowerCase();
      const waId = (contact.wa_id || '').toLowerCase();
      const msg = (lastMessage?.text_body || '').toLowerCase();
      return name.includes(q) || phone.includes(q) || waId.includes(q) || msg.includes(q);
    });
  }, [conversations, searchQuery]);

  if (loading && conversations.length === 0) {
    return <ChatListSkeleton />;
  }

  if (error && conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 text-center py-12">
        <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>
        <h3 className="text-base font-semibold text-gray-900 mb-1">Gagal Memuat Percakapan</h3>
        <p className="text-sm text-gray-500 mb-5">{error}</p>
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#008069] text-white text-sm font-medium rounded-full shadow-xs active:scale-95 transition-transform"
        >
          <RefreshCw className="w-4 h-4" />
          Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-full bg-white">
      {/* Search Bar */}
      <div className="px-3 py-2 bg-white border-b border-gray-100 sticky top-0 z-10">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kontak atau isi pesan..."
            className="w-full bg-[#f0f2f5] text-sm text-gray-800 placeholder-gray-500 pl-10 pr-4 py-2 rounded-full focus:outline-none focus:ring-2 focus:ring-[#008069]/30"
          />
        </div>
      </div>

      {/* Empty State */}
      {filteredConversations.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 px-6 py-16 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mb-4">
            <MessageSquare className="w-8 h-8 text-[#008069]" />
          </div>
          <h3 className="text-base font-semibold text-gray-800 mb-1">
            {searchQuery ? "Tidak ada hasil ditemukan" : "Belum ada percakapan"}
          </h3>
          <p className="text-xs text-gray-500 max-w-xs">
            {searchQuery
              ? `Tidak ditemukan kontak atau pesan yang cocok dengan "${searchQuery}".`
              : "Data percakapan dari Supabase akan muncul secara otomatis di sini."}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {filteredConversations.map(({ contact, lastMessage, effectiveStatus }) => {
            const displayName = getContactDisplayName(contact);
            const initials = getContactInitials(displayName);
            const avatarColor = getAvatarColor(contact.id);
            const isOutbound = lastMessage?.direction === 'outbound';
            const timeLabel = formatChatTimestamp(
              lastMessage?.message_timestamp || lastMessage?.created_at || contact.updated_at
            );

            return (
              <button
                key={contact.id}
                onClick={() => onSelectContact(contact)}
                className="w-full flex items-center gap-3.5 px-4 py-3 hover:bg-gray-50 active:bg-gray-100 transition-colors text-left"
              >
                {/* Avatar Fallback */}
                <div
                  className={`w-12 h-12 rounded-full ${avatarColor} text-white flex items-center justify-center font-semibold text-base shrink-0 shadow-xs`}
                >
                  {initials}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2 mb-0.5">
                    <h4 className="text-[15px] font-semibold text-gray-900 truncate">
                      {displayName}
                    </h4>
                    <span className="text-[11px] text-gray-500 shrink-0 font-normal">
                      {timeLabel}
                    </span>
                  </div>

                  {/* Secondary phone subtitle if profile_name exists */}
                  {contact.profile_name && contact.phone_number && (
                    <p className="text-[11px] text-gray-400 truncate mb-0.5">
                      {contact.phone_number}
                    </p>
                  )}

                  <div className="flex items-center gap-1.5 text-[13px] text-gray-600">
                    {isOutbound && (
                      <MessageStatusIcon status={effectiveStatus || lastMessage?.status} />
                    )}
                    <p className="truncate flex-1">
                      {getMessagePreviewText(lastMessage)}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
      {hasMoreContacts && (
        <div className="flex justify-center p-4">
          <button
            onClick={onLoadMoreContacts}
            disabled={loadingMoreContacts}
            className="px-4 py-2 rounded-full border border-gray-200 bg-white text-xs font-semibold text-[#008069] disabled:opacity-50"
          >
            {loadingMoreContacts ? "Memuat kontak..." : "Muat kontak lainnya"}
          </button>
        </div>
      )}
    </div>
  );
};

const InteractiveMessageRenderer = ({ message }) => {
  const payload = message?.meta_payload || {};
  const request = payload.request_payload || {};
  const interactive = request.interactive || payload.interactive || {};
  const subtype = interactive.type || 'interactive';
  const action = interactive.action || {};
  const normalizedReply = payload?._normalized?.interactive_reply;

  if (normalizedReply) {
    const replyTitle = normalizedReply.title || normalizedReply.response_json || normalizedReply.id || 'Balasan interaktif';
    return (
      <div className="mt-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
        <p className="font-semibold">Balasan interaktif</p>
        <p className="mt-1 break-words">{typeof replyTitle === 'string' ? replyTitle : JSON.stringify(replyTitle)}</p>
        {normalizedReply.id && <p className="mt-1 text-[10px] text-cyan-700">ID: {normalizedReply.id}</p>}
      </div>
    );
  }

  if (!interactive || !Object.keys(interactive).length) {
    return (
      <div className="mt-1 rounded-lg border border-cyan-100 bg-cyan-50 px-2.5 py-2 text-[11px] text-cyan-800">
        Detail pesan interaktif tidak tersedia pada payload pesan.
      </div>
    );
  }

  const buttons = Array.isArray(action.buttons) ? action.buttons : [];
  const sections = Array.isArray(action.sections) ? action.sections : [];
  const rows = sections.flatMap((section) => Array.isArray(section.rows) ? section.rows : []);
  const products = sections.flatMap((section) => Array.isArray(section.product_items) ? section.product_items : []);

  return (
    <div className="mt-2 rounded-lg border border-cyan-100 bg-white/80 p-2.5">
      <p className="text-[10px] font-bold uppercase tracking-wide text-cyan-800">
        {({ button: 'Reply Buttons', list: 'List Messages', product: 'Single Product', product_list: 'Multi Product', flow: 'WhatsApp Flow' })[subtype] || subtype}
      </p>
      {interactive.header?.text && <p className="mt-1 text-xs font-semibold">{interactive.header.text}</p>}
      {interactive.body?.text && <p className="mt-1 whitespace-pre-wrap break-words text-xs">{interactive.body.text}</p>}
      {buttons.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {buttons.map((button, index) => (
            <span key={button?.reply?.id || index} className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-1 text-[11px] text-cyan-900">
              {button?.reply?.title || 'Tombol'}
            </span>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <div className="mt-2 space-y-1">
          {rows.map((row, index) => (
            <div key={row?.id || index} className="rounded-md bg-gray-50 px-2 py-1.5">
              <p className="text-xs font-medium">{row?.title || 'Opsi'}</p>
              {row?.description && <p className="text-[10px] text-gray-500">{row.description}</p>}
            </div>
          ))}
        </div>
      )}
      {subtype === 'product' && (
        <p className="mt-2 break-all text-[11px] text-gray-600">Produk: {action.product_retailer_id || '—'}</p>
      )}
      {products.length > 0 && (
        <div className="mt-2 space-y-1">
          {products.map((product, index) => (
            <p key={product?.product_retailer_id || index} className="rounded-md bg-gray-50 px-2 py-1 text-[11px]">
              Produk: {product?.product_retailer_id || '—'}
            </p>
          ))}
        </div>
      )}
      {subtype === 'flow' && <p className="mt-2 text-[11px] text-gray-600">Flow: {action.parameters?.flow_name || action.parameters?.flow_id || 'Flow interaktif'}</p>}
      {interactive.footer?.text && <p className="mt-2 text-[10px] text-gray-500">{interactive.footer.text}</p>}
    </div>
  );
};

// ============================================================================
// 6. PAGE B — CHAT DETAIL COMPONENT
// ============================================================================
const ChatDetailPage = ({
  contact,
  messages,
  statusEventsMap,
  loading,
  error,
  onRetry,
  hasMore,
  loadingMore,
  onLoadMore,
  onSendMessage,
  isSending,
  pendingSendAttempt,
  onPendingSendAttemptChange,
  onSendInteractive
}) => {
  const bottomRef = useRef(null);
  const initialScrollDone = useRef(false);
  const [draft, setDraft] = useState('');
  const [composerType, setComposerType] = useState('text');
  const [interactiveSubtype, setInteractiveSubtype] = useState('button');
  const [interactiveBody, setInteractiveBody] = useState('');
  const [interactiveHeader, setInteractiveHeader] = useState('');
  const [interactiveFooter, setInteractiveFooter] = useState('');
  const [buttonItemsJson, setButtonItemsJson] = useState('[{"type":"reply","reply":{"id":"option_1","title":"Ya"}}]');
  const [listSectionsJson, setListSectionsJson] = useState('[{"title":"Pilihan","rows":[{"id":"option_1","title":"Pilihan 1","description":"Deskripsi pilihan"}]}]');
  const [catalogId, setCatalogId] = useState('');
  const [productRetailerId, setProductRetailerId] = useState('');
  const [productSectionsJson, setProductSectionsJson] = useState('[{"title":"Produk","product_items":[{"product_retailer_id":"SKU-001"}]}]');
  const [flowId, setFlowId] = useState('');
  const [flowName, setFlowName] = useState('');
  const [flowMessageVersion, setFlowMessageVersion] = useState('3');
  const [flowCta, setFlowCta] = useState('Mulai');
  const [interactiveSendError, setInteractiveSendError] = useState(null);
  const interactiveAttemptRef = useRef({});
  const [sendError, setSendError] = useState(null);
  const [sendNotice, setSendNotice] = useState(null);
  const sendAttemptRef = useRef(null);

  useEffect(() => {
    setDraft(pendingSendAttempt?.text || '');
    setSendError(null);
    setSendNotice(null);
    sendAttemptRef.current = pendingSendAttempt || null;
  }, [contact?.id]);

  const handleSend = async (event) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    if (sendAttemptRef.current && sendAttemptRef.current.text !== text) {
      setSendError("Pengiriman sebelumnya belum dapat dipastikan. Kirim ulang teks yang sama untuk memeriksa hasilnya; jangan ubah isi pesan terlebih dahulu.");
      return;
    }
    setSendError(null);
    setSendNotice(null);
    const idempotencyKey = sendAttemptRef.current?.key || (
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `wa-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );
    const attempt = { text, key: idempotencyKey };
    sendAttemptRef.current = attempt;
    onPendingSendAttemptChange?.(attempt);
    const result = await onSendMessage(text, idempotencyKey);
    if (result?.ok) {
      setDraft('');
      setSendNotice(result.replayed
        ? "Permintaan sebelumnya sudah tercatat. Tidak ada pesan duplikat yang dikirim."
        : null);
      sendAttemptRef.current = null;
      onPendingSendAttemptChange?.(null);
    } else {
      if (result?.retryable === false) {
        sendAttemptRef.current = null;
        onPendingSendAttemptChange?.(null);
      }
      setSendError(result?.error || "Pesan belum berhasil dikirim.");
    }
  };

  const handleSendInteractive = async (event) => {
    event.preventDefault();
    if (isSending || !onSendInteractive) return;

    const existingInteractiveAttempt = interactiveAttemptRef.current[contact?.id];
    const idempotencyKey = existingInteractiveAttempt?.key || (
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `wa-interactive-${Date.now()}-${Math.random().toString(36).slice(2)}`
    );

    try {
      let interactive;
      if (interactiveSubtype === 'button') {
        const buttons = JSON.parse(buttonItemsJson);
        interactive = {
          type: 'button',
          body: { text: interactiveBody.trim() },
          action: { buttons }
        };
        if (interactiveHeader.trim()) interactive.header = { type: 'text', text: interactiveHeader.trim() };
      } else if (interactiveSubtype === 'list') {
        interactive = {
          type: 'list',
          body: { text: interactiveBody.trim() },
          action: { button: 'Pilih', sections: JSON.parse(listSectionsJson) }
        };
        if (interactiveHeader.trim()) interactive.header = { type: 'text', text: interactiveHeader.trim() };
      } else if (interactiveSubtype === 'product') {
        interactive = {
          type: 'product',
          action: { catalog_id: catalogId.trim(), product_retailer_id: productRetailerId.trim() }
        };
        if (interactiveBody.trim()) interactive.body = { text: interactiveBody.trim() };
      } else if (interactiveSubtype === 'product_list') {
        interactive = {
          type: 'product_list',
          header: { type: 'text', text: interactiveHeader.trim() },
          body: { text: interactiveBody.trim() },
          action: { catalog_id: catalogId.trim(), sections: JSON.parse(productSectionsJson) }
        };
      } else {
        const parameters = {
          flow_message_version: flowMessageVersion.trim(),
          flow_cta: flowCta.trim()
        };
        if (flowId.trim()) parameters.flow_id = flowId.trim();
        if (flowName.trim()) parameters.flow_name = flowName.trim();
        interactive = {
          type: 'flow',
          action: { name: 'flow', parameters }
        };
        if (interactiveBody.trim()) interactive.body = { text: interactiveBody.trim() };
      }

      if (interactiveFooter.trim()) interactive.footer = { text: interactiveFooter.trim() };
      const payload = { type: 'interactive', payload: interactive };
      const fingerprint = JSON.stringify(payload);
      if (existingInteractiveAttempt && existingInteractiveAttempt.fingerprint !== fingerprint) {
        setInteractiveSendError('Pengiriman sebelumnya belum dapat dipastikan. Kirim ulang payload yang sama terlebih dahulu.');
        return;
      }

      interactiveAttemptRef.current[contact.id] = { key: idempotencyKey, fingerprint };
      setInteractiveSendError(null);
      const result = await onSendInteractive(payload, idempotencyKey);
      if (result?.ok) {
        delete interactiveAttemptRef.current[contact.id];
        setInteractiveBody('');
        setInteractiveHeader('');
        setInteractiveFooter('');
        setInteractiveSendError(result.replayed
          ? 'Permintaan sebelumnya sudah tercatat. Tidak ada pesan duplikat yang dikirim.'
          : null);
      } else {
        if (result?.retryable === false) delete interactiveAttemptRef.current[contact.id];
        setInteractiveSendError(result?.error || 'Pesan interaktif belum berhasil dikirim.');
      }
    } catch (error) {
      setInteractiveSendError(error instanceof SyntaxError
        ? 'Format JSON tombol, daftar, atau produk tidak valid.'
        : (error.message || 'Payload pesan interaktif tidak valid.'));
    }
  };

  // Urutkan pesan berdasarkan message_timestamp secara kronologis (lama -> baru)
  const sortedMessages = useMemo(() => {
    return [...messages].sort((a, b) => {
      const timeA = new Date(a.message_timestamp || a.created_at || 0).getTime();
      const timeB = new Date(b.message_timestamp || b.created_at || 0).getTime();
      return timeA - timeB;
    });
  }, [messages]);

  useEffect(() => {
    initialScrollDone.current = false;
  }, [contact?.id]);

  useEffect(() => {
    if (!loading && sortedMessages.length > 0 && !initialScrollDone.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
      initialScrollDone.current = true;
    }
  }, [loading, sortedMessages.length]);

  if (loading && messages.length === 0) {
    return (
      <div className="min-h-full bg-[#efeae2]">
        <MessageListSkeleton />
      </div>
    );
  }

  if (error && messages.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#efeae2] px-6 text-center py-12">
        <div className="bg-white p-6 rounded-2xl shadow-xs max-w-xs w-full">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-gray-900 mb-1">Gagal Memuat Riwayat Pesan</h3>
          <p className="text-xs text-gray-500 mb-4">{error}</p>
          <button
            onClick={onRetry}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#008069] text-white text-xs font-medium rounded-full"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Muat Ulang
          </button>
        </div>
      </div>
    );
  }

  let lastDateLabel = null;

  return (
    <div
      className="min-h-full flex flex-col justify-between bg-[#efeae2] px-3 py-3"
      style={{
        backgroundImage: `radial-gradient(#d4cdc3 0.75px, transparent 0.75px)`,
        backgroundSize: '16px 16px'
      }}
    >
      <div>
        {/* Load Older Pagination Button */}
        {hasMore && (
          <div className="flex justify-center mb-4">
            <button
              onClick={onLoadMore}
              disabled={loadingMore}
              className="px-3.5 py-1.5 bg-white/95 text-[#008069] text-xs font-medium rounded-full shadow-xs border border-gray-200 active:scale-95 disabled:opacity-50"
            >
              {loadingMore ? "Memuat pesan lama..." : "Muat pesan sebelumnya"}
            </button>
          </div>
        )}

        {/* Empty Messages */}
        {sortedMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
            <div className="bg-[#fff8c5] text-gray-700 text-xs px-4 py-3 rounded-xl shadow-xs max-w-xs border border-amber-200/70">
              Belum ada riwayat pesan untuk kontak ini di database.
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedMessages.map((msg) => {
              const isOutbound = msg.direction === 'outbound';
              const msgType = (msg.message_type || 'text').toLowerCase();
              const isMediaOrNonText = msgType !== 'text';

              // Gabungkan status dari tabel messages & status_events terbaru
              const latestEvent = msg.meta_message_id ? statusEventsMap[msg.meta_message_id] : null;
              const resolvedStatus = msg.status || latestEvent?.status;

              const dateLabel = formatFullDate(msg.message_timestamp || msg.created_at);
              const showDateDivider = dateLabel !== lastDateLabel;
              lastDateLabel = dateLabel;

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-3">
                      <span className="bg-white/90 text-gray-600 text-[11px] font-medium px-3 py-1 rounded-lg shadow-2xs">
                        {dateLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[82%] rounded-xl px-3 py-2 shadow-2xs relative ${
                        isOutbound
                          ? 'bg-[#d9fdd3] text-gray-900 rounded-tr-none'
                          : 'bg-white text-gray-900 rounded-tl-none'
                      }`}
                    >
                      {/* Badge Tipe Pesan jika bukan text standar */}
                      {isMediaOrNonText && (
                        <MediaPlaceholder type={msgType} mediaId={msg.media_id} />
                      )}

                      {/* Detail pesan interaktif dari meta_payload */}
                      {msgType === 'interactive' && <InteractiveMessageRenderer message={msg} />}

                      {/* Isi Teks Pesan */}
                      {msg.text_body ? (
                        <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text_body}
                        </p>
                      ) : (
                        !isMediaOrNonText && (
                          <p className="text-[13px] italic text-gray-400">
                            (Pesan tanpa teks)
                          </p>
                        )
                      )}

                      {/* Footer Metadata: Tipe, Waktu & Status */}
                      <div className="flex items-center justify-end gap-1.5 mt-1 select-none">
                        <span className="text-[10px] uppercase tracking-wider text-gray-400 font-medium">
                          {msgType}
                        </span>
                        <span className="text-[11px] text-gray-500">
                          {formatMessageTime(msg.message_timestamp || msg.created_at)}
                        </span>
                        {isOutbound && <MessageStatusIcon status={resolvedStatus} />}
                      </div>

                      {/* Error info jika status failed */}
                      {resolvedStatus === 'failed' && latestEvent?.errors && (
                        <div className="mt-1 pt-1 border-t border-red-200 text-[10px] text-red-600 break-words">
                          Error: {typeof latestEvent.errors === 'string'
                            ? latestEvent.errors
                            : JSON.stringify(latestEvent.errors)}
                        </div>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Message Composer */}
      <div className="mt-4 pt-2 sticky bottom-0 bg-[#efeae2]/95 backdrop-blur-xs">
        <div className="mb-2 flex gap-2">
          <button type="button" onClick={() => setComposerType('text')} className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold ${composerType === 'text' ? 'bg-[#008069] text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>Teks</button>
          <button type="button" onClick={() => setComposerType('interactive')} className={`flex-1 rounded-full px-3 py-2 text-xs font-semibold ${composerType === 'interactive' ? 'bg-[#008069] text-white' : 'border border-gray-200 bg-white text-gray-600'}`}>Interaktif</button>
        </div>

        {composerType === 'interactive' ? (
          <form onSubmit={handleSendInteractive} className="space-y-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-xs">
            <label className="block text-[11px] font-semibold text-gray-600">Jenis pesan</label>
            <select value={interactiveSubtype} onChange={(event) => setInteractiveSubtype(event.target.value)} className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
              <option value="button">Reply Buttons (maks. 3)</option>
              <option value="list">List Messages (maks. 10 opsi)</option>
              <option value="product">Single Product</option>
              <option value="product_list">Multi Product (maks. 30)</option>
              <option value="flow">WhatsApp Flows</option>
            </select>

            {(interactiveSubtype === 'button' || interactiveSubtype === 'list' || interactiveSubtype === 'product_list') && (
              <input value={interactiveHeader} onChange={(event) => setInteractiveHeader(event.target.value)} maxLength={60} placeholder={interactiveSubtype === 'product_list' ? 'Header wajib' : 'Header (opsional)'} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
            )}
            {interactiveSubtype !== 'product' && (
              <textarea value={interactiveBody} onChange={(event) => setInteractiveBody(event.target.value)} maxLength={1024} rows={2} placeholder="Isi pesan / body (maks. 1024 karakter)" className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 text-xs" />
            )}
            {interactiveSubtype === 'button' && (
              <textarea value={buttonItemsJson} onChange={(event) => setButtonItemsJson(event.target.value)} rows={4} placeholder="JSON buttons" className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 font-mono text-[10px]" />
            )}
            {interactiveSubtype === 'list' && (
              <textarea value={listSectionsJson} onChange={(event) => setListSectionsJson(event.target.value)} rows={5} placeholder="JSON sections dan rows" className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 font-mono text-[10px]" />
            )}
            {(interactiveSubtype === 'product' || interactiveSubtype === 'product_list') && (
              <>
                <input value={catalogId} onChange={(event) => setCatalogId(event.target.value)} placeholder="Catalog ID" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                {interactiveSubtype === 'product' ? (
                  <input value={productRetailerId} onChange={(event) => setProductRetailerId(event.target.value)} placeholder="Product Retailer ID / SKU" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                ) : (
                  <textarea value={productSectionsJson} onChange={(event) => setProductSectionsJson(event.target.value)} rows={5} placeholder="JSON sections product_items" className="w-full resize-y rounded-lg border border-gray-200 px-3 py-2 font-mono text-[10px]" />
                )}
              </>
            )}
            {interactiveSubtype === 'flow' && (
              <>
                <input value={flowId} onChange={(event) => setFlowId(event.target.value)} placeholder="Flow ID (atau isi Flow Name)" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                <input value={flowName} onChange={(event) => setFlowName(event.target.value)} placeholder="Flow Name (opsional jika Flow ID diisi)" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={flowMessageVersion} onChange={(event) => setFlowMessageVersion(event.target.value)} placeholder="Flow message version" className="min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                  <input value={flowCta} onChange={(event) => setFlowCta(event.target.value)} placeholder="Flow CTA" className="min-w-0 rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                </div>
              </>
            )}
            <input value={interactiveFooter} onChange={(event) => setInteractiveFooter(event.target.value)} maxLength={60} placeholder="Footer (opsional, maks. 60 karakter)" className="w-full rounded-lg border border-gray-200 px-3 py-2 text-xs" />
            {interactiveSendError && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{interactiveSendError}</div>}
            <button type="submit" disabled={isSending || (!!interactiveAttemptRef.current[contact.id] && !interactiveSendError)} className="w-full rounded-full bg-[#008069] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-40">
              {isSending ? 'Mengirim...' : 'Kirim Pesan Interaktif'}
            </button>
            <p className="text-[10px] text-gray-500">Struktur tombol, rows, dan product_items diisi sebagai JSON sesuai format WhatsApp Cloud API.</p>
          </form>
        ) : (
        <form onSubmit={handleSend}>
        {sendError && (
          <div role="alert" className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            {sendError}
          </div>
        )}
        {sendNotice && (
          <div role="status" className="mb-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
            {sendNotice}
          </div>
        )}
        <div className="flex items-end gap-2 rounded-2xl border border-gray-200 bg-white p-2 shadow-xs">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                handleSend(event);
              }
            }}
            rows={1}
            maxLength={4096}
            placeholder="Ketik pesan..."
            aria-label="Tulis pesan WhatsApp"
            className="max-h-28 min-h-10 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-gray-900 outline-none placeholder:text-gray-400"
            disabled={isSending || !!sendAttemptRef.current}
          />
          <button
            type="submit"
            disabled={!draft.trim() || draft.trim().length > 4096 || isSending}
            aria-label="Kirim pesan"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#008069] text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isSending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
          </button>
        </div>
        <p className="px-2 pt-1 text-[10px] text-gray-500">Enter untuk mengirim · Shift+Enter untuk baris baru · Maks. 4096 karakter</p>
        </form>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 7. PAGE C — SETTINGS & DIAGNOSTICS COMPONENT
// ============================================================================
const SettingsPage = ({
  supabaseStatus,
  edgeStatus,
  realtimeStatus,
  realtimeError,
  reconnectAttempt,
  onReconnectRealtime,
  onRunDiagnostics,
  isChecking,
  counts
}) => {
  const getStatusBadge = (status) => {
    if (status === 'connected' || status === 'SUBSCRIBED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Terhubung
        </span>
      );
    }
    if (status === 'connecting' || status === 'checking' || status === 'CONNECTING' || status === 'RECONNECTING' || status === 'TIMED_OUT') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
          Memeriksa...
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
        Terputus
      </span>
    );
  };

  return (
    <div className="p-4 space-y-4 bg-[#f0f2f5] min-h-full">
      {/* Header Card */}
      <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0">
          <MessageSquare className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-gray-900">WhatsApp Monitor</h2>
          <p className="text-xs text-gray-500">WhatsApp Client • Gemini Canvas</p>
        </div>
        <span className="text-[11px] font-mono bg-gray-100 text-gray-700 px-2.5 py-1 rounded-md">
          v{APP_VERSION}
        </span>
      </div>

      {/* System Status Card */}
      <div className="bg-white rounded-2xl shadow-2xs border border-gray-100 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Status Koneksi & Layanan
          </h3>
          <button
            onClick={onRunDiagnostics}
            disabled={isChecking}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#008069] hover:underline disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            Periksa Ulang
          </button>
        </div>

        <div className="divide-y divide-gray-100">
          {/* Supabase Database Status */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-emerald-50 text-[#008069]">
                <Database className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">Supabase Database</p>
                <p className="text-xs text-gray-500 truncate">PostgreSQL • Data Source of Truth</p>
              </div>
            </div>
            {getStatusBadge(supabaseStatus.state)}
          </div>

          {/* Edge Function Status */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-sky-50 text-sky-700">
                <Server className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">Edge Function</p>
                <p className="text-xs text-gray-500 truncate">
                  whatsapp-messages {edgeStatus.latency ? `(${edgeStatus.latency}ms)` : ''}
                </p>
              </div>
            </div>
            {getStatusBadge(edgeStatus.state)}
          </div>

          {/* Realtime Subscription Status */}
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-purple-50 text-purple-700">
                {realtimeStatus === 'SUBSCRIBED' ? (
                  <Wifi className="w-4 h-4" />
                ) : (
                  <WifiOff className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">Supabase Realtime</p>
                <p className="text-xs text-gray-500 truncate">
                  Status: {realtimeStatus}
                </p>
              </div>
            </div>
            {getStatusBadge(realtimeStatus)}
          </div>
        </div>
        {realtimeError && (
          <div role="alert" className="mx-4 mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <p className="font-semibold">Detail error Realtime ({realtimeError.status})</p>
            <p className="mt-1 break-words">{realtimeError.message}</p>
            {realtimeError.details && (
              <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[10px]">
                {JSON.stringify(realtimeError.details, null, 2)}
              </pre>
            )}
          </div>
        )}
        <div className="px-4 pb-4 flex items-center justify-between gap-3">
          <p className="text-[11px] text-gray-500">
            {reconnectAttempt > 0 ? `Percobaan reconnect: ${reconnectAttempt}/8` : 'Koneksi dipantau otomatis'}
          </p>
          {realtimeStatus !== 'SUBSCRIBED' && (
            <button
              onClick={onReconnectRealtime}
              className="rounded-full bg-[#008069] px-3 py-2 text-xs font-semibold text-white active:scale-95"
            >
              Hubungkan Ulang
            </button>
          )}
        </div>
      </div>

      {/* Data Summary */}
      <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
          Ringkasan Data Tersinkronisasi
        </h3>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-gray-50 rounded-xl p-2.5">
            <p className="text-lg font-bold text-gray-900">{counts.contacts}</p>
            <p className="text-[11px] text-gray-500">Kontak</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-2.5">
            <p className="text-lg font-bold text-gray-900">{counts.messages}</p>
            <p className="text-[11px] text-gray-500">Pesan</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-2.5">
            <p className="text-lg font-bold text-gray-900">{counts.statusEvents}</p>
            <p className="text-[11px] text-gray-500">Status Event</p>
          </div>
        </div>
      </div>

      {/* Security & Architecture Info */}
      <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2.5">
        <div className="flex items-center gap-2 text-gray-800 font-semibold text-sm">
          <Info className="w-4 h-4 text-[#008069]" />
          <span>Kebijakan Aplikasi Frontend</span>
        </div>
        <ul className="text-xs text-gray-600 space-y-1.5 list-disc pl-4">
          <li>Supabase menjadi Source of Truth untuk kontak, pesan, dan status.</li>
          <li>Pengiriman pesan teks dilakukan melalui Edge Function whatsapp-messages.</li>
          <li>Pembaruan pesan & status berjalan otomatis melalui Supabase Realtime.</li>
          <li>Konfigurasi backend dikelola secara terpusat dan tidak dapat diubah dari UI.</li>
        </ul>
      </div>
    </div>
  );
};

// ============================================================================
// 8. MAIN APPLICATION COMPONENT (SINGLE ENTRY POINT)
// ============================================================================
export default function App() {
  // Navigation State ('chats' | 'settings') & Selected Contact for Detail View
  const [activeTab, setActiveTab] = useState('chats');
  const [selectedContact, setSelectedContact] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Core Data States
  const [contacts, setContacts] = useState([]);
  const [contactOffset, setContactOffset] = useState(0);
  const [hasMoreContacts, setHasMoreContacts] = useState(false);
  const [loadingMoreContacts, setLoadingMoreContacts] = useState(false);
  const [recentMessages, setRecentMessages] = useState([]);
  const [contactMessages, setContactMessages] = useState([]);
  const [statusEvents, setStatusEvents] = useState([]);

  // Pagination State for Chat Detail
  const [detailOffset, setDetailOffset] = useState(0);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);

  // Loading & Error States
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [pendingSendAttempts, setPendingSendAttempts] = useState({});

  // Connection & Realtime Diagnostics States
  const [supabaseStatus, setSupabaseStatus] = useState({ state: 'checking', error: null });
  const [edgeStatus, setEdgeStatus] = useState({ state: 'checking', latency: null, error: null });
  const [realtimeStatus, setRealtimeStatus] = useState('CONNECTING');
  const [realtimeError, setRealtimeError] = useState(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [isCheckingDiagnostics, setIsCheckingDiagnostics] = useState(false);

  // Ref untuk mengakses selectedContact terbaru di dalam callback Realtime tanpa re-subscribe
  const selectedContactRef = useRef(null);
  const detailRequestRef = useRef(0);
  const deletedContactIdsRef = useRef(new Set());
  const deletedMessageIdsRef = useRef(new Set());
  const reconnectRealtimeRef = useRef(null);
  useEffect(() => {
    selectedContactRef.current = selectedContact;
  }, [selectedContact]);

  // --------------------------------------------------------------------------
  // A. HEALTH CHECK & DIAGNOSTICS
  // --------------------------------------------------------------------------
  const runDiagnostics = useCallback(async () => {
    setIsCheckingDiagnostics(true);
    setEdgeStatus((prev) => ({ ...prev, state: 'checking' }));
    setSupabaseStatus((prev) => ({ ...prev, state: 'checking' }));

    try {
      const health = await checkEdgeHealth();
      setEdgeStatus({ state: 'connected', latency: health.latency, error: null });
    } catch (err) {
      setEdgeStatus({ state: 'disconnected', latency: null, error: err.message });
    }

    try {
      const supabase = await getSupabaseClient();
      const { error } = await supabase
        .from('whatsapp_contact')
        .select('id')
        .limit(1);
      if (error) throw error;
      setSupabaseStatus({ state: 'connected', error: null });
    } catch (err) {
      setSupabaseStatus({ state: 'disconnected', error: err.message });
    }

    setIsCheckingDiagnostics(false);
  }, []);

  // --------------------------------------------------------------------------
  // B. FETCH INITIAL CONTACTS, RECENT MESSAGES & STATUS EVENTS
  // --------------------------------------------------------------------------
  const loadInitialData = useCallback(async () => {
    setInitialLoading(true);
    setInitialError(null);

    try {
      const [contactsRes, messagesRes] = await Promise.all([
        fetchContactsFromEdge(100, 0),
        fetchMessagesFromEdge({ limit: 100, offset: 0 })
      ]);

      setContacts((prev) => mergeRowsById(
        prev,
        contactsRes.data.filter((row) => !deletedContactIdsRef.current.has(row.id)),
        ['updated_at', 'created_at']
      ));
      setRecentMessages((prev) => mergeRowsById(
        prev,
        messagesRes.data.filter((row) => !deletedMessageIdsRef.current.has(row.id))
      ));
      setContactOffset(contactsRes.data.length);
      setHasMoreContacts(contactsRes.data.length === contactsRes.limit);
      setEdgeStatus((prev) => ({ ...prev, state: 'connected', error: null }));

      const metaIds = messagesRes.data.map((m) => m.meta_message_id).filter(Boolean);
      try {
        const events = await fetchStatusEventsFromSupabase(metaIds);
        setStatusEvents((prev) => mergeRowsById(prev, events, ['status_timestamp', 'created_at']));
        setSupabaseStatus({ state: 'connected', error: null });
      } catch (sbErr) {
        setSupabaseStatus({ state: 'disconnected', error: sbErr.message });
      }
    } catch (err) {
      setInitialError(err.message || "Terjadi kesalahan saat mengambil data dari server.");
      setEdgeStatus((prev) => ({ ...prev, state: 'disconnected', error: err.message }));
    } finally {
      setInitialLoading(false);
    }
  }, []);

  // --------------------------------------------------------------------------
  // C. FETCH MESSAGES FOR SELECTED CONTACT (CHAT DETAIL)
  // --------------------------------------------------------------------------
  const loadContactMessages = useCallback(async (contactId, offset = 0, append = false) => {
    if (!contactId) return;
    const requestId = ++detailRequestRef.current;

    if (append) {
      setLoadingMoreMessages(true);
    } else {
      setDetailLoading(true);
      setDetailError(null);
    }

    try {
      const limit = 50;
      const res = await fetchMessagesFromEdge({ limit, offset, contactId });
      const fetched = res.data;
      if (requestId !== detailRequestRef.current || selectedContactRef.current?.id !== contactId) return;

      setHasMoreMessages(fetched.length === limit);
      setDetailOffset(offset + fetched.length);

      setContactMessages((prev) => {
        if (!append) return mergeRowsById(
          prev.filter((message) => !deletedMessageIdsRef.current.has(message.id)),
          fetched.filter((message) => !deletedMessageIdsRef.current.has(message.id))
        );
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = fetched.filter((m) => !existingIds.has(m.id));
        return [...prev, ...uniqueOlder];
      });

      const metaIds = fetched.map((m) => m.meta_message_id).filter(Boolean);
      if (metaIds.length > 0) {
        const events = await fetchStatusEventsFromSupabase(metaIds);
        setStatusEvents((prev) => {
          const map = new Map(prev.map((e) => [e.id, e]));
          events.forEach((e) => map.set(e.id, e));
          return Array.from(map.values());
        });
      }
    } catch (err) {
      if (!append && requestId === detailRequestRef.current && selectedContactRef.current?.id === contactId) {
        setDetailError(err.message || "Gagal memuat pesan kontak.");
      }
    } finally {
      if (requestId === detailRequestRef.current) {
        setDetailLoading(false);
        setLoadingMoreMessages(false);
      }
    }
  }, []);

  const loadMoreContacts = useCallback(async () => {
    if (loadingMoreContacts || !hasMoreContacts) return;
    setLoadingMoreContacts(true);
    try {
      const res = await fetchContactsFromEdge(100, contactOffset);
      setContacts((prev) => mergeRowsById(
        prev,
        res.data.filter((row) => !deletedContactIdsRef.current.has(row.id)),
        ['updated_at', 'created_at']
      ));
      setContactOffset(contactOffset + res.data.length);
      setHasMoreContacts(res.data.length === res.limit);
    } catch (error) {
      setInitialError(error.message || "Gagal memuat kontak tambahan.");
    } finally {
      setLoadingMoreContacts(false);
    }
  }, [loadingMoreContacts, hasMoreContacts, contactOffset]);

  const handleSendText = useCallback(async (text, idempotencyKey) => {
    const contact = selectedContactRef.current;
    if (!contact?.id) return { ok: false, retryable: false, error: "Tidak ada kontak yang sedang dibuka." };
    const recipient = contact.phone_number || contact.wa_id;
    if (!recipient) return { ok: false, retryable: false, error: "Nomor WhatsApp kontak tidak tersedia." };

    setIsSendingMessage(true);
    try {
      const result = await sendTextToEdge({ to: recipient, text, idempotencyKey });
      await Promise.allSettled([
        loadContactMessages(contact.id, 0, false),
        loadInitialData()
      ]);
      return { ok: true, replayed: !!result.replayed };
    } catch (error) {
      const isUncertain = !error.status || error.status >= 500;
      return {
        ok: false,
        retryable: isUncertain,
        error: isUncertain
          ? "Status pengiriman belum dapat dipastikan. Kirim ulang teks yang sama untuk memeriksa permintaan dengan idempotency key yang sama; jangan membuat pesan baru sebelum statusnya jelas."
          : (error.message || "Pesan gagal dikirim.")
      };
    } finally {
      setIsSendingMessage(false);
    }
  }, [loadContactMessages, loadInitialData]);

  const handleSendInteractive = useCallback(async (payload, idempotencyKey) => {
    const contact = selectedContactRef.current;
    if (!contact?.id) return { ok: false, retryable: false, error: "Tidak ada kontak yang sedang dibuka." };
    const recipient = contact.phone_number || contact.wa_id;
    if (!recipient) return { ok: false, retryable: false, error: "Nomor WhatsApp kontak tidak tersedia." };

    setIsSendingMessage(true);
    try {
      const result = await sendPayloadToEdge({
        to: recipient,
        type: payload.type,
        payload: payload.payload,
        idempotencyKey
      });
      await Promise.allSettled([
        loadContactMessages(contact.id, 0, false),
        loadInitialData()
      ]);
      return { ok: true, replayed: !!result.replayed };
    } catch (error) {
      const isUncertain = !error.status || error.status >= 500;
      return {
        ok: false,
        retryable: isUncertain,
        error: isUncertain
          ? "Status pengiriman belum dapat dipastikan. Kirim ulang payload yang sama dengan idempotency key yang sama."
          : (error.message || "Pesan interaktif gagal dikirim.")
      };
    } finally {
      setIsSendingMessage(false);
    }
  }, [loadContactMessages, loadInitialData]);

  // Trigger initial fetch & health check
  useEffect(() => {
    loadInitialData();
    runDiagnostics();
  }, [loadInitialData, runDiagnostics]);

  // Trigger fetch detail saat selectedContact berubah
  useEffect(() => {
    if (selectedContact?.id) {
      setContactMessages([]);
      setDetailOffset(0);
      setHasMoreMessages(false);
      loadContactMessages(selectedContact.id, 0, false);
    }
  }, [selectedContact?.id, loadContactMessages]);

  // --------------------------------------------------------------------------
  // D. SUPABASE REALTIME LIFECYCLE (3 TABLES + DIAGNOSTICS + RECOVERY)
  // --------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    let activeChannel = null;
    let activeClient = null;
    let reconnectTimer = null;
    let retryAttempt = 0;
    let generation = 0;
    let isConnecting = false;
    let hasConnectedOnce = false;
    let lastStatus = 'CONNECTING';

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const getErrorDetails = (error) => {
      if (!error) return null;
      return {
        name: error.name || null,
        message: error.message || String(error),
        code: error.code || null,
        details: error.details || null,
        hint: error.hint || null,
        cause: error.cause ? (error.cause.message || String(error.cause)) : null
      };
    };

    const scheduleReconnect = (status, error, currentGeneration) => {
      if (!isMounted || currentGeneration !== generation) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        lastStatus = 'OFFLINE';
        setRealtimeStatus('OFFLINE');
        return;
      }
      if (reconnectTimer !== null) return;
      if (retryAttempt >= 8) {
        lastStatus = 'RECONNECT_REQUIRED';
        setRealtimeStatus('RECONNECT_REQUIRED');
        console.error('[WhatsApp Realtime] Automatic reconnect limit reached.', {
          status, error, attempts: retryAttempt
        });
        return;
      }

      retryAttempt += 1;
      setReconnectAttempt(retryAttempt);
      const delay = Math.min(1000 * (2 ** (retryAttempt - 1)), 30000);
      lastStatus = 'RECONNECTING';
      setRealtimeStatus('RECONNECTING');
      console.warn('[WhatsApp Realtime] Scheduling reconnect.', {
        status, error, attempt: retryAttempt, delay
      });

      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connectRealtime();
      }, delay);
    };

    const connectRealtime = async (manual = false) => {
      if (!isMounted || isConnecting) return;
      isConnecting = true;
      if (manual) {
        retryAttempt = 0;
        setReconnectAttempt(0);
        setRealtimeError(null);
        clearReconnectTimer();
      }

      const currentGeneration = ++generation;
      lastStatus = 'CONNECTING';
      setRealtimeStatus('CONNECTING');

      try {
        const supabase = await getSupabaseClient();
        if (!isMounted || currentGeneration !== generation) return;
        activeClient = supabase;

        if (activeChannel) {
          const previousChannel = activeChannel;
          activeChannel = null;
          await supabase.removeChannel(previousChannel);
          if (!isMounted || currentGeneration !== generation) return;
        }

        const channel = supabase
          .channel('whatsapp-realtime-monitor')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'whatsapp_contact' },
            (payload) => {
              const { eventType, new: newRow, old: oldRow } = payload;
              if (eventType === 'INSERT' && newRow) deletedContactIdsRef.current.delete(newRow.id);
              if (eventType === 'DELETE' && oldRow) deletedContactIdsRef.current.add(oldRow.id);
              setContacts((prev) => {
                if (eventType === 'INSERT' && newRow) {
                  if (prev.some((contact) => contact.id === newRow.id)) return prev;
                  return [newRow, ...prev];
                }
                if (eventType === 'UPDATE' && newRow) {
                  return prev.map((contact) => contact.id === newRow.id ? { ...contact, ...newRow } : contact);
                }
                if (eventType === 'DELETE' && oldRow) {
                  return prev.filter((contact) => contact.id !== oldRow.id);
                }
                return prev;
              });
              if (eventType === 'UPDATE' && newRow && selectedContactRef.current?.id === newRow.id) {
                setSelectedContact((prev) => prev ? { ...prev, ...newRow } : prev);
              }
              if (eventType === 'DELETE' && oldRow && selectedContactRef.current?.id === oldRow.id) {
                setSelectedContact(null);
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'whatsapp_messages' },
            (payload) => {
              const { eventType, new: newRow, old: oldRow } = payload;
              if (eventType === 'INSERT' && newRow) deletedMessageIdsRef.current.delete(newRow.id);
              if (eventType === 'DELETE' && oldRow) deletedMessageIdsRef.current.add(oldRow.id);

              setRecentMessages((prev) => {
                if (eventType === 'INSERT' && newRow) {
                  if (prev.some((message) => message.id === newRow.id)) return prev;
                  return [newRow, ...prev];
                }
                if (eventType === 'UPDATE' && newRow) {
                  return prev.map((message) => message.id === newRow.id ? { ...message, ...newRow } : message);
                }
                if (eventType === 'DELETE' && oldRow) {
                  return prev.filter((message) => message.id !== oldRow.id);
                }
                return prev;
              });

              const activeContactId = selectedContactRef.current?.id;
              if (activeContactId) {
                if (eventType === 'INSERT' && newRow && newRow.contact_id === activeContactId) {
                  setContactMessages((prev) => prev.some((message) => message.id === newRow.id) ? prev : [...prev, newRow]);
                } else if (eventType === 'UPDATE' && newRow && newRow.contact_id === activeContactId) {
                  setContactMessages((prev) => prev.map((message) =>
                    message.id === newRow.id ? { ...message, ...newRow } : message
                  ));
                } else if (eventType === 'DELETE' && oldRow) {
                  setContactMessages((prev) => prev.filter((message) => message.id !== oldRow.id));
                }
              }
            }
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'whatsapp_message_status_events' },
            (payload) => {
              const { eventType, new: newRow, old: oldRow } = payload;
              setStatusEvents((prev) => {
                if (eventType === 'INSERT' && newRow) {
                  return prev.some((event) => event.id === newRow.id) ? prev : [newRow, ...prev];
                }
                if (eventType === 'UPDATE' && newRow) {
                  return prev.map((event) => event.id === newRow.id ? { ...event, ...newRow } : event);
                }
                if (eventType === 'DELETE' && oldRow) {
                  return prev.filter((event) => event.id !== oldRow.id);
                }
                return prev;
              });
            }
          );

        activeChannel = channel;
        channel.subscribe((status, error) => {
          if (!isMounted || currentGeneration !== generation) return;
          lastStatus = status;
          const details = getErrorDetails(error);
          console.info('[WhatsApp Realtime] Subscription status.', {
            status,
            error: details,
            channel: 'whatsapp-realtime-monitor',
            attempt: retryAttempt
          });
          setRealtimeStatus(status);

          if (status === 'SUBSCRIBED') {
            clearReconnectTimer();
            retryAttempt = 0;
            setReconnectAttempt(0);
            setRealtimeError(null);
            if (hasConnectedOnce) {
              const selectedId = selectedContactRef.current?.id;
              Promise.allSettled([
                loadInitialData(),
                selectedId ? loadContactMessages(selectedId, 0, false) : Promise.resolve()
              ]).then((results) => {
                if (isMounted && currentGeneration === generation) {
                  const failures = results.filter((result) => result.status === 'rejected');
                  if (failures.length) console.warn('[WhatsApp Realtime] Resync failures.', failures);
                }
              });
            }
            hasConnectedOnce = true;
            return;
          }

          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setRealtimeError({
              status,
              message: details?.message || `Realtime subscription status: ${status}`,
              details
            });
            scheduleReconnect(status, error, currentGeneration);
          }
        });
      } catch (error) {
        if (!isMounted || currentGeneration !== generation) return;
        const details = getErrorDetails(error);
        const message = details?.message || 'Gagal menginisialisasi Supabase Realtime.';
        lastStatus = 'CHANNEL_ERROR';
        setRealtimeStatus('CHANNEL_ERROR');
        setRealtimeError({ status: 'CHANNEL_ERROR', message, details });
        console.error('[WhatsApp Realtime] Initialization failed.', error);
        scheduleReconnect('CHANNEL_ERROR', error, currentGeneration);
      } finally {
        isConnecting = false;
      }
    };

    const handleOnline = () => {
      if (lastStatus !== 'SUBSCRIBED') connectRealtime(true);
    };
    const handleOffline = () => {
      clearReconnectTimer();
      lastStatus = 'OFFLINE';
      setRealtimeStatus('OFFLINE');
      setRealtimeError({
        status: 'OFFLINE',
        message: 'Browser sedang offline. Realtime akan mencoba tersambung saat jaringan pulih.',
        details: null
      });
    };

    reconnectRealtimeRef.current = (manual = false) => {
      if (manual) {
        retryAttempt = 0;
        setReconnectAttempt(0);
      }
      clearReconnectTimer();
      connectRealtime(manual);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    connectRealtime();

    return () => {
      isMounted = false;
      generation += 1;
      clearReconnectTimer();
      reconnectRealtimeRef.current = null;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (activeClient && activeChannel) {
        const channelToRemove = activeChannel;
        activeChannel = null;
        activeClient.removeChannel(channelToRemove);
      }
    };
  }, [loadInitialData, loadContactMessages]);

  const handleReconnectRealtime = useCallback(() => {
    if (reconnectRealtimeRef.current) reconnectRealtimeRef.current(true);
  }, []);

  const handleRefresh = useCallback(() => {
    loadInitialData();
    runDiagnostics();
    if (realtimeStatus !== 'SUBSCRIBED') handleReconnectRealtime();
  }, [loadInitialData, runDiagnostics, realtimeStatus, handleReconnectRealtime]);

  // --------------------------------------------------------------------------
  // E. DERIVED STATE: STATUS EVENTS MAP & SORTED CONVERSATIONS
  // --------------------------------------------------------------------------
  const statusEventsMap = useMemo(() => {
    const map = {};
    // Urutkan ascending dulu sehingga event terbaru menimpa yang lama
    const sorted = [...statusEvents].sort((a, b) => {
      const tA = new Date(a.status_timestamp || a.created_at || 0).getTime();
      const tB = new Date(b.status_timestamp || b.created_at || 0).getTime();
      return tA - tB;
    });
    sorted.forEach((ev) => {
      if (ev.meta_message_id) {
        map[ev.meta_message_id] = ev;
      }
    });
    return map;
  }, [statusEvents]);

  const conversations = useMemo(() => {
    // Kelompokkan pesan terbaru per contact_id
    const lastMessageByContact = new Map();
    recentMessages.forEach((msg) => {
      if (!msg.contact_id) return;
      const existing = lastMessageByContact.get(msg.contact_id);
      if (!existing) {
        lastMessageByContact.set(msg.contact_id, msg);
      } else {
        const existingTime = new Date(existing.message_timestamp || existing.created_at || 0).getTime();
        const currentTime = new Date(msg.message_timestamp || msg.created_at || 0).getTime();
        if (currentTime >= existingTime) {
          lastMessageByContact.set(msg.contact_id, msg);
        }
      }
    });

    // Gabungkan daftar kontak dengan pesan terakhirnya
    const combined = contacts.map((contact) => {
      const lastMessage = lastMessageByContact.get(contact.id) || null;
      const latestEvent = lastMessage?.meta_message_id
        ? statusEventsMap[lastMessage.meta_message_id]
        : null;
      const effectiveStatus = lastMessage?.status || latestEvent?.status || null;

      const sortTimestamp = new Date(
        lastMessage?.message_timestamp ||
        lastMessage?.created_at ||
        contact.updated_at ||
        contact.created_at ||
        0
      ).getTime();

      return {
        contact,
        lastMessage,
        effectiveStatus,
        sortTimestamp
      };
    });

    // Urutkan berdasarkan pesan/aktivitas terbaru
    return combined.sort((a, b) => b.sortTimestamp - a.sortTimestamp);
  }, [contacts, recentMessages, statusEventsMap]);

  // --------------------------------------------------------------------------
  // F. MOBILE VIEWPORT & RENDER LAYOUT
  // --------------------------------------------------------------------------
  const isDetailView = activeTab === 'chats' && selectedContact !== null;

  return (
    <div className="h-full min-h-0 w-full bg-gray-900 flex justify-center items-stretch select-none sm:p-4">
      {/* Mobile-First App Shell (Full height, no horizontal overflow) */}
      <div className="w-full max-w-[500px] h-full min-h-0 bg-white sm:rounded-[28px] sm:shadow-2xl sm:border sm:border-gray-800 flex flex-col overflow-hidden relative">
        
        {/* ================================================================
            FIXED TOP HEADER
           ================================================================ */}
        <header className="bg-[#008069] text-white px-4 py-3 flex items-center justify-between shrink-0 shadow-xs z-20">
          {isDetailView ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                onClick={() => setSelectedContact(null)}
                className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10 active:bg-white/20 transition-colors"
                aria-label="Kembali ke daftar chat"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div
                className={`w-9 h-9 rounded-full ${getAvatarColor(
                  selectedContact.id
                )} flex items-center justify-center text-sm font-semibold shrink-0 border border-white/20`}
              >
                {getContactInitials(getContactDisplayName(selectedContact))}
              </div>

              <div className="min-w-0 flex-1">
                <h1 className="text-[15px] font-semibold leading-tight truncate">
                  {getContactDisplayName(selectedContact)}
                </h1>
                <p className="text-[11px] text-emerald-100 truncate">
                  {selectedContact.phone_number || selectedContact.wa_id || "Kontak WhatsApp"}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full">
              <div>
                <h1 className="text-lg font-bold tracking-tight leading-none">
                  {activeTab === 'chats' ? 'WhatsApp' : 'Pengaturan'}
                </h1>
                <p className="text-[10px] text-emerald-100 mt-0.5 flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      realtimeStatus === 'SUBSCRIBED' ? 'bg-emerald-300' : 'bg-amber-300'
                    }`}
                  />
                  <span>
                    {realtimeStatus === 'SUBSCRIBED' ? 'Realtime Aktif' : realtimeStatus === 'OFFLINE' ? 'Offline' : realtimeStatus === 'RECONNECT_REQUIRED' ? 'Perlu Hubungkan Ulang' : realtimeStatus === 'RECONNECTING' ? 'Menghubungkan Ulang...' : 'Menghubungkan...'}
                  </span>
                </p>
              </div>

              <button
                onClick={handleRefresh}
                className="p-2 rounded-full hover:bg-white/10 active:bg-white/20 transition-colors"
                title="Segarkan Data"
              >
                <RefreshCw className={`w-4 h-4 ${initialLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}
        </header>

        {/* ================================================================
            SCROLLABLE MAIN CONTENT AREA
           ================================================================ */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {activeTab === 'chats' && !selectedContact && (
            <ChatsPage
              conversations={conversations}
              loading={initialLoading}
              error={initialError}
              onRetry={loadInitialData}
              onSelectContact={(contact) => setSelectedContact(contact)}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              hasMoreContacts={hasMoreContacts}
              loadingMoreContacts={loadingMoreContacts}
              onLoadMoreContacts={loadMoreContacts}
            />
          )}

          {activeTab === 'chats' && selectedContact && (
            <ChatDetailPage
              contact={selectedContact}
              messages={contactMessages}
              statusEventsMap={statusEventsMap}
              onSendMessage={handleSendText}
              onSendInteractive={handleSendInteractive}
              isSending={isSendingMessage}
              pendingSendAttempt={pendingSendAttempts[selectedContact.id] || null}
              onPendingSendAttemptChange={(attempt) => setPendingSendAttempts((prev) => {
                const next = { ...prev };
                if (attempt) next[selectedContact.id] = attempt;
                else delete next[selectedContact.id];
                return next;
              })}
              loading={detailLoading}
              error={detailError}
              onRetry={() => loadContactMessages(selectedContact.id, 0, false)}
              hasMore={hasMoreMessages}
              loadingMore={loadingMoreMessages}
              onLoadMore={() => loadContactMessages(selectedContact.id, detailOffset, true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsPage
              supabaseStatus={supabaseStatus}
              edgeStatus={edgeStatus}
              realtimeStatus={realtimeStatus}
              realtimeError={realtimeError}
              reconnectAttempt={reconnectAttempt}
              onReconnectRealtime={handleReconnectRealtime}
              onRunDiagnostics={runDiagnostics}
              isChecking={isCheckingDiagnostics}
              counts={{
                contacts: contacts.length,
                messages: recentMessages.length,
                statusEvents: statusEvents.length
              }}
            />
          )}
        </main>

        {/* ================================================================
            FIXED BOTTOM NAVIGATION (CHATS & SETTINGS)
           ================================================================ */}
        {!isDetailView && (
          <nav className="bg-white border-t border-gray-200 px-6 py-2 flex items-center justify-around shrink-0 z-20">
            <button
              onClick={() => {
                setActiveTab('chats');
                setSelectedContact(null);
              }}
              className="flex flex-col items-center gap-1 py-1 px-4 rounded-xl transition-colors"
            >
              <div
                className={`px-4 py-1 rounded-full transition-colors ${
                  activeTab === 'chats' ? 'bg-[#d9fdd3] text-[#008069]' : 'text-gray-500'
                }`}
              >
                <MessageSquare className="w-5 h-5" />
              </div>
              <span
                className={`text-xs font-semibold ${
                  activeTab === 'chats' ? 'text-gray-900' : 'text-gray-500'
                }`}
              >
                Chats
              </span>
            </button>

            <button
              onClick={() => {
                setActiveTab('settings');
                setSelectedContact(null);
              }}
              className="flex flex-col items-center gap-1 py-1 px-4 rounded-xl transition-colors"
            >
              <div
                className={`px-4 py-1 rounded-full transition-colors ${
                  activeTab === 'settings' ? 'bg-[#d9fdd3] text-[#008069]' : 'text-gray-500'
                }`}
              >
                <Settings className="w-5 h-5" />
              </div>
              <span
                className={`text-xs font-semibold ${
                  activeTab === 'settings' ? 'text-gray-900' : 'text-gray-500'
                }`}
              >
                Settings
              </span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}