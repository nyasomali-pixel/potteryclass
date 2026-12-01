// Simulated Server API + Firestore Transactional Store (PRD §12~§16, §20~§22)
import {
  toSeoulDateStr,
  toSeoulTimeStr,
  normalizePhone,
  hashSync,
  generateTokenHex
} from './utils.js';

const STORAGE_KEY = 'pottery_studio_db_v1';
const ADMIN_SESSION_KEY = 'pottery_admin_session_v1';

function nowMs() {
  return Date.now();
}

function makeSeoulTs(dateStr, timeStr) {
  // Asia/Seoul is UTC+9
  return new Date(`${dateStr}T${timeStr}:00+09:00`).getTime();
}

function addDaysStr(baseDateStr, offsetDays) {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays, 3, 0, 0));
  return toSeoulDateStr(dt);
}

function buildSeedData() {
  const todayStr = toSeoulDateStr(nowMs());
  const studioId = 'studio-ongi';

  const studios = {
    [studioId]: {
      id: studioId,
      name: '온기 도예 공방 (가칭)',
      timezone: 'Asia/Seoul',
      address: '서울시 마포구 연남로 21길 14, 1층',
      contact: '02-332-0842',
      instagram: '@ongi_pottery_studio',
      parking: '건물 뒤편 공영주차장 이용 (도보 2분, 1시간 지원)',
      bankName: '카카오뱅크',
      accountNumber: '3333-08-2948102',
      accountHolder: '온기도예(김도예)',
      active: true,
      settings: {
        bankHoldMinutes: 60,
        pgHoldMinutes: 10,
        extensionMinutes: 30,
        cutoffMinutes: 180, // 3시간 전 마감
        bookingWindowDays: 60,
        prepMinutes: 30,
        sameDayReminder: true,
        faq: [
          { q: '도자기 완성까지 얼마나 걸리나요?', a: '건조 및 초벌·유약·재벌 소성까지 약 3~4주 소요됩니다. 완성 시 선택하신 채널로 안내드립니다.' },
          { q: '손톱이 길어도 물레 체험이 가능한가요?', a: '물레 성형 시 손톱이 짧으면 더 편하고 안전합니다. 앞치마와 토시는 공방에서 무료로 제공합니다.' },
          { q: '주차가 가능한가요?', a: '인근 연남 공영주차장 이용 시 1시간 주차권을 지원해 드립니다.' }
        ]
      }
    }
  };

  const admins = {
    'uid-owner-01': {
      uid: 'uid-owner-01',
      email: 'owner@ongi-pottery.kr',
      name: '김도예 대표',
      studioId,
      role: 'OWNER',
      active: true
    },
    'uid-staff-02': {
      uid: 'uid-staff-02',
      email: 'staff@ongi-pottery.kr',
      name: '이물레 강사',
      studioId,
      role: 'MANAGER',
      active: true
    }
  };

  const policies = [
    {
      version: '2026-11-v1',
      privacyVersion: '2026-11-p1',
      cutoffMinutes: 180,
      bookingWindowDays: 60,
      refundRules: [
        { minHoursBefore: 72, rate: 1.0, label: '수업 3일 전까지 100% 환불' },
        { minHoursBefore: 24, rate: 0.5, label: '수업 1일 전까지 50% 환불' },
        { minHoursBefore: 0, rate: 0.0, label: '당일 취소 환불 불가 (공방 사정 시 100%)' }
      ],
      publishedAt: nowMs() - 86400000 * 10
    }
  ];

  const classes = [
    {
      id: 'cls-wheel',
      studioId,
      title: '나만의 물레 성형 원데이',
      description: '물레 위에서 흙의 감촉을 느끼며 밥그릇·면기·머그 중 1점을 빚어보는 대표 체험입니다.',
      price: 55000,
      durationMin: 90,
      minPeople: 1,
      maxPeople: 6,
      bookingType: 'SHARED',
      pricingType: 'PER_PERSON',
      ageMin: 10,
      guardianRequired: false,
      included: '흙 1kg, 초벌·유약·재벌 소성비 포함, 앞치마 대여',
      color: '#A66B50',
      active: true,
      version: 1
    },
    {
      id: 'cls-hand',
      studioId,
      title: '코일링 핸드빌딩 머그컵',
      description: '손으로 천천히 쌓아 올리는 도자기. 감성적인 비정형 머그컵과 소접시 세트를 만듭니다.',
      price: 48000,
      durationMin: 120,
      minPeople: 1,
      maxPeople: 8,
      bookingType: 'SHARED',
      pricingType: 'PER_PERSON',
      ageMin: 7,
      guardianRequired: true,
      included: '백자토 1.2kg, 색소지/페인팅 도구, 소성비 포함',
      color: '#71856A',
      active: true,
      version: 1
    },
    {
      id: 'cls-private',
      studioId,
      title: '커플·프라이빗 단독 클래스',
      description: '우리 팀만 단독으로 공간을 사용하며 물레 2점 + 핸드빌딩 자유 제작을 진행합니다.',
      price: 180000,
      durationMin: 120,
      minPeople: 2,
      maxPeople: 4,
      bookingType: 'PRIVATE',
      pricingType: 'PER_GROUP',
      ageMin: 14,
      guardianRequired: false,
      included: '단독 공간 대관, 웰컴 티, 1인 2점 소성비 포함',
      color: '#6E5A4F',
      active: true,
      version: 1
    }
  ];

  const scheduleTemplates = [
    { id: 'tpl-1', studioId, classId: 'cls-wheel', weekdays: [2, 3, 4, 5, 6, 0], localTime: '11:00', durationMin: 90, capacity: 6, resourceId: 'room-a', active: true, version: 1 },
    { id: 'tpl-2', studioId, classId: 'cls-wheel', weekdays: [2, 3, 4, 5, 6, 0], localTime: '14:00', durationMin: 90, capacity: 6, resourceId: 'room-a', active: true, version: 1 },
    { id: 'tpl-3', studioId, classId: 'cls-hand', weekdays: [3, 5, 6, 0], localTime: '16:30', durationMin: 120, capacity: 8, resourceId: 'room-a', active: true, version: 1 },
    { id: 'tpl-4', studioId, classId: 'cls-private', weekdays: [5, 6, 0], localTime: '19:00', durationMin: 120, capacity: 4, resourceId: 'room-a', active: true, version: 1 }
  ];

  const slots = [];
  for (let offset = 0; offset < 21; offset++) {
    const dStr = addDaysStr(todayStr, offset);
    const dt = new Date(`${dStr}T12:00:00+09:00`);
    const wd = dt.getUTCDay();
    scheduleTemplates.forEach((tpl) => {
      if (!tpl.weekdays.includes(wd)) return;
      const cls = classes.find((c) => c.id === tpl.classId);
      const startAt = makeSeoulTs(dStr, tpl.localTime);
      const endAt = startAt + tpl.durationMin * 60000;
      const cutoffAt = startAt - 180 * 60000;
      slots.push({
        id: `slot-${dStr}-${tpl.classId}-${tpl.localTime.replace(':', '')}`,
        studioId,
        classId: tpl.classId,
        templateId: tpl.id,
        startAt,
        endAt,
        cutoffAt,
        capacity: tpl.capacity,
        heldCount: 0,
        confirmedCount: 0,
        status: 'OPEN',
        bookingType: cls.bookingType,
        pricingType: cls.pricingType,
        price: cls.price,
        resourceId: tpl.resourceId,
        version: 1
      });
    });
  }

  // Seed sample bookings so admin & customer demo feel alive immediately
  const tomorrowStr = addDaysStr(todayStr, 1);
  const dayAfterStr = addDaysStr(todayStr, 2);
  const slot1 = slots.find((s) => s.id.startsWith(`slot-${tomorrowStr}-cls-wheel-1100`)) || slots[0];
  const slot2 = slots.find((s) => s.id.startsWith(`slot-${tomorrowStr}-cls-wheel-1400`)) || slots[1];
  const slot3 = slots.find((s) => s.id.startsWith(`slot-${dayAfterStr}-cls-hand-1630`)) || slots[2];

  const bookings = [];
  const bookingPrivate = {};
  const bookingTokens = {};
  const payments = [];
  const refunds = [];
  const notifications = [];
  const works = [];
  const workEvents = [];
  const reconciliation = [];
  const bookingChanges = [];
  const uniqueKeys = {};
  const holdLocks = {};
  const auditLogs = [];

  if (slot1) {
    slot1.confirmedCount += 2;
    const b1Id = 'bk-demo-1001';
    const rawTok1 = 'demo1001secrettoken9a8b7c6d5e4f';
    bookings.push({
      id: b1Id,
      studioId,
      publicNumber: 'OG-261201-101',
      slotId: slot1.id,
      classId: slot1.classId,
      classTitle: '나만의 물레 성형 원데이',
      startAt: slot1.startAt,
      endAt: slot1.endAt,
      people: 2,
      unitPrice: 55000,
      total: 110000,
      pricingType: 'PER_PERSON',
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
      paymentMethod: 'PG',
      notificationChannel: 'ALIMTALK',
      expiresAt: nowMs() + 3600000,
      holdReleased: false,
      extensionUsed: false,
      policyVersion: '2026-11-v1',
      policySnapshot: policies[0],
      source: 'CUSTOMER',
      createdAt: nowMs() - 7200000,
      updatedAt: nowMs() - 7100000,
      version: 2
    });
    bookingPrivate[b1Id] = {
      bookingId: b1Id,
      studioId,
      name: '박서연',
      phone: '01091234567',
      phoneHash: hashSync('01091234567'),
      note: '커플 머그컵 2개 만들고 싶어요',
      depositor: '',
      consentAt: nowMs() - 7200000,
      privacyVersion: '2026-11-p1',
      fallbackConsent: true
    };
    bookingTokens[b1Id] = {
      bookingId: b1Id,
      tokenHash: hashSync(rawTok1),
      expiresAt: slot1.endAt + 86400000 * 60,
      revokedAt: null
    };
    payments.push({
      id: 'pay-demo-1',
      studioId,
      bookingId: b1Id,
      method: 'PG',
      amount: 110000,
      currency: 'KRW',
      status: 'PAID',
      providerOrderId: 'ORD-DEMO-1001',
      providerPaymentId: 'PG-KEY-1001',
      verifiedAt: nowMs() - 7100000,
      createdAt: nowMs() - 7200000
    });
    notifications.push({
      id: 'noti-demo-1',
      studioId,
      bookingId: b1Id,
      eventId: `CONFIRMED:${b1Id}`,
      channel: 'ALIMTALK',
      status: 'SENT',
      attempts: 1,
      providerId: 'msg-1001',
      createdAt: nowMs() - 7100000
    });
  }

  if (slot2) {
    slot2.heldCount += 1;
    const b2Id = 'bk-demo-1002';
    const rawTok2 = 'demo1002secrettoken1a2b3c4d5e6f';
    bookings.push({
      id: b2Id,
      studioId,
      publicNumber: 'OG-261201-102',
      slotId: slot2.id,
      classId: slot2.classId,
      classTitle: '나만의 물레 성형 원데이',
      startAt: slot2.startAt,
      endAt: slot2.endAt,
      people: 1,
      unitPrice: 55000,
      total: 55000,
      pricingType: 'PER_PERSON',
      status: 'HELD',
      paymentStatus: 'REPORTED',
      paymentMethod: 'BANK_TRANSFER',
      notificationChannel: 'SMS',
      expiresAt: nowMs() + 45 * 60000,
      holdReleased: false,
      extensionUsed: false,
      policyVersion: '2026-11-v1',
      policySnapshot: policies[0],
      source: 'CUSTOMER',
      createdAt: nowMs() - 900000,
      updatedAt: nowMs() - 300000,
      version: 2
    });
    bookingPrivate[b2Id] = {
      bookingId: b2Id,
      studioId,
      name: '이준호',
      phone: '01044556677',
      phoneHash: hashSync('01044556677'),
      note: '',
      depositor: '이준호',
      consentAt: nowMs() - 900000,
      privacyVersion: '2026-11-p1',
      fallbackConsent: false
    };
    bookingTokens[b2Id] = {
      bookingId: b2Id,
      tokenHash: hashSync(rawTok2),
      expiresAt: slot2.endAt + 86400000 * 60,
      revokedAt: null
    };
    holdLocks[`${studioId}:${hashSync('01044556677')}`] = {
      bookingId: b2Id,
      expiresAt: nowMs() + 45 * 60000
    };
    payments.push({
      id: 'pay-demo-2',
      studioId,
      bookingId: b2Id,
      method: 'BANK_TRANSFER',
      amount: 55000,
      currency: 'KRW',
      status: 'REPORTED',
      createdAt: nowMs() - 900000
    });
  }

  if (slot3) {
    // Past-like attended demo work item
    const b3Id = 'bk-demo-1003';
    const rawTok3 = 'demo1003secrettoken7f8e9d0c1b2a';
    bookings.push({
      id: b3Id,
      studioId,
      publicNumber: 'OG-261128-089',
      slotId: slot3.id,
      classId: slot3.classId,
      classTitle: '코일링 핸드빌딩 머그컵',
      startAt: nowMs() - 86400000 * 3,
      endAt: nowMs() - 86400000 * 3 + 7200000,
      people: 2,
      unitPrice: 48000,
      total: 96000,
      pricingType: 'PER_PERSON',
      status: 'ATTENDED',
      paymentStatus: 'PAID',
      paymentMethod: 'BANK_TRANSFER',
      notificationChannel: 'IN_APP',
      expiresAt: nowMs() - 86400000 * 3,
      holdReleased: false,
      extensionUsed: false,
      policyVersion: '2026-11-v1',
      policySnapshot: policies[0],
      source: 'CUSTOMER',
      createdAt: nowMs() - 86400000 * 6,
      updatedAt: nowMs() - 86400000 * 3,
      version: 3
    });
    bookingPrivate[b3Id] = {
      bookingId: b3Id,
      studioId,
      name: '최민지',
      phone: '01077889900',
      phoneHash: hashSync('01077889900'),
      note: '유약은 아이보리 무광 희망',
      depositor: '최민지',
      consentAt: nowMs() - 86400000 * 6,
      privacyVersion: '2026-11-p1',
      fallbackConsent: false
    };
    bookingTokens[b3Id] = {
      bookingId: b3Id,
      tokenHash: hashSync(rawTok3),
      expiresAt: nowMs() + 86400000 * 60,
      revokedAt: null
    };
    payments.push({
      id: 'pay-demo-3',
      studioId,
      bookingId: b3Id,
      method: 'BANK_TRANSFER',
      amount: 96000,
      currency: 'KRW',
      status: 'PAID',
      bankRef: 'KB-992817',
      verifiedAt: nowMs() - 86400000 * 5,
      createdAt: nowMs() - 86400000 * 6
    });
    works.push({
      id: 'work-demo-1',
      studioId,
      bookingId: b3Id,
      publicNumber: 'OG-261128-089',
      customerName: '최민지',
      classTitle: '코일링 핸드빌딩 머그컵',
      stage: 'IN_PROGRESS',
      expectedAt: addDaysStr(todayStr, 18),
      completedAt: null,
      collectedAt: null,
      version: 1
    });
    workEvents.push({
      id: 'we-demo-1',
      workId: 'work-demo-1',
      stage: 'IN_PROGRESS',
      at: nowMs() - 86400000 * 3,
      actorId: 'uid-owner-01'
    });
  }

  auditLogs.push({
    id: 'audit-init',
    studioId,
    actorId: 'system',
    action: 'SEED_INITIALIZED',
    targetId: studioId,
    timestamp: nowMs(),
    summary: { note: '초기 데모 데이터 생성' }
  });

  return {
    studioId,
    studios,
    admins,
    policies,
    classes,
    scheduleTemplates,
    closures: [],
    slots,
    bookings,
    bookingPrivate,
    bookingTokens,
    payments,
    refunds,
    notifications,
    works,
    workEvents,
    reconciliation,
    bookingChanges,
    uniqueKeys,
    holdLocks,
    recoveryChallenges: {},
    idempotency: {},
    auditLogs
  };
}

