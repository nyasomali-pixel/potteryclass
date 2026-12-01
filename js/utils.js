// Utility functions for PotteryClass Web App (PRD §04, §17, §21, §24)

export function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatKRW(amount) {
  const num = Number(amount || 0);
  return num.toLocaleString('ko-KR') + '원';
}

export function toSeoulDateStr(tsOrDate) {
  const d = tsOrDate instanceof Date ? tsOrDate : new Date(tsOrDate);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function toSeoulTimeStr(tsOrDate) {
  const d = tsOrDate instanceof Date ? tsOrDate : new Date(tsOrDate);
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(d);
}

export function formatSeoulDateTime(ts) {
  if (!ts) return '-';
  const d = new Date(ts);
  const date = toSeoulDateStr(d);
  const time = toSeoulTimeStr(d);
  return `${date} ${time}`;
}

export function formatKoreanDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 3, 0, 0));
  const weekday = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    weekday: 'short'
  }).format(dt);
  return `${m}월 ${d}일 (${weekday})`;
}

export function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '');
}

export function formatPhone(phone) {
  const digits = normalizePhone(phone);
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone || '';
}

export function maskPhone(phone) {
  const digits = normalizePhone(phone);
  if (digits.length >= 10) {
    return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
  }
  return '***-****';
}

// 128-bit+ high-entropy random token (PRD §06)
export function generateTokenHex(byteLength = 16) {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

// Deterministic hash for local simulation (server stores hash only)
export function hashSync(input) {
  const str = String(input || '');
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
}

// CSV Formula Injection Prevention + UTF-8 BOM (PRD §24, T21)
export function escapeCsvCell(value) {
  let str = String(value == null ? '' : value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename, headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(','))
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ICS Calendar file generator (PRD F46)
export function downloadIcs(booking, studio) {
  const pad = (n) => String(n).padStart(2, '0');
  const toIcsUtc = (ts) => {
    const d = new Date(ts);
    return (
      d.getUTCFullYear() +
      pad(d.getUTCMonth() + 1) +
      pad(d.getUTCDate()) +
      'T' +
      pad(d.getUTCHours()) +
      pad(d.getUTCMinutes()) +
      pad(d.getUTCSeconds()) +
      'Z'
    );
  };
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PotteryClass//KR//EN',
    'BEGIN:VEVENT',
    `UID:${booking.id}@potteryclass.local`,
    `DTSTAMP:${toIcsUtc(Date.now())}`,
    `DTSTART:${toIcsUtc(booking.startAt)}`,
    `DTEND:${toIcsUtc(booking.endAt)}`,
    `SUMMARY:[${studio.name}] ${booking.classTitle} (${booking.people}명)`,
    `LOCATION:${studio.address || ''}`,
    `DESCRIPTION:예약번호 ${booking.publicNumber}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pottery-${booking.publicNumber}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3400);
}

export const BOOKING_STATUS_LABEL = {
  HELD: { text: '입금/결제 대기', cls: 'badge-warn' },
  CONFIRMED: { text: '예약 확정', cls: 'badge-success' },
  CANCELLED: { text: '취소됨', cls: 'badge-neutral' },
  EXPIRED: { text: '기한 만료', cls: 'badge-danger' },
  ATTENDED: { text: '방문 완료', cls: 'badge-info' },
  NO_SHOW: { text: '노쇼', cls: 'badge-danger' }
};

export const PAYMENT_STATUS_LABEL = {
  UNPAID: { text: '미결제', cls: 'badge-warn' },
  REPORTED: { text: '입금 신고됨', cls: 'badge-info' },
  VERIFYING: { text: '결제 검증 중', cls: 'badge-info' },
  PAID: { text: '결제 완료', cls: 'badge-success' },
  FAILED: { text: '결제 실패', cls: 'badge-danger' },
  RECONCILE: { text: '대사 필요', cls: 'badge-danger' },
  REFUND_PENDING: { text: '환불 대기', cls: 'badge-warn' },
  PARTIAL_REFUNDED: { text: '부분 환불', cls: 'badge-neutral' },
  REFUNDED: { text: '환불 완료', cls: 'badge-neutral' }
};

export const WORK_STAGE_LABEL = {
  IN_PROGRESS: { text: '제작 중 (건조/소성)', cls: 'badge-warn' },
  READY: { text: '완성 (수령 가능)', cls: 'badge-success' },
  COLLECTED: { text: '수령 완료', cls: 'badge-neutral' }
};