class PotteryStore {
  constructor() {
    this.db = this._load();
    this.sweepExpiredHolds();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    const seed = buildSeedData();
    this._saveRaw(seed);
    return seed;
  }

  _saveRaw(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  _commit() {
    this._saveRaw(this.db);
  }

  resetDemoData() {
    this.db = buildSeedData();
    this._commit();
    return { ok: true };
  }

  getStudio() {
    return this.db.studios[this.db.studioId];
  }

  getCurrentPolicy() {
    return this.db.policies[this.db.policies.length - 1];
  }

  // PRD §12, T04: Expired holds return seats once (holdReleased flag)
  sweepExpiredHolds() {
    const now = nowMs();
    let changed = false;
    for (const b of this.db.bookings) {
      if (b.status === 'HELD' && !b.holdReleased && b.expiresAt <= now) {
        const slot = this.db.slots.find((s) => s.id === b.slotId);
        if (slot && slot.heldCount >= b.people) {
          slot.heldCount -= b.people;
          slot.version += 1;
        }
        b.status = 'EXPIRED';
        b.holdReleased = true;
        b.updatedAt = now;
        b.version += 1;
        const priv = this.db.bookingPrivate[b.id];
        if (priv) {
          const lockKey = `${b.studioId}:${priv.phoneHash}`;
          if (this.db.holdLocks[lockKey]?.bookingId === b.id) {
            delete this.db.holdLocks[lockKey];
          }
        }
        changed = true;
      }
    }
    if (changed) this._commit();
  }

  _isSlotClosedByClosure(slot) {
    return this.db.closures.some(
      (c) => c.studioId === slot.studioId && slot.startAt < c.endAt && slot.endAt > c.startAt
    );
  }

  getRemainingSeats(slot) {
    if (!slot || slot.status !== 'OPEN' || this._isSlotClosedByClosure(slot)) return 0;
    if (slot.bookingType === 'PRIVATE') {
      return slot.heldCount + slot.confirmedCount === 0 ? slot.capacity : 0;
    }
    return Math.max(0, slot.capacity - (slot.heldCount + slot.confirmedCount));
  }

  // Public API: GET /classes
  getPublicClasses() {
    return this.db.classes.filter((c) => c.studioId === this.db.studioId && c.active);
  }

  // Public API: GET /slots
  getPublicSlots(classId, dateStr, people = 1) {
    this.sweepExpiredHolds();
    const now = nowMs();
    return this.db.slots
      .filter((s) => {
        if (s.studioId !== this.db.studioId || s.classId !== classId) return false;
        if (toSeoulDateStr(s.startAt) !== dateStr) return false;
        return true;
      })
      .sort((a, b) => a.startAt - b.startAt)
      .map((s) => {
        const remain = this.getRemainingSeats(s);
        const closed = s.status !== 'OPEN' || this._isSlotClosedByClosure(s);
        const pastCutoff = now >= s.cutoffAt;
        const canBook = !closed && !pastCutoff && (s.bookingType === 'PRIVATE' ? s.heldCount + s.confirmedCount === 0 && people <= s.capacity : remain >= people);
        return {
          id: s.id,
          classId: s.classId,
          startAt: s.startAt,
          endAt: s.endAt,
          cutoffAt: s.cutoffAt,
          capacity: s.capacity,
          remaining: remain,
          status: s.status,
          closed,
          pastCutoff,
          canBook,
          bookingType: s.bookingType,
          pricingType: s.pricingType,
          price: s.price
        };
      });
  }

  // Public API: GET /slots/next (F39, T54)
  getNextAvailableSlot(classId, people = 1) {
    this.sweepExpiredHolds();
    const now = nowMs();
    const candidates = this.db.slots
      .filter((s) => {
        if (s.studioId !== this.db.studioId || s.classId !== classId) return false;
        if (s.status !== 'OPEN' || this._isSlotClosedByClosure(s)) return false;
        if (now >= s.cutoffAt) return false;
        if (s.bookingType === 'PRIVATE') {
          return s.heldCount + s.confirmedCount === 0 && people <= s.capacity;
        }
        return this.getRemainingSeats(s) >= people;
      })
      .sort((a, b) => a.startAt - b.startAt);
    return candidates[0] || null;
  }

  getAvailableDatesForMonth(classId, year, month, people = 1) {
    this.sweepExpiredHolds();
    const now = nowMs();
    const map = {};
    for (const s of this.db.slots) {
      if (s.studioId !== this.db.studioId || s.classId !== classId) continue;
      const dStr = toSeoulDateStr(s.startAt);
      const [sy, sm] = dStr.split('-').map(Number);
      if (sy !== year || sm !== month) continue;
      const closed = s.status !== 'OPEN' || this._isSlotClosedByClosure(s);
      const pastCutoff = now >= s.cutoffAt;
      const ok = !closed && !pastCutoff && (s.bookingType === 'PRIVATE' ? s.heldCount + s.confirmedCount === 0 && people <= s.capacity : this.getRemainingSeats(s) >= people);
      if (!map[dStr]) map[dStr] = { available: false, count: 0 };
      if (ok) {
        map[dStr].available = true;
        map[dStr].count += 1;
      }
    }
    return map;
  }

  calculateTotal(cls, people) {
    if (!cls) return 0;
    return cls.pricingType === 'PER_GROUP' ? cls.price : cls.price * people;
  }

  _enqueueNotification(bookingId, eventType, channel, studioId) {
    const eventId = `${eventType}:${bookingId}`;
    const exists = this.db.notifications.find((n) => n.eventId === eventId && n.channel === channel);
    if (exists) return exists;
    const item = {
      id: `noti-${generateTokenHex(6)}`,
      studioId,
      bookingId,
      eventId,
      eventType,
      channel,
      status: channel === 'IN_APP' ? 'SENT' : 'SENT', // simulated immediate send
      attempts: 1,
      providerId: channel === 'IN_APP' ? null : `sim-${generateTokenHex(4)}`,
      createdAt: nowMs()
    };
    this.db.notifications.push(item);
    return item;
  }

  _addAudit(actorId, action, targetId, summary = {}) {
    this.db.auditLogs.unshift({
      id: `aud-${generateTokenHex(6)}`,
      studioId: this.db.studioId,
      actorId,
      action,
      targetId,
      timestamp: nowMs(),
      summary
    });
  }

  // Public API: POST /bookings (F05, F40, F43, T01~T03, T35, T47, T48)
  createBooking(payload, idempotencyKey) {
    if (!navigator.onLine) {
      return { ok: false, error: { code: 'OFFLINE', message: '인터넷 연결을 확인해 주세요. 아직 예약되지 않았습니다.' } };
    }
    this.sweepExpiredHolds();

    if (idempotencyKey && this.db.idempotency[idempotencyKey]) {
      return { ok: true, data: this.db.idempotency[idempotencyKey] };
    }

    const {
      slotId,
      people,
      name,
      phone,
      note = '',
      paymentMethod,
      notificationChannel,
      policyVersion,
      privacyVersion,
      fallbackConsent = false
    } = payload;

    const cleanName = String(name || '').trim();
    const cleanPhone = normalizePhone(phone);
    if (!cleanName || cleanName.length > 50) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '이름을 정확히 입력해 주세요 (1~50자).' } };
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 11) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '연락처 형식을 확인해 주세요.' } };
    }

    const currentPolicy = this.getCurrentPolicy();
    if (policyVersion !== currentPolicy.version || privacyVersion !== currentPolicy.privacyVersion) {
      return { ok: false, error: { code: 'POLICY_CHANGED', message: '예약 정책이 업데이트되었습니다. 내용을 다시 확인해 주세요.' } };
    }

    const slot = this.db.slots.find((s) => s.id === slotId);
    const cls = slot ? this.db.classes.find((c) => c.id === slot.classId) : null;
    if (!slot || !cls || !cls.active) {
      return { ok: false, error: { code: 'NOT_FOUND', message: '선택한 수업을 찾을 수 없습니다.' } };
    }

    const now = nowMs();
    if (slot.status !== 'OPEN' || this._isSlotClosedByClosure(slot) || now >= slot.cutoffAt) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '선택한 시간은 마감되었거나 예약할 수 없습니다.' } };
    }

    const ppl = Number(people);
    if (!Number.isInteger(ppl) || ppl < cls.minPeople || ppl > cls.maxPeople) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: `인원은 ${cls.minPeople}~${cls.maxPeople}명 사이여야 합니다.` } };
    }

    // Hold lock check: max 1 active unpaid hold per phone (F43, T35)
    const phoneHash = hashSync(cleanPhone);
    const lockKey = `${this.db.studioId}:${phoneHash}`;
    const existingLock = this.db.holdLocks[lockKey];
    if (existingLock && existingLock.expiresAt > now) {
      return { ok: false, error: { code: 'HOLD_LIMIT', message: '동일 연락처로 진행 중인 미결제 예약이 있습니다. 기존 예약을 먼저 완료하거나 취소해 주세요.' } };
    }

    // Capacity invariant check (PRD §12)
    if (slot.bookingType === 'PRIVATE') {
      if (slot.heldCount + slot.confirmedCount > 0 || ppl > slot.capacity) {
        return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '선택한 시간의 남은 자리가 부족합니다. 다른 시간을 선택해 주세요.' } };
      }
    } else {
      if (slot.heldCount + slot.confirmedCount + ppl > slot.capacity) {
        return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '선택한 시간의 남은 자리가 부족합니다. 다른 시간을 선택해 주세요.' } };
      }
    }

    // Server-side price calculation (never trust client total)
    const unitPrice = cls.price;
    const total = this.calculateTotal(cls, ppl);
    const studio = this.getStudio();
    const holdMinutes = paymentMethod === 'PG' ? studio.settings.pgHoldMinutes : studio.settings.bankHoldMinutes;
    const expiresAt = Math.min(now + holdMinutes * 60000, slot.cutoffAt);

    const bookingId = `bk-${generateTokenHex(6)}`;
    const publicNumber = `OG-${toSeoulDateStr(now).replace(/-/g, '').slice(2)}-${String(Math.floor(100 + Math.random() * 900))}`;
    const rawToken = generateTokenHex(16);

    slot.heldCount += ppl;
    slot.version += 1;

    const booking = {
      id: bookingId,
      studioId: this.db.studioId,
      publicNumber,
      slotId: slot.id,
      classId: cls.id,
      classTitle: cls.title,
      startAt: slot.startAt,
      endAt: slot.endAt,
      people: ppl,
      unitPrice,
      total,
      pricingType: cls.pricingType,
      status: 'HELD',
      paymentStatus: 'UNPAID',
      paymentMethod,
      notificationChannel,
      expiresAt,
      holdReleased: false,
      extensionUsed: false,
      policyVersion: currentPolicy.version,
      policySnapshot: currentPolicy,
      source: 'CUSTOMER',
      createdAt: now,
      updatedAt: now,
      version: 1
    };

    this.db.bookings.unshift(booking);
    this.db.bookingPrivate[bookingId] = {
      bookingId,
      studioId: this.db.studioId,
      name: cleanName,
      phone: cleanPhone,
      phoneHash,
      note: String(note || '').slice(0, 500),
      depositor: '',
      consentAt: now,
      privacyVersion: currentPolicy.privacyVersion,
      fallbackConsent: Boolean(fallbackConsent)
    };
    this.db.bookingTokens[bookingId] = {
      bookingId,
      tokenHash: hashSync(rawToken),
      expiresAt: slot.endAt + 86400000 * 60,
      revokedAt: null
    };
    this.db.holdLocks[lockKey] = { bookingId, expiresAt };

    const payment = {
      id: `pay-${generateTokenHex(6)}`,
      studioId: this.db.studioId,
      bookingId,
      method: paymentMethod,
      amount: total,
      currency: 'KRW',
      status: 'UNPAID',
      createdAt: now
    };
    this.db.payments.unshift(payment);

    this._enqueueNotification(bookingId, paymentMethod === 'BANK_TRANSFER' ? 'DEPOSIT_GUIDE' : 'BOOKING_HELD', notificationChannel, this.db.studioId);
    this._addAudit('customer', 'BOOKING_CREATED', bookingId, { publicNumber, people: ppl, total, paymentMethod });

    const result = {
      bookingId,
      publicNumber,
      token: rawToken,
      amount: total,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      expiresAt
    };
    if (idempotencyKey) {
      this.db.idempotency[idempotencyKey] = result;
    }
    this._commit();
    return { ok: true, data: result };
  }

  _verifyToken(bookingId, rawToken) {
    const rec = this.db.bookingTokens[bookingId];
    if (!rec || rec.revokedAt || rec.expiresAt <= nowMs()) return false;
    return rec.tokenHash === hashSync(rawToken);
  }

  getBookingByToken(bookingId, rawToken) {
    this.sweepExpiredHolds();
    if (!this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '유효하지 않거나 만료된 예약 링크입니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    if (!booking) return { ok: false, error: { code: 'NOT_FOUND', message: '예약을 찾을 수 없습니다.' } };
    const priv = this.db.bookingPrivate[bookingId];
    const payment = this.db.payments.find((p) => p.bookingId === bookingId);
    const work = this.db.works.find((w) => w.bookingId === bookingId) || null;
    const notifications = this.db.notifications.filter((n) => n.bookingId === bookingId);
    const refunds = this.db.refunds.filter((r) => r.bookingId === bookingId);
    return {
      ok: true,
      data: { booking, priv, payment, work, notifications, refunds }
    };
  }

  // F07, F43, T05, T06, T34: Report bank transfer
  reportTransfer(bookingId, rawToken, depositor) {
    this.sweepExpiredHolds();
    if (!this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    const priv = this.db.bookingPrivate[bookingId];
    const payment = this.db.payments.find((p) => p.bookingId === bookingId);
    if (!booking || !priv || !payment) {
      return { ok: false, error: { code: 'NOT_FOUND', message: '예약을 찾을 수 없습니다.' } };
    }

    if (booking.status === 'CONFIRMED') {
      return { ok: true, data: { booking, message: '이미 확정된 예약입니다.' } };
    }

    priv.depositor = String(depositor || priv.name).trim().slice(0, 50);

    // T06: Late transfer report after expiry -> Reconciliation queue
    if (booking.status === 'EXPIRED') {
      booking.paymentStatus = 'RECONCILE';
      payment.status = 'RECONCILE';
      this.db.reconciliation.unshift({
        id: `rec-${generateTokenHex(6)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        paymentId: payment.id,
        reason: 'EXPIRED_TRANSFER_REPORT',
        status: 'OPEN',
        createdAt: nowMs()
      });
      this._addAudit('customer', 'LATE_TRANSFER_REPORTED', booking.id, { depositor: priv.depositor });
      this._commit();
      return { ok: true, data: { booking, late: true, message: '입금 기한이 만료된 후 신고되어 공방 확인(대사) 대기열로 접수되었습니다.' } };
    }

    if (booking.status !== 'HELD') {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '현재 상태에서는 입금 신고를 할 수 없습니다.' } };
    }

    // T34: Max 1 extension up to 30m (capped at slot cutoff)
    if (!booking.extensionUsed) {
      const slot = this.db.slots.find((s) => s.id === booking.slotId);
      const studio = this.getStudio();
      const extMs = studio.settings.extensionMinutes * 60000;
      const newExp = Math.min(nowMs() + extMs, slot ? slot.cutoffAt : nowMs() + extMs);
      if (newExp > booking.expiresAt) {
        booking.expiresAt = newExp;
      }
      booking.extensionUsed = true;
    }

    booking.paymentStatus = 'REPORTED';
    booking.updatedAt = nowMs();
    payment.status = 'REPORTED';
    this._addAudit('customer', 'TRANSFER_REPORTED', booking.id, { depositor: priv.depositor });
    this._commit();
    return { ok: true, data: { booking, message: '입금 확인 후 예약이 확정됩니다.' } };
  }

  // F08, F09, T07~T10: Simulated PG confirm
  confirmPgPayment(bookingId, rawToken, simulatedOutcome = 'SUCCESS') {
    this.sweepExpiredHolds();
    if (!this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    const payment = this.db.payments.find((p) => p.bookingId === bookingId);
    const slot = this.db.slots.find((s) => s.id === booking?.slotId);
    if (!booking || !payment || !slot) {
      return { ok: false, error: { code: 'NOT_FOUND', message: '예약을 찾을 수 없습니다.' } };
    }

    if (booking.status === 'CONFIRMED' && payment.status === 'PAID') {
      return { ok: true, data: { booking, payment } };
    }

    const now = nowMs();
    if (simulatedOutcome === 'FAIL') {
      booking.paymentStatus = 'FAILED';
      payment.status = 'FAILED';
      this._commit();
      return { ok: false, error: { code: 'PAYMENT_FAILED', message: 'PG 결제가 승인되지 않았습니다. 다시 시도해 주세요.' } };
    }

    if (simulatedOutcome === 'AMOUNT_MISMATCH') {
      booking.paymentStatus = 'RECONCILE';
      payment.status = 'RECONCILE';
      this.db.reconciliation.unshift({
        id: `rec-${generateTokenHex(6)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        paymentId: payment.id,
        reason: 'AMOUNT_MISMATCH',
        status: 'OPEN',
        createdAt: now
      });
      this._commit();
      return { ok: false, error: { code: 'PAYMENT_MISMATCH', message: '결제 금액 불일치가 감지되어 운영자 확인 대기 중입니다.' } };
    }

    // T06/T10: Expired race -> Reconciliation, never auto-confirm
    if (booking.status === 'EXPIRED' || simulatedOutcome === 'EXPIRED_RACE') {
      booking.paymentStatus = 'RECONCILE';
      payment.status = 'RECONCILE';
      this.db.reconciliation.unshift({
        id: `rec-${generateTokenHex(6)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        paymentId: payment.id,
        reason: 'PAID_AFTER_EXPIRY',
        status: 'OPEN',
        createdAt: now
      });
      this._addAudit('system', 'PG_EXPIRED_RACE', booking.id);
      this._commit();
      return { ok: false, error: { code: 'EXPIRED', message: '결제 중 예약 기한이 만료되었습니다. 운영자 대사 후 좌석 재확보 또는 환불 처리됩니다.' } };
    }

    // Atomic HELD -> CONFIRMED
    if (slot.heldCount >= booking.people) {
      slot.heldCount -= booking.people;
    }
    slot.confirmedCount += booking.people;
    slot.version += 1;

    booking.status = 'CONFIRMED';
    booking.paymentStatus = 'PAID';
    booking.updatedAt = now;
    booking.version += 1;

    payment.status = 'PAID';
    payment.providerOrderId = `ORD-${booking.publicNumber}`;
    payment.providerPaymentId = `PG-${generateTokenHex(6)}`;
    payment.verifiedAt = now;

    const priv = this.db.bookingPrivate[booking.id];
    if (priv) {
      delete this.db.holdLocks[`${booking.studioId}:${priv.phoneHash}`];
    }

    this._enqueueNotification(booking.id, 'CONFIRMED', booking.notificationChannel, booking.studioId);
    this._addAudit('system', 'PG_CONFIRMED', booking.id, { amount: payment.amount });
    this._commit();
    return { ok: true, data: { booking, payment } };
  }

  updateNotificationChannel(bookingId, rawToken, channel) {
    if (!this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    if (!booking) return { ok: false, error: { code: 'NOT_FOUND', message: '예약을 찾을 수 없습니다.' } };
    booking.notificationChannel = channel;
    booking.updatedAt = nowMs();
    this._addAudit('customer', 'CHANNEL_UPDATED', bookingId, { channel });
    this._commit();
    return { ok: true, data: { channel } };
  }

  // F16, T11, T36: Atomic booking change
  changeBooking(bookingId, rawToken, newSlotId, newPeople) {
    this.sweepExpiredHolds();
    if (!this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    if (!booking || !['HELD', 'CONFIRMED'].includes(booking.status)) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '변경할 수 없는 예약 상태입니다.' } };
    }
    const oldSlot = this.db.slots.find((s) => s.id === booking.slotId);
    const newSlot = this.db.slots.find((s) => s.id === newSlotId);
    const cls = this.db.classes.find((c) => c.id === booking.classId);
    if (!oldSlot || !newSlot || !cls) {
      return { ok: false, error: { code: 'NOT_FOUND', message: '일정을 찾을 수 없습니다.' } };
    }
    if (newSlot.status !== 'OPEN' || this._isSlotClosedByClosure(newSlot) || nowMs() >= newSlot.cutoffAt) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '새 일정이 마감되었거나 닫혀 있습니다.' } };
    }
    const ppl = Number(newPeople);
    if (ppl < cls.minPeople || ppl > cls.maxPeople) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '인원 범위를 확인해 주세요.' } };
    }

    // Check capacity on new slot (accounting for same slot)
    const sameSlot = oldSlot.id === newSlot.id;
    const avail = this.getRemainingSeats(newSlot) + (sameSlot ? booking.people : 0);
    if (newSlot.bookingType === 'PRIVATE' && !sameSlot && newSlot.heldCount + newSlot.confirmedCount > 0) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '선택한 시간은 이미 다른 팀이 예약했습니다.' } };
    }
    if (ppl > avail) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '선택한 시간의 남은 자리가 부족합니다. 기존 예약은 그대로 유지됩니다.' } };
    }

    const newTotal = this.calculateTotal(cls, ppl);
    const delta = newTotal - booking.total;

    if (delta !== 0 && booking.status === 'CONFIRMED') {
      // PRD §14: 차액 발생 변경은 변경 요청 생성 후 운영자 처리
      this.db.bookingChanges.unshift({
        id: `chg-${generateTokenHex(5)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        oldSlotId: oldSlot.id,
        newSlotId: newSlot.id,
        people: ppl,
        delta,
        status: 'REQUESTED',
        createdAt: nowMs()
      });
      this._addAudit('customer', 'CHANGE_REQUESTED', booking.id, { newSlotId, ppl, delta });
      this._commit();
      return { ok: true, data: { requested: true, delta, message: '금액 변동이 있어 공방 확인 후 변경이 완료됩니다. 기존 예약은 유지됩니다.' } };
    }

    // Same-price atomic slot move
    if (booking.status === 'HELD') {
      oldSlot.heldCount = Math.max(0, oldSlot.heldCount - booking.people);
      newSlot.heldCount += ppl;
    } else {
      oldSlot.confirmedCount = Math.max(0, oldSlot.confirmedCount - booking.people);
      newSlot.confirmedCount += ppl;
    }
    oldSlot.version += 1;
    newSlot.version += 1;

    booking.slotId = newSlot.id;
    booking.startAt = newSlot.startAt;
    booking.endAt = newSlot.endAt;
    booking.people = ppl;
    booking.total = newTotal;
    booking.updatedAt = nowMs();
    booking.version += 1;

    this._enqueueNotification(booking.id, 'CHANGED', booking.notificationChannel, booking.studioId);
    this._addAudit('customer', 'BOOKING_CHANGED', booking.id, { newSlotId, ppl });
    this._commit();
    return { ok: true, data: { booking, message: '예약 일정이 변경되었습니다.' } };
  }

  // F17, T25: Cancel with policy snapshot
  calculateRefundPreview(booking, isStudioFault = false) {
    if (booking.paymentStatus !== 'PAID') return { rate: 0, amount: 0, label: '미결제 예약 취소' };
    if (isStudioFault) return { rate: 1.0, amount: booking.total, label: '공방 사정 100% 환불' };
    const hoursBefore = (booking.startAt - nowMs()) / 3600000;
    const rules = booking.policySnapshot?.refundRules || this.getCurrentPolicy().refundRules;
    const matched = rules.find((r) => hoursBefore >= r.minHoursBefore) || rules[rules.length - 1];
    return {
      rate: matched.rate,
      amount: Math.floor(booking.total * matched.rate),
      label: matched.label
    };
  }

  cancelBooking(bookingId, rawToken, reason = '고객 요청 취소', isAdmin = false, isStudioFault = false) {
    this.sweepExpiredHolds();
    if (!isAdmin && !this._verifyToken(bookingId, rawToken)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '접근 권한이 없습니다.' } };
    }
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    if (!booking || !['HELD', 'CONFIRMED'].includes(booking.status)) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '취소할 수 없는 예약 상태입니다.' } };
    }
    const slot = this.db.slots.find((s) => s.id === booking.slotId);
    if (slot) {
      if (booking.status === 'HELD') slot.heldCount = Math.max(0, slot.heldCount - booking.people);
      if (booking.status === 'CONFIRMED') slot.confirmedCount = Math.max(0, slot.confirmedCount - booking.people);
      slot.version += 1;
    }

    const prevStatus = booking.status;
    booking.status = 'CANCELLED';
    booking.holdReleased = true;
    booking.updatedAt = nowMs();
    booking.version += 1;

    const priv = this.db.bookingPrivate[booking.id];
    if (priv) {
      delete this.db.holdLocks[`${booking.studioId}:${priv.phoneHash}`];
    }

    let refund = null;
    if (prevStatus === 'CONFIRMED' && booking.paymentStatus === 'PAID') {
      const preview = this.calculateRefundPreview(booking, isStudioFault);
      const payment = this.db.payments.find((p) => p.bookingId === booking.id);
      if (preview.amount > 0 && payment) {
        refund = {
          id: `ref-${generateTokenHex(5)}`,
          studioId: booking.studioId,
          paymentId: payment.id,
          bookingId: booking.id,
          amount: preview.amount,
          status: 'REQUESTED',
          reason,
          createdAt: nowMs(),
          completedAt: null
        };
        this.db.refunds.unshift(refund);
        booking.paymentStatus = 'REFUND_PENDING';
      }
    }

    this._enqueueNotification(booking.id, 'CANCELLED', booking.notificationChannel, booking.studioId);
    this._addAudit(isAdmin ? 'admin' : 'customer', 'BOOKING_CANCELLED', booking.id, { reason, refundAmount: refund?.amount || 0 });
    this._commit();
    return { ok: true, data: { booking, refund } };
  }

  // C05, F15, T27: Recovery Challenge & Token Re-issue
  requestRecovery(publicNumber, phone) {
    const cleanPhone = normalizePhone(phone);
    const phoneHash = hashSync(cleanPhone);
    const booking = this.db.bookings.find((b) => b.publicNumber === String(publicNumber || '').trim());
    const priv = booking ? this.db.bookingPrivate[booking.id] : null;
    const challengeId = `chg-${generateTokenHex(6)}`;
    if (booking && priv && priv.phoneHash === phoneHash) {
      this.db.recoveryChallenges[challengeId] = {
        bookingId: booking.id,
        proofHash: hashSync('123456'),
        expiresAt: nowMs() + 300000,
        attempts: 0,
        used: false
      };
      this._commit();
    }
    // Generic response (no enumeration)
    return {
      ok: true,
      data: {
        challengeId,
        message: '입력하신 정보가 일치하면 인증번호가 발송됩니다. (테스트 모드 인증번호: 123456)'
      }
    };
  }

  verifyRecovery(challengeId, otpCode) {
    const ch = this.db.recoveryChallenges[challengeId];
    if (!ch || ch.used || ch.expiresAt <= nowMs() || ch.attempts >= 5) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '인증이 만료되었거나 정보가 일치하지 않습니다.' } };
    }
    ch.attempts += 1;
    if (hashSync(String(otpCode || '').trim()) !== ch.proofHash) {
      this._commit();
      return { ok: false, error: { code: 'FORBIDDEN', message: '인증번호가 올바르지 않습니다.' } };
    }
    ch.used = true;
    const oldTok = this.db.bookingTokens[ch.bookingId];
    if (oldTok) oldTok.revokedAt = nowMs();

    const newRaw = generateTokenHex(16);
    this.db.bookingTokens[ch.bookingId] = {
      bookingId: ch.bookingId,
      tokenHash: hashSync(newRaw),
      expiresAt: nowMs() + 86400000 * 60,
      revokedAt: null
    };
    this._addAudit('customer', 'TOKEN_REISSUED', ch.bookingId);
    this._commit();
    return { ok: true, data: { bookingId: ch.bookingId, token: newRaw } };
  }

  // ================= ADMIN APIs (A01~A07) =================
  getAdminSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed.isRealGoogle) return parsed;
      const admin = this.db.admins[parsed.uid];
      if (!admin || !admin.active) return null;
      return admin;
    } catch {
      return null;
    }
  }

  adminLoginWithGoogleUser(googleUser) {
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ ...googleUser, loginAt: nowMs() }));
    this._addAudit(googleUser.uid, 'ADMIN_GOOGLE_LOGIN', this.db.studioId, { email: googleUser.email });
    this._commit();
    return { ok: true, data: googleUser };
  }

  adminLogin(uid) {
    const admin = this.db.admins[uid];
    if (!admin || !admin.active) {
      return { ok: false, error: { code: 'FORBIDDEN', message: '승인되지 않은 Google 계정입니다. 접근이 차단되었습니다.' } };
    }
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ uid: admin.uid, loginAt: nowMs() }));
    this._addAudit(admin.uid, 'ADMIN_LOGIN', admin.studioId);
    this._commit();
    return { ok: true, data: admin };
  }

  adminLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }

  getTaskCenterSummary() {
    this.sweepExpiredHolds();
    const reconcileOpen = this.db.reconciliation.filter((r) => r.status === 'OPEN').length;
    const depositPending = this.db.bookings.filter((b) => b.status === 'HELD' && b.paymentMethod === 'BANK_TRANSFER' && ['UNPAID', 'REPORTED'].includes(b.paymentStatus)).length;
    const refundPending = this.db.refunds.filter((r) => ['REQUESTED', 'FAILED'].includes(r.status)).length;
    const changeRequested = this.db.bookingChanges.filter((c) => c.status === 'REQUESTED').length;
    const notiFailed = this.db.notifications.filter((n) => n.status === 'FAILED').length;
    return { reconcileOpen, depositPending, refundPending, changeRequested, notiFailed };
  }

  // F25, T31~T33: Verify bank transfer
  verifyBankTransfer(bookingId, bankRef, receivedAmount) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const ref = String(bankRef || '').trim();
    if (!ref) return { ok: false, error: { code: 'INVALID_INPUT', message: '은행 거래 참조번호를 입력해 주세요.' } };

    const uniqueKey = `bank:${ref}`;
    if (this.db.uniqueKeys[uniqueKey]) {
      return { ok: false, error: { code: 'DUPLICATE_TRANSFER', message: '이미 다른 예약에 연결된 입금 거래번호입니다.' } };
    }

    const booking = this.db.bookings.find((b) => b.id === bookingId);
    const payment = this.db.payments.find((p) => p.bookingId === bookingId);
    const slot = this.db.slots.find((s) => s.id === booking?.slotId);
    if (!booking || !payment || !slot) return { ok: false, error: { code: 'NOT_FOUND', message: '예약을 찾을 수 없습니다.' } };

    const amt = Number(receivedAmount);
    if (amt !== booking.total) {
      booking.paymentStatus = 'RECONCILE';
      payment.status = 'RECONCILE';
      this.db.reconciliation.unshift({
        id: `rec-${generateTokenHex(6)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        paymentId: payment.id,
        reason: amt < booking.total ? 'UNDERPAYMENT' : 'OVERPAYMENT',
        detail: `청구 ${booking.total}원 / 입금 ${amt}원`,
        status: 'OPEN',
        createdAt: nowMs()
      });
      this._addAudit(admin.uid, 'DEPOSIT_MISMATCH', booking.id, { expected: booking.total, received: amt });
      this._commit();
      return { ok: false, error: { code: 'PAYMENT_MISMATCH', message: `입금액 불일치(${amt.toLocaleString()}원). 확정이 보류되고 대사 큐로 이동했습니다.` } };
    }

    if (booking.status === 'HELD') {
      slot.heldCount = Math.max(0, slot.heldCount - booking.people);
      slot.confirmedCount += booking.people;
      slot.version += 1;
    } else if (booking.status === 'EXPIRED') {
      if (this.getRemainingSeats(slot) < booking.people) {
        return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '만료 후 잔여석이 부족하여 대사 처리가 필요합니다.' } };
      }
      slot.confirmedCount += booking.people;
      slot.version += 1;
    }

    this.db.uniqueKeys[uniqueKey] = { targetId: booking.id, createdAt: nowMs() };
    booking.status = 'CONFIRMED';
    booking.paymentStatus = 'PAID';
    booking.updatedAt = nowMs();
    booking.version += 1;

    payment.status = 'PAID';
    payment.bankRef = ref;
    payment.verifiedAt = nowMs();

    const priv = this.db.bookingPrivate[booking.id];
    if (priv) delete this.db.holdLocks[`${booking.studioId}:${priv.phoneHash}`];

    this._enqueueNotification(booking.id, 'CONFIRMED', booking.notificationChannel, booking.studioId);
    this._addAudit(admin.uid, 'DEPOSIT_VERIFIED', booking.id, { bankRef: ref, amount: amt });
    this._commit();
    return { ok: true, data: booking };
  }

  // F26, T12, T13, T49: Refund processing
  processRefund(refundId, simulateFail = false) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const refund = this.db.refunds.find((r) => r.id === refundId);
    if (!refund) return { ok: false, error: { code: 'NOT_FOUND', message: '환불 건을 찾을 수 없습니다.' } };
    if (refund.status === 'COMPLETED') {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '이미 완료된 환불입니다 (중복 환불 차단).' } };
    }
    const payment = this.db.payments.find((p) => p.id === refund.paymentId);
    const totalRefundedOrPending = this.db.refunds
      .filter((r) => r.paymentId === refund.paymentId && r.id !== refund.id && r.status === 'COMPLETED')
      .reduce((acc, r) => acc + r.amount, 0);
    if (payment && totalRefundedOrPending + refund.amount > payment.amount) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '환불 누계가 결제액을 초과할 수 없습니다.' } };
    }

    if (simulateFail) {
      refund.status = 'FAILED';
      this._addAudit(admin.uid, 'REFUND_FAILED', refund.id);
      this._commit();
      return { ok: false, error: { code: 'PROVIDER_UNAVAILABLE', message: '환불 API 오류로 재처리 대기 상태가 되었습니다.' } };
    }

    refund.status = 'COMPLETED';
    refund.providerRefundId = `RF-${generateTokenHex(5)}`;
    refund.completedAt = nowMs();

    const booking = this.db.bookings.find((b) => b.id === refund.bookingId);
    if (booking) {
      booking.paymentStatus = refund.amount < booking.total ? 'PARTIAL_REFUNDED' : 'REFUNDED';
      booking.updatedAt = nowMs();
      this._enqueueNotification(booking.id, 'REFUNDED', booking.notificationChannel, booking.studioId);
    }
    this._addAudit(admin.uid, 'REFUND_COMPLETED', refund.id, { amount: refund.amount });
    this._commit();
    return { ok: true, data: refund };
  }

  resolveReconciliation(reconId, actionLabel = '확인 및 정리 완료') {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const rec = this.db.reconciliation.find((r) => r.id === reconId);
    if (!rec) return { ok: false, error: { code: 'NOT_FOUND', message: '대사 항목 없음' } };
    rec.status = 'RESOLVED';
    rec.resolution = actionLabel;
    rec.resolvedAt = nowMs();
    this._addAudit(admin.uid, 'RECON_RESOLVED', rec.id, { actionLabel });
    this._commit();
    return { ok: true };
  }

  // F24, T24: Admin manual booking
  createManualBooking({ slotId, people, name, phone, paymentStatus = 'PAID', note = '' }) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const slot = this.db.slots.find((s) => s.id === slotId);
    const cls = slot ? this.db.classes.find((c) => c.id === slot.classId) : null;
    if (!slot || !cls) return { ok: false, error: { code: 'NOT_FOUND', message: '슬롯을 찾을 수 없습니다.' } };

    const ppl = Number(people);
    if (slot.bookingType === 'PRIVATE' && slot.heldCount + slot.confirmedCount > 0) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '단독형 슬롯에 이미 예약이 있습니다.' } };
    }
    if (slot.heldCount + slot.confirmedCount + ppl > slot.capacity) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: '정원이 부족합니다.' } };
    }

    const now = nowMs();
    const isPaid = paymentStatus === 'PAID';
    if (isPaid) slot.confirmedCount += ppl;
    else slot.heldCount += ppl;
    slot.version += 1;

    const bookingId = `bk-${generateTokenHex(6)}`;
    const publicNumber = `OG-${toSeoulDateStr(now).replace(/-/g, '').slice(2)}-${String(Math.floor(100 + Math.random() * 900))}`;
    const rawToken = generateTokenHex(16);
    const total = this.calculateTotal(cls, ppl);

    const booking = {
      id: bookingId,
      studioId: this.db.studioId,
      publicNumber,
      slotId: slot.id,
      classId: cls.id,
      classTitle: cls.title,
      startAt: slot.startAt,
      endAt: slot.endAt,
      people: ppl,
      unitPrice: cls.price,
      total,
      pricingType: cls.pricingType,
      status: isPaid ? 'CONFIRMED' : 'HELD',
      paymentStatus: isPaid ? 'PAID' : 'UNPAID',
      paymentMethod: 'BANK_TRANSFER',
      notificationChannel: 'SMS',
      expiresAt: now + 3600000,
      holdReleased: false,
      extensionUsed: false,
      policyVersion: this.getCurrentPolicy().version,
      policySnapshot: this.getCurrentPolicy(),
      source: 'ADMIN_MANUAL',
      createdAt: now,
      updatedAt: now,
      version: 1
    };

    this.db.bookings.unshift(booking);
    this.db.bookingPrivate[bookingId] = {
      bookingId,
      studioId: this.db.studioId,
      name: String(name).trim(),
      phone: normalizePhone(phone),
      phoneHash: hashSync(normalizePhone(phone)),
      note: `[수동등록] ${note}`,
      depositor: name,
      consentAt: now,
      privacyVersion: this.getCurrentPolicy().privacyVersion,
      fallbackConsent: false
    };
    this.db.bookingTokens[bookingId] = {
      bookingId,
      tokenHash: hashSync(rawToken),
      expiresAt: slot.endAt + 86400000 * 60,
      revokedAt: null
    };
    this.db.payments.unshift({
      id: `pay-${generateTokenHex(6)}`,
      studioId: this.db.studioId,
      bookingId,
      method: 'BANK_TRANSFER',
      amount: total,
      currency: 'KRW',
      status: isPaid ? 'PAID' : 'UNPAID',
      verifiedAt: isPaid ? now : null,
      createdAt: now
    });
    this._addAudit(admin.uid, 'MANUAL_BOOKING_CREATED', bookingId, { publicNumber, people: ppl });
    this._commit();
    return { ok: true, data: { booking, token: rawToken } };
  }

  // F27, F35: Attendance & Work creation
  setAttendance(bookingId, status) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const booking = this.db.bookings.find((b) => b.id === bookingId);
    if (!booking || !['CONFIRMED', 'ATTENDED', 'NO_SHOW'].includes(booking.status)) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: '확정된 예약만 방문/노쇼 처리가 가능합니다.' } };
    }
    booking.status = status;
    booking.updatedAt = nowMs();

    if (status === 'ATTENDED' && !this.db.works.find((w) => w.bookingId === bookingId)) {
      const priv = this.db.bookingPrivate[bookingId];
      const work = {
        id: `work-${generateTokenHex(5)}`,
        studioId: booking.studioId,
        bookingId: booking.id,
        publicNumber: booking.publicNumber,
        customerName: priv?.name || '고객',
        classTitle: booking.classTitle,
        stage: 'IN_PROGRESS',
        expectedAt: addDaysStr(toSeoulDateStr(nowMs()), 21),
        completedAt: null,
        collectedAt: null,
        version: 1
      };
      this.db.works.unshift(work);
      this.db.workEvents.push({
        id: `we-${generateTokenHex(5)}`,
        workId: work.id,
        stage: 'IN_PROGRESS',
        at: nowMs(),
        actorId: admin.uid
      });
    }

    this._addAudit(admin.uid, `ATTENDANCE_${status}`, bookingId);
    this._commit();
    return { ok: true, data: booking };
  }

  // F35, F36, T52: Work stage update (single completion notification)
  updateWorkStage(workId, stage, expectedAt) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const work = this.db.works.find((w) => w.id === workId);
    if (!work) return { ok: false, error: { code: 'NOT_FOUND', message: '작품 기록 없음' } };

    const prevStage = work.stage;
    work.stage = stage;
    if (expectedAt) work.expectedAt = expectedAt;
    if (stage === 'READY' && !work.completedAt) {
      work.completedAt = nowMs();
      const booking = this.db.bookings.find((b) => b.id === work.bookingId);
      if (booking && prevStage !== 'READY') {
        this._enqueueNotification(booking.id, 'WORK_READY', booking.notificationChannel, booking.studioId);
      }
    }
    if (stage === 'COLLECTED' && !work.collectedAt) {
      work.collectedAt = nowMs();
    }
    work.version += 1;
    this.db.workEvents.push({
      id: `we-${generateTokenHex(5)}`,
      workId: work.id,
      stage,
      at: nowMs(),
      actorId: admin.uid
    });
    this._addAudit(admin.uid, 'WORK_STAGE_UPDATED', work.id, { stage });
    this._commit();
    return { ok: true, data: work };
  }

  // F20, F22, F23, T18, T55: Slot management
  toggleSlotStatus(slotId) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const slot = this.db.slots.find((s) => s.id === slotId);
    if (!slot) return { ok: false, error: { code: 'NOT_FOUND', message: '슬롯 없음' } };
    slot.status = slot.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    slot.version += 1;
    this._addAudit(admin.uid, `SLOT_${slot.status}`, slot.id);
    this._commit();
    return { ok: true, data: slot };
  }

  updateSlotCapacity(slotId, newCap) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const slot = this.db.slots.find((s) => s.id === slotId);
    if (!slot) return { ok: false, error: { code: 'NOT_FOUND', message: '슬롯 없음' } };
    const cap = Number(newCap);
    if (cap < slot.heldCount + slot.confirmedCount) {
      return { ok: false, error: { code: 'CAPACITY_EXCEEDED', message: `현재 확보/확정 인원(${slot.heldCount + slot.confirmedCount}명)보다 작게 줄일 수 없습니다.` } };
    }
    slot.capacity = cap;
    slot.version += 1;
    this._addAudit(admin.uid, 'SLOT_CAPACITY_UPDATED', slot.id, { capacity: cap });
    this._commit();
    return { ok: true, data: slot };
  }

  createSingleSlot({ classId, dateStr, timeStr, capacity }) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const cls = this.db.classes.find((c) => c.id === classId);
    if (!cls) return { ok: false, error: { code: 'NOT_FOUND', message: '클래스 없음' } };

    const startAt = makeSeoulTs(dateStr, timeStr);
    const endAt = startAt + cls.durationMin * 60000;
    const prepMs = this.getStudio().settings.prepMinutes * 60000;

    // T55: Resource conflict check including 30-min prep buffer
    const conflict = this.db.slots.find(
      (s) => s.studioId === this.db.studioId && s.resourceId === 'room-a' && startAt < s.endAt + prepMs && endAt + prepMs > s.startAt
    );
    if (conflict) {
      return { ok: false, error: { code: 'RESOURCE_CONFLICT', message: `동일 공간 기존 수업(${toSeoulTimeStr(conflict.startAt)})과 준비시간(30분)이 겹칩니다.` } };
    }

    const slot = {
      id: `slot-${dateStr}-${cls.id}-${timeStr.replace(':', '')}-${generateTokenHex(2)}`,
      studioId: this.db.studioId,
      classId: cls.id,
      startAt,
      endAt,
      cutoffAt: startAt - this.getStudio().settings.cutoffMinutes * 60000,
      capacity: Number(capacity || cls.maxPeople),
      heldCount: 0,
      confirmedCount: 0,
      status: 'OPEN',
      bookingType: cls.bookingType,
      pricingType: cls.pricingType,
      price: cls.price,
      resourceId: 'room-a',
      version: 1
    };
    this.db.slots.push(slot);
    this._addAudit(admin.uid, 'SLOT_CREATED', slot.id, { dateStr, timeStr });
    this._commit();
    return { ok: true, data: slot };
  }

  // F41, T37: Bulk schedule dry-run preview & apply
  previewBulkSchedule(startDateStr, daysCount) {
    const willCreate = [];
    const skippedConflict = [];
    const prepMs = this.getStudio().settings.prepMinutes * 60000;

    for (let i = 0; i < daysCount; i++) {
      const dStr = addDaysStr(startDateStr, i);
      const wd = new Date(`${dStr}T12:00:00+09:00`).getUTCDay();
      for (const tpl of this.db.scheduleTemplates.filter((t) => t.active)) {
        if (!tpl.weekdays.includes(wd)) continue;
        const startAt = makeSeoulTs(dStr, tpl.localTime);
        const endAt = startAt + tpl.durationMin * 60000;
        const dup = this.db.slots.find(
          (s) => s.studioId === this.db.studioId && startAt < s.endAt + prepMs && endAt + prepMs > s.startAt
        );
        if (dup) {
          skippedConflict.push({ dateStr: dStr, timeStr: tpl.localTime, classId: tpl.classId });
        } else {
          willCreate.push({ dateStr: dStr, timeStr: tpl.localTime, tpl });
        }
      }
    }
    return { willCreate, skippedConflict };
  }

  applyBulkSchedule(startDateStr, daysCount) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const { willCreate, skippedConflict } = this.previewBulkSchedule(startDateStr, daysCount);
    let created = 0;
    for (const item of willCreate) {
      const cls = this.db.classes.find((c) => c.id === item.tpl.classId);
      if (!cls) continue;
      const startAt = makeSeoulTs(item.dateStr, item.timeStr);
      this.db.slots.push({
        id: `slot-${item.dateStr}-${cls.id}-${item.timeStr.replace(':', '')}`,
        studioId: this.db.studioId,
        classId: cls.id,
        templateId: item.tpl.id,
        startAt,
        endAt: startAt + item.tpl.durationMin * 60000,
        cutoffAt: startAt - this.getStudio().settings.cutoffMinutes * 60000,
        capacity: item.tpl.capacity,
        heldCount: 0,
        confirmedCount: 0,
        status: 'OPEN',
        bookingType: cls.bookingType,
        pricingType: cls.pricingType,
        price: cls.price,
        resourceId: item.tpl.resourceId,
        version: 1
      });
      created += 1;
    }
    this._addAudit(admin.uid, 'BULK_SCHEDULE_APPLIED', this.db.studioId, { created, skipped: skippedConflict.length });
    this._commit();
    return { ok: true, data: { created, skipped: skippedConflict.length } };
  }

  addClosure(dateStr, reason) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const startAt = makeSeoulTs(dateStr, '00:00');
    const endAt = makeSeoulTs(dateStr, '23:59');
    this.db.closures.push({
      id: `clsr-${generateTokenHex(4)}`,
      studioId: this.db.studioId,
      startAt,
      endAt,
      reason: reason || '공방 휴무'
    });
    this._addAudit(admin.uid, 'CLOSURE_ADDED', dateStr, { reason });
    this._commit();
    return { ok: true };
  }

  saveClass(clsData) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    if (clsData.id) {
      const idx = this.db.classes.findIndex((c) => c.id === clsData.id);
      if (idx >= 0) {
        this.db.classes[idx] = { ...this.db.classes[idx], ...clsData, version: this.db.classes[idx].version + 1 };
        this._addAudit(admin.uid, 'CLASS_UPDATED', clsData.id, { title: clsData.title });
        this._commit();
        return { ok: true, data: this.db.classes[idx] };
      }
    }
    const newCls = {
      id: `cls-${generateTokenHex(4)}`,
      studioId: this.db.studioId,
      active: true,
      color: '#A66B50',
      version: 1,
      ...clsData
    };
    this.db.classes.push(newCls);
    this._addAudit(admin.uid, 'CLASS_CREATED', newCls.id, { title: newCls.title });
    this._commit();
    return { ok: true, data: newCls };
  }

  updateStudioSettings(patch) {
    const admin = this.getAdminSession();
    if (!admin) return { ok: false, error: { code: 'UNAUTHENTICATED', message: '관리자 인증 필요' } };
    const st = this.getStudio();
    Object.assign(st, patch);
    this._addAudit(admin.uid, 'STUDIO_SETTINGS_UPDATED', st.id);
    this._commit();
    return { ok: true };
  }
}

export const store = new PotteryStore();
