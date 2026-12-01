// Customer Views C01 ~ C06 (PRD §07, §08, §11, §13~15, §19)
import { store } from './store.js';
import {
  escapeHtml,
  formatKRW,
  toSeoulDateStr,
  toSeoulTimeStr,
  formatSeoulDateTime,
  formatKoreanDate,
  formatPhone,
  copyToClipboard,
  downloadIcs,
  showToast,
  generateTokenHex,
  BOOKING_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  WORK_STAGE_LABEL
} from './utils.js';

function getPotteryArtSvg(color = '#A66B50', idx = 0) {
  const variants = [
    `<svg viewBox="0 0 180 100" width="140" height="80" fill="none">
      <ellipse cx="90" cy="82" rx="44" ry="8" fill="#E5DCD0"/>
      <path d="M62 32C62 26 70 22 90 22C110 22 118 26 118 32C118 42 128 52 126 66C124 76 108 82 90 82C72 82 56 76 54 66C52 52 62 42 62 32Z" fill="${color}"/>
      <ellipse cx="90" cy="31" rx="28" ry="6" fill="#FAF7F2" fill-opacity="0.35"/>
    </svg>`,
    `<svg viewBox="0 0 180 100" width="140" height="80" fill="none">
      <ellipse cx="90" cy="82" rx="44" ry="8" fill="#E5DCD0"/>
      <rect x="64" y="32" width="46" height="46" rx="10" fill="${color}"/>
      <path d="M110 42H120C125 42 128 46 128 52C128 58 125 62 120 62H110" stroke="${color}" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="87" cy="34" rx="22" ry="5" fill="#FAF7F2" fill-opacity="0.35"/>
    </svg>`,
    `<svg viewBox="0 0 180 100" width="140" height="80" fill="none">
      <ellipse cx="90" cy="82" rx="48" ry="8" fill="#E5DCD0"/>
      <path d="M56 44C56 44 64 78 90 78C116 78 124 44 124 44H56Z" fill="${color}"/>
      <ellipse cx="90" cy="44" rx="34" ry="7" fill="#FAF7F2" fill-opacity="0.4"/>
      <circle cx="78" cy="59" r="3" fill="#FAF7F2" fill-opacity="0.7"/>
      <circle cx="102" cy="59" r="3" fill="#FAF7F2" fill-opacity="0.7"/>
    </svg>`
  ];
  return variants[idx % variants.length];
}

export class CustomerApp {
  constructor(rootEl) {
    this.root = rootEl;
    const classes = store.getPublicClasses();
    const urlParams = new URLSearchParams(window.location.search);
    const paramClassId = urlParams.get('classId');
    const initialClass = classes.find((c) => c.id === paramClassId) || classes[0];

    const todayStr = toSeoulDateStr(Date.now());
    const [y, m] = todayStr.split('-').map(Number);

    this.state = {
      screen: 'C01', // C01, C02, C03, C04, C05, C06
      introOpen: false,
      selectedClassId: initialClass ? initialClass.id : null,
      people: initialClass ? initialClass.minPeople : 1,
      calYear: y,
      calMonth: m,
      selectedDate: todayStr,
      selectedSlotId: null,
      // C02 preserved form state (T51)
      form: {
        name: '',
        phone: '',
        note: '',
        notificationChannel: 'ALIMTALK',
        fallbackConsent: true,
        paymentMethod: 'BANK_TRANSFER',
        agreePolicy: false,
        agreePrivacy: false
      },
      formErrors: {},
      idempotencyKey: generateTokenHex(8),
      submitting: false,
      // Active booking context for C03 / C04
      activeBookingId: null,
      activeToken: null,
      // PG modal
      pgModalOpen: false,
      pgStep: 'READY', // READY, VERIFYING
      // C04 subpanels
      c04Panel: null, // 'CHANGE' | 'CANCEL' | null
      // C05 recovery
      recoveryChallengeId: null,
      recoveryMsg: ''
    };

    // Check URL hash for secret booking link (#booking=<id>&token=<tok>)
    this._checkHashForBooking();
  }

  _checkHashForBooking() {
    const hash = window.location.hash || '';
    if (hash.startsWith('#booking=')) {
      const params = new URLSearchParams(hash.slice(1));
      const bId = params.get('booking');
      const tok = params.get('token');
      if (bId && tok) {
        this.state.activeBookingId = bId;
        this.state.activeToken = tok;
        this.state.screen = 'C04';
        // PRD §22: Remove token from URL bar after exchange
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
  }

  render() {
    const { screen } = this.state;
    const subnav = `
      <nav class="c-subnav" aria-label="고객 메뉴">
        <button type="button" class="c-subnav-btn ${['C01', 'C02', 'C03'].includes(screen) ? 'active' : ''}" data-nav="C01">클래스 예약</button>
        <button type="button" class="c-subnav-btn ${['C04', 'C05'].includes(screen) ? 'active' : ''}" data-nav="${this.state.activeBookingId ? 'C04' : 'C05'}">내 예약 조회/복구</button>
        <button type="button" class="c-subnav-btn ${screen === 'C06' ? 'active' : ''}" data-nav="C06">공방 안내 · FAQ</button>
      </nav>
    `;

    let bodyHtml = '';
    if (screen === 'C01') bodyHtml = this._renderC01();
    else if (screen === 'C02') bodyHtml = this._renderC02();
    else if (screen === 'C03') bodyHtml = this._renderC03();
    else if (screen === 'C04') bodyHtml = this._renderC04();
    else if (screen === 'C05') bodyHtml = this._renderC05();
    else if (screen === 'C06') bodyHtml = this._renderC06();

    this.root.innerHTML = `<div class="customer-shell">${subnav}${bodyHtml}</div>`;
    this._bindEvents();
  }

  _renderC01() {
    const studio = store.getStudio();
    const classes = store.getPublicClasses();
    const cls = classes.find((c) => c.id === this.state.selectedClassId) || classes[0];
    if (!cls) {
      return `<div class="c-card">현재 예약 가능한 클래스가 없습니다.</div>`;
    }
    this.state.selectedClassId = cls.id;
    const people = Math.max(cls.minPeople, Math.min(cls.maxPeople, this.state.people));
    this.state.people = people;

    const nextSlot = store.getNextAvailableSlot(cls.id, people);
    const monthMap = store.getAvailableDatesForMonth(cls.id, this.state.calYear, this.state.calMonth, people);
    const slotsOnDate = store.getPublicSlots(cls.id, this.state.selectedDate, people);
    const selectedSlot = slotsOnDate.find((s) => s.id === this.state.selectedSlotId && s.canBook) || null;
    if (!selectedSlot) this.state.selectedSlotId = null;

    const total = store.calculateTotal(cls, people);

    // Calendar days
    const firstDay = new Date(Date.UTC(this.state.calYear, this.state.calMonth - 1, 1, 3, 0, 0));
    const startWd = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(this.state.calYear, this.state.calMonth, 0, 3, 0, 0)).getUTCDate();
    const todayStr = toSeoulDateStr(Date.now());

    let calCells = '';
    for (let i = 0; i < startWd; i++) calCells += `<div></div>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dStr = `${this.state.calYear}-${String(this.state.calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = monthMap[dStr];
      const isPast = dStr < todayStr;
      const isAvail = !isPast && info?.available;
      const isSelected = dStr === this.state.selectedDate;
      calCells += `
        <button type="button"
          class="cal-day ${isSelected ? 'selected' : ''} ${isAvail ? 'available' : 'unavailable'}"
          data-date="${dStr}"
          ${isPast ? 'disabled' : ''}>
          <span>${d}</span>
          ${isAvail ? '<span class="cal-dot" aria-hidden="true"></span>' : ''}
        </button>
      `;
    }

    return `
      <section class="studio-hero" aria-label="공방 소개">
        <div class="studio-hero-banner">
          <div>
            <h1 class="studio-hero-title">${escapeHtml(studio.name)}</h1>
            <p class="studio-hero-sub">따뜻한 흙과 함께하는 원데이 도자기 체험</p>
          </div>
          <button type="button" class="studio-intro-toggle" id="toggle-intro-btn" aria-expanded="${this.state.introOpen}">
            ${this.state.introOpen ? '접기 ▲' : '공방 소개 ▼'}
          </button>
        </div>
        ${this.state.introOpen ? `
          <div class="studio-intro-body">
            <p style="margin:0 0 6px;">📍 ${escapeHtml(studio.address)}</p>
            <p style="margin:0 0 6px;">🚗 ${escapeHtml(studio.parking)}</p>
            <p style="margin:0;">⏰ 수업 시작 3시간 전 예약 마감 · 전액 선결제 확정제</p>
          </div>
        ` : ''}
      </section>

      <section class="c-card">
        <h2 class="c-section-title">1. 클래스 선택</h2>
        <div class="class-list">
          ${classes.map((c, idx) => `
            <button type="button" class="class-card ${c.id === cls.id ? 'selected' : ''}" data-class-id="${c.id}">
              <div class="class-thumb">${getPotteryArtSvg(c.color, idx)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="class-title">${escapeHtml(c.title)}</span>
                <span class="badge ${c.bookingType === 'PRIVATE' ? 'badge-info' : 'badge-neutral'}">
                  ${c.bookingType === 'PRIVATE' ? '단독형' : '공유형'}
                </span>
              </div>
              <div class="class-meta">${c.durationMin}분 · ${c.minPeople}~${c.maxPeople}명 · ${escapeHtml(c.included)}</div>
              <div class="class-price">
                ${formatKRW(c.price)} <span style="font-size:0.78rem;font-weight:500;color:var(--c-text-muted)">/ ${c.pricingType === 'PER_GROUP' ? '팀' : '1인'}</span>
              </div>
            </button>
          `).join('')}
        </div>
      </section>

      <section class="c-card">
        <div class="stepper-row">
          <div>
            <h2 class="c-section-title" style="margin-bottom:2px;">2. 체험 인원</h2>
            <span class="class-meta">${cls.minPeople}~${cls.maxPeople}명 선택 가능 ${cls.guardianRequired ? '· 보호자 동반 권장' : ''}</span>
          </div>
          <div class="stepper" role="group" aria-label="인원 선택">
            <button type="button" class="stepper-btn" id="ppl-minus" aria-label="인원 감소" ${people <= cls.minPeople ? 'disabled' : ''}>−</button>
            <span class="stepper-val" id="ppl-val">${people}명</span>
            <button type="button" class="stepper-btn" id="ppl-plus" aria-label="인원 증가" ${people >= cls.maxPeople ? 'disabled' : ''}>+</button>
          </div>
        </div>
      </section>

      <section class="c-card">
        <h2 class="c-section-title">3. 날짜 및 시간 선택</h2>
        ${nextSlot ? `
          <div class="next-slot-banner">
            <div>
              <strong>가장 빠른 가능 일정 (${people}명 기준)</strong>
              <div class="class-meta">${formatKoreanDate(toSeoulDateStr(nextSlot.startAt))} ${toSeoulTimeStr(nextSlot.startAt)}</div>
            </div>
            <button type="button" class="btn-sage-sm" id="pick-next-slot" data-date="${toSeoulDateStr(nextSlot.startAt)}" data-slot="${nextSlot.id}">바로 선택</button>
          </div>
        ` : `<div class="next-slot-banner"><strong>현재 인원(${people}명)으로 예약 가능한 일정이 없습니다.</strong></div>`}

        <div class="cal-header">
          <button type="button" class="cal-nav-btn" id="cal-prev" aria-label="이전 달">‹</button>
          <strong>${this.state.calYear}년 ${this.state.calMonth}월</strong>
          <button type="button" class="cal-nav-btn" id="cal-next" aria-label="다음 달">›</button>
        </div>
        <div class="cal-weekdays">
          <span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span>
        </div>
        <div class="cal-days">${calCells}</div>

        <div style="margin-top:var(--sp-4);">
          <h3 style="margin:0 0 var(--sp-2);font-size:0.95rem;">${formatKoreanDate(this.state.selectedDate)} 시간대</h3>
          ${slotsOnDate.length === 0 ? `
            <div style="text-align:center;padding:var(--sp-4);color:var(--c-text-muted);">
              <img src="./assets/empty-calendar.svg" alt="" width="72" height="60" style="opacity:0.8;"/>
              <p style="margin:6px 0 0;font-size:0.88rem;">선택하신 날짜에는 개설된 수업이 없습니다.</p>
            </div>
          ` : `
            <div class="slot-grid">
              ${slotsOnDate.map((s) => {
                const isSel = s.id === this.state.selectedSlotId;
                let remainText = s.closed ? '예약 닫힘' : s.pastCutoff ? '마감됨' : s.bookingType === 'PRIVATE' ? (s.canBook ? '단독 예약 가능' : '예약 완료') : `잔여 ${s.remaining}석`;
                if (!s.closed && !s.pastCutoff && !s.canBook && s.bookingType !== 'PRIVATE') {
                  remainText = s.remaining === 0 ? '매진' : `잔여 ${s.remaining}석 (인원 부족)`;
                }
                return `
                  <button type="button"
                    class="slot-chip ${isSel ? 'selected' : ''} ${!s.canBook ? 'soldout' : ''}"
                    data-slot-id="${s.id}"
                    ${!s.canBook ? 'disabled' : ''}>
                    <span class="slot-time">${toSeoulTimeStr(s.startAt)} ~ ${toSeoulTimeStr(s.endAt)}</span>
                    <span class="slot-remain">${remainText}</span>
                  </button>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </section>

      <div class="sticky-cta">
        <div class="sticky-cta-inner">
          <div class="sticky-cta-summary">
            <span class="price">${formatKRW(total)}</span>
            <span class="sub">${selectedSlot ? `${formatKoreanDate(this.state.selectedDate)} ${toSeoulTimeStr(selectedSlot.startAt)} · ${people}명` : '날짜와 시간을 선택해 주세요'}</span>
          </div>
          <button type="button" class="btn-primary" id="go-c02-btn" ${!selectedSlot ? 'disabled' : ''}>예약하기</button>
        </div>
      </div>
    `;
  }

  _renderC02() {
    const classes = store.getPublicClasses();
    const cls = classes.find((c) => c.id === this.state.selectedClassId);
    const slot = store.db.slots.find((s) => s.id === this.state.selectedSlotId);
    const studio = store.getStudio();
    const policy = store.getCurrentPolicy();
    if (!cls || !slot) {
      this.state.screen = 'C01';
      return this._renderC01();
    }
    const total = store.calculateTotal(cls, this.state.people);
    const { form, formErrors } = this.state;

    return `
      <div style="margin-bottom:var(--sp-3);">
        <button type="button" class="btn-secondary" id="back-to-c01">← 일정 다시 선택</button>
      </div>

      <section class="c-card-soft">
        <div style="font-size:0.82rem;color:var(--c-text-muted);font-weight:700;">선택한 수업 요약</div>
        <h2 style="margin:4px 0 6px;font-size:1.08rem;">${escapeHtml(cls.title)}</h2>
        <div class="kv-row"><span class="kv-label">일시</span><span class="kv-val">${formatKoreanDate(toSeoulDateStr(slot.startAt))} ${toSeoulTimeStr(slot.startAt)} ~ ${toSeoulTimeStr(slot.endAt)}</span></div>
        <div class="kv-row"><span class="kv-label">인원</span><span class="kv-val">${this.state.people}명 (${cls.bookingType === 'PRIVATE' ? '단독형' : '공유형'})</span></div>
        <div class="kv-row"><span class="kv-label">총 결제 금액 (전액 선결제)</span><span class="kv-val" style="color:var(--c-primary);font-size:1.05rem;">${formatKRW(total)}</span></div>
      </section>

      <form id="c02-form" novalidate>
        <section class="c-card">
          <h2 class="c-section-title">예약자 정보 (비회원)</h2>
          <div class="field">
            <label for="f-name">이름 *</label>
            <input id="f-name" class="input" type="text" maxlength="50" placeholder="홍길동" value="${escapeHtml(form.name)}" required />
            ${formErrors.name ? `<div class="field-error">${escapeHtml(formErrors.name)}</div>` : ''}
          </div>
          <div class="field">
            <label for="f-phone">휴대폰 번호 *</label>
            <input id="f-phone" class="input" type="tel" inputmode="numeric" maxlength="13" placeholder="01012345678" value="${escapeHtml(form.phone)}" required />
            ${formErrors.phone ? `<div class="field-error">${escapeHtml(formErrors.phone)}</div>` : ''}
          </div>
          <div class="field" style="margin-bottom:0;">
            <label for="f-note">요청사항 (선택, 최대 500자)</label>
            <textarea id="f-note" class="textarea" maxlength="500" placeholder="만들고 싶은 작품이나 참고사항이 있다면 적어주세요.">${escapeHtml(form.note)}</textarea>
          </div>
        </section>

        <section class="c-card">
          <h2 class="c-section-title">안내 수신 채널 선택</h2>
          <div class="radio-group" role="radiogroup" aria-label="알림 채널">
            <label class="radio-card ${form.notificationChannel === 'ALIMTALK' ? 'selected' : ''}">
              <input type="radio" name="notiChannel" value="ALIMTALK" ${form.notificationChannel === 'ALIMTALK' ? 'checked' : ''} />
              <div>
                <strong>카카오 알림톡</strong>
                <div class="class-meta">예약 확정·방문 전날·작품 완성 안내를 카카오톡으로 받습니다.</div>
              </div>
            </label>
            <label class="radio-card ${form.notificationChannel === 'SMS' ? 'selected' : ''}">
              <input type="radio" name="notiChannel" value="SMS" ${form.notificationChannel === 'SMS' ? 'checked' : ''} />
              <div>
                <strong>문자 메시지 (SMS)</strong>
                <div class="class-meta">휴대폰 문자로 예약 및 작품 완성 안내를 받습니다.</div>
              </div>
            </label>
            <label class="radio-card ${form.notificationChannel === 'IN_APP' ? 'selected' : ''}">
              <input type="radio" name="notiChannel" value="IN_APP" ${form.notificationChannel === 'IN_APP' ? 'checked' : ''} />
              <div>
                <strong>외부 알림 없이 예약 링크로 직접 확인</strong>
                <div class="class-meta">별도 문자/알림톡 없이 예약 상세 링크를 저장하여 확인합니다.</div>
              </div>
            </label>
          </div>
          ${form.notificationChannel === 'ALIMTALK' ? `
            <label class="checkbox-row" style="margin-top:var(--sp-2);">
              <input type="checkbox" id="f-fallback" ${form.fallbackConsent ? 'checked' : ''} />
              <span>알림톡 발송 실패 시 SMS 대체 발송에 동의합니다 (선택)</span>
            </label>
          ` : ''}
        </section>

        <section class="c-card">
          <h2 class="c-section-title">결제 수단 (전액 선결제)</h2>
          <div class="radio-group" role="radiogroup" aria-label="결제 수단">
            <label class="radio-card ${form.paymentMethod === 'BANK_TRANSFER' ? 'selected' : ''}">
              <input type="radio" name="payMethod" value="BANK_TRANSFER" ${form.paymentMethod === 'BANK_TRANSFER' ? 'checked' : ''} />
              <div>
                <strong>계좌이체 (${escapeHtml(studio.bankName)})</strong>
                <div class="class-meta">${studio.settings.bankHoldMinutes}분 이내 입금 후 공방 확인 시 확정됩니다.</div>
              </div>
            </label>
            <label class="radio-card ${form.paymentMethod === 'PG' ? 'selected' : ''}">
              <input type="radio" name="payMethod" value="PG" ${form.paymentMethod === 'PG' ? 'checked' : ''} />
              <div>
                <strong>온라인 결제 (카드/간편결제 PG)</strong>
                <div class="class-meta">결제 즉시 서버 검증 후 예약이 자동 확정됩니다 (${studio.settings.pgHoldMinutes}분 제한).</div>
              </div>
            </label>
          </div>
        </section>

        <section class="c-card">
          <h2 class="c-section-title">약관 및 취소/환불 정책 동의</h2>
          <div style="font-size:0.84rem;color:var(--c-text-muted);background:var(--c-surface-soft);padding:var(--sp-3);border-radius:var(--r-sm);margin-bottom:var(--sp-2);">
            ${policy.refundRules.map((r) => `<div>• ${escapeHtml(r.label)}</div>`).join('')}
          </div>
          <label class="checkbox-row">
            <input type="checkbox" id="f-agree-policy" ${form.agreePolicy ? 'checked' : ''} />
            <span><strong>[필수]</strong> 예약 및 취소·환불 정책(${policy.version})에 동의합니다.</span>
          </label>
          <label class="checkbox-row">
            <input type="checkbox" id="f-agree-privacy" ${form.agreePrivacy ? 'checked' : ''} />
            <span><strong>[필수]</strong> 예약 처리를 위한 개인정보(이름, 연락처) 수집·이용에 동의합니다.</span>
          </label>
          ${formErrors.consent ? `<div class="field-error">${escapeHtml(formErrors.consent)}</div>` : ''}
        </section>

        <div class="sticky-cta">
          <div class="sticky-cta-inner">
            <div class="sticky-cta-summary">
              <span class="price">${formatKRW(total)}</span>
              <span class="sub">${form.paymentMethod === 'PG' ? '온라인 즉시 결제' : '계좌이체 전액 결제'}</span>
            </div>
            <button type="submit" class="btn-primary" id="submit-booking-btn" ${this.state.submitting || !navigator.onLine ? 'disabled' : ''}>
              ${this.state.submitting ? '처리 중...' : `${formatKRW(total)} 결제하기`}
            </button>
          </div>
        </div>
      </form>
    `;
  }

  _renderC03() {
    const res = store.getBookingByToken(this.state.activeBookingId, this.state.activeToken);
    if (!res.ok) {
      return `<div class="c-card"><p>${escapeHtml(res.error.message)}</p><button class="btn-primary" data-nav="C01">처음으로</button></div>`;
    }
    const { booking, priv } = res.data;
    const studio = store.getStudio();
    const secretUrl = `${window.location.origin}${window.location.pathname}#booking=${booking.id}&token=${this.state.activeToken}`;
    const bBadge = BOOKING_STATUS_LABEL[booking.status] || { text: booking.status, cls: 'badge-neutral' };
    const pBadge = PAYMENT_STATUS_LABEL[booking.paymentStatus] || { text: booking.paymentStatus, cls: 'badge-neutral' };

    return `
      <section class="c-card">
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:var(--sp-2);">
          <span class="badge ${bBadge.cls}">${bBadge.text}</span>
          <span class="badge ${pBadge.cls}">${pBadge.text}</span>
        </div>
        <h1 style="margin:0 0 6px;font-size:1.25rem;">
          ${booking.status === 'CONFIRMED' ? '예약이 확정되었습니다!' : booking.paymentMethod === 'BANK_TRANSFER' ? '입금 확인 후 예약이 확정됩니다.' : '결제를 완료해 주세요.'}
        </h1>
        <p class="class-meta" style="margin:0;">예약번호: <strong>${escapeHtml(booking.publicNumber)}</strong> · ${escapeHtml(booking.classTitle)} (${booking.people}명)</p>
      </section>

      ${booking.paymentMethod === 'BANK_TRANSFER' && booking.status === 'HELD' ? `
        <section class="c-card">
          <h2 class="c-section-title">계좌이체 안내</h2>
          <div class="kv-row"><span class="kv-label">입금 계좌</span><span class="kv-val">${escapeHtml(studio.bankName)} ${escapeHtml(studio.accountNumber)}</span></div>
          <div class="kv-row"><span class="kv-label">예금주</span><span class="kv-val">${escapeHtml(studio.accountHolder)}</span></div>
          <div class="kv-row"><span class="kv-label">입금 금액</span><span class="kv-val" style="color:var(--c-primary);">${formatKRW(booking.total)}</span></div>
          <div class="kv-row"><span class="kv-label">입금 기한</span><span class="kv-val">${formatSeoulDateTime(booking.expiresAt)} 까지</span></div>
          <div style="display:flex;gap:8px;margin-top:var(--sp-3);">
            <button type="button" class="btn-secondary" style="flex:1;" id="copy-account-btn" data-copy="${escapeHtml(studio.accountNumber)}">계좌번호 복사</button>
            <button type="button" class="btn-secondary" style="flex:1;" id="copy-amount-btn" data-copy="${booking.total}">금액 복사</button>
          </div>

          <div style="margin-top:var(--sp-4);padding-top:var(--sp-3);border-top:1px solid var(--c-border);">
            <label for="f-depositor" style="display:block;font-size:0.86rem;font-weight:700;margin-bottom:6px;">입금자명 (예약자와 다를 경우 입력)</label>
            <div style="display:flex;gap:8px;">
              <input id="f-depositor" class="input" type="text" value="${escapeHtml(priv.depositor || priv.name)}" placeholder="입금자명" />
              <button type="button" class="btn-primary" style="width:auto;white-space:nowrap;" id="report-transfer-btn">입금 완료 신고</button>
            </div>
            <p class="class-meta" style="margin:6px 0 0;">※ 입금 신고만으로 즉시 확정되지 않으며, 공방 입금 확인 후 확정됩니다.</p>
          </div>
        </section>
      ` : ''}

      ${booking.paymentMethod === 'PG' && booking.status !== 'CONFIRMED' ? `
        <section class="c-card">
          <h2 class="c-section-title">온라인 결제 (PG)</h2>
          <p class="class-meta">결제 금액: <strong>${formatKRW(booking.total)}</strong> · 제한시간: ${formatSeoulDateTime(booking.expiresAt)}</p>
          <button type="button" class="btn-primary" id="open-pg-modal-btn">PG 결제창 열기 (시뮬레이션)</button>
        </section>
      ` : ''}

      <section class="secret-box">
        <strong style="font-size:0.92rem;">🔒 나만의 예약 조회 비밀 링크</strong>
        <p class="class-meta" style="margin:4px 0;">비회원 예약은 이 비밀 링크로만 조회·변경·취소할 수 있습니다. 타인에게 공유하지 마세요.</p>
        <div class="secret-url">${escapeHtml(secretUrl)}</div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn-secondary" style="flex:1;" id="copy-secret-link" data-copy="${escapeHtml(secretUrl)}">비밀 링크 복사</button>
          <button type="button" class="btn-primary" style="flex:1;" id="go-c04-btn">예약 상세 보기</button>
        </div>
      </section>

      ${this.state.pgModalOpen ? this._renderPgModal(booking) : ''}
    `;
  }

  _renderPgModal(booking) {
    return `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="PG 결제 시뮬레이션">
        <div class="modal-card">
          <h2 style="margin:0 0 8px;font-size:1.1rem;">온라인 PG 결제 (테스트 샌드박스)</h2>
          <p class="class-meta" style="margin:0 0 var(--sp-3);">주문번호: ${escapeHtml(booking.publicNumber)} · 결제액: <strong>${formatKRW(booking.total)}</strong></p>
          ${this.state.pgStep === 'VERIFYING' ? `
            <div style="text-align:center;padding:var(--sp-5) 0;">
              <p style="font-weight:700;">결제 결과를 서버에서 검증 중입니다...</p>
              <p class="class-meta">다시 결제하지 마세요.</p>
            </div>
          ` : `
            <div style="display:grid;gap:8px;">
              <button type="button" class="btn-primary" data-pg-outcome="SUCCESS">정상 결제 승인 (서버 검증 후 확정)</button>
              <button type="button" class="btn-secondary" data-pg-outcome="FAIL">결제 실패 시뮬레이션 (T07)</button>
              <button type="button" class="btn-secondary" data-pg-outcome="AMOUNT_MISMATCH">금액 불일치 시뮬레이션 (T30)</button>
              <button type="button" class="btn-secondary" data-pg-outcome="EXPIRED_RACE">만료 경합 시뮬레이션 (T10)</button>
              <button type="button" class="btn-danger-outline" id="close-pg-modal">닫기</button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  _renderC04() {
    if (!this.state.activeBookingId || !this.state.activeToken) {
      this.state.screen = 'C05';
      return this._renderC05();
    }
    const res = store.getBookingByToken(this.state.activeBookingId, this.state.activeToken);
    if (!res.ok) {
      return `
        <section class="c-card">
          <h2>예약을 조회할 수 없습니다</h2>
          <p class="class-meta">${escapeHtml(res.error.message)}</p>
          <button type="button" class="btn-primary" data-nav="C05">예약 링크 복구하기</button>
        </section>
      `;
    }

    const { booking, priv, work, notifications, refunds } = res.data;
    const studio = store.getStudio();
    const bBadge = BOOKING_STATUS_LABEL[booking.status] || { text: booking.status, cls: 'badge-neutral' };
    const pBadge = PAYMENT_STATUS_LABEL[booking.paymentStatus] || { text: booking.paymentStatus, cls: 'badge-neutral' };
    const refundPreview = store.calculateRefundPreview(booking);
    const canModify = ['HELD', 'CONFIRMED'].includes(booking.status);

    // Available slots for change panel
    const altSlots = store.db.slots
      .filter((s) => s.classId === booking.classId && s.status === 'OPEN' && s.cutoffAt > Date.now() && store.getRemainingSeats(s) >= 1)
      .sort((a, b) => a.startAt - b.startAt)
      .slice(0, 12);

    return `
      <section class="c-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:var(--sp-2);">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="badge ${bBadge.cls}">${bBadge.text}</span>
            <span class="badge ${pBadge.cls}">${pBadge.text}</span>
          </div>
          <span class="class-meta">예약번호 ${escapeHtml(booking.publicNumber)}</span>
        </div>
        <h1 style="margin:0 0 var(--sp-3);font-size:1.2rem;">${escapeHtml(booking.classTitle)}</h1>
        <div class="kv-row"><span class="kv-label">수업 일시</span><span class="kv-val">${formatKoreanDate(toSeoulDateStr(booking.startAt))} ${toSeoulTimeStr(booking.startAt)} ~ ${toSeoulTimeStr(booking.endAt)}</span></div>
        <div class="kv-row"><span class="kv-label">예약자 / 인원</span><span class="kv-val">${escapeHtml(priv.name)} (${formatPhone(priv.phone)}) · ${booking.people}명</span></div>
        <div class="kv-row"><span class="kv-label">결제 금액</span><span class="kv-val">${formatKRW(booking.total)} (${booking.paymentMethod === 'PG' ? '온라인 PG' : '계좌이체'})</span></div>
        <div class="kv-row"><span class="kv-label">알림 채널</span><span class="kv-val">${escapeHtml(booking.notificationChannel)}</span></div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:var(--sp-3);">
          <button type="button" class="btn-secondary" id="add-ics-btn">📅 내 캘린더에 추가</button>
          <button type="button" class="btn-secondary" data-nav="C06">📍 공방 위치/안내</button>
          ${booking.status === 'HELD' ? `<button type="button" class="btn-primary" style="width:auto;" id="go-c03-pay">결제/입금 안내 보기</button>` : ''}
        </div>
      </section>

      ${work ? `
        <section class="c-card">
          <h2 class="c-section-title">작품 제작 및 수령 현황</h2>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="badge ${(WORK_STAGE_LABEL[work.stage] || {}).cls || 'badge-neutral'}">${(WORK_STAGE_LABEL[work.stage] || {}).text || work.stage}</span>
            <span class="class-meta">예상 완성일: ${escapeHtml(work.expectedAt || '-')}</span>
          </div>
          <div class="work-steps">
            <div class="work-step ${work.stage === 'IN_PROGRESS' ? 'active' : 'done'}">1. 제작 중</div>
            <div class="work-step ${work.stage === 'READY' ? 'active' : work.stage === 'COLLECTED' ? 'done' : ''}">2. 완성</div>
            <div class="work-step ${work.stage === 'COLLECTED' ? 'active' : ''}">3. 수령 완료</div>
          </div>
        </section>
      ` : ''}

      ${refunds.length > 0 ? `
        <section class="c-card">
          <h2 class="c-section-title">환불 처리 상태</h2>
          ${refunds.map((r) => `
            <div class="kv-row">
              <span class="kv-label">${escapeHtml(r.reason)}</span>
              <span class="kv-val">${formatKRW(r.amount)} (${r.status === 'COMPLETED' ? '환불 완료' : r.status === 'FAILED' ? '재처리 대기' : '환불 접수'})</span>
            </div>
          `).join('')}
        </section>
      ` : ''}

      <section class="c-card">
        <h2 class="c-section-title">알림 수신 설정 및 이력</h2>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:var(--sp-3);">
          <select id="c04-channel-sel" class="select" aria-label="알림 채널 변경">
            <option value="ALIMTALK" ${booking.notificationChannel === 'ALIMTALK' ? 'selected' : ''}>카카오 알림톡</option>
            <option value="SMS" ${booking.notificationChannel === 'SMS' ? 'selected' : ''}>SMS 문자</option>
            <option value="IN_APP" ${booking.notificationChannel === 'IN_APP' ? 'selected' : ''}>앱 내부 조회만</option>
          </select>
          <button type="button" class="btn-secondary" style="white-space:nowrap;" id="save-channel-btn">변경 저장</button>
        </div>
        ${notifications.length === 0 ? '<p class="class-meta">발송된 알림 이력이 없습니다.</p>' : `
          <div style="font-size:0.84rem;">
            ${notifications.map((n) => `
              <div class="kv-row">
                <span class="kv-label">${escapeHtml(n.eventType || n.eventId)} (${escapeHtml(n.channel)})</span>
                <span class="kv-val">${n.status === 'SENT' ? '발송 완료' : n.status} · ${formatSeoulDateTime(n.createdAt)}</span>
              </div>
            `).join('')}
          </div>
        `}
      </section>

      ${canModify ? `
        <section class="c-card">
          <h2 class="c-section-title">예약 변경 및 취소</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn-secondary" style="flex:1;" id="toggle-change-panel">일정/인원 변경</button>
            <button type="button" class="btn-danger-outline" style="flex:1;" id="toggle-cancel-panel">예약 취소</button>
          </div>

          ${this.state.c04Panel === 'CHANGE' ? `
            <div style="margin-top:var(--sp-4);padding-top:var(--sp-3);border-top:1px solid var(--c-border);">
              <div class="field">
                <label for="chg-slot-sel">변경할 일정</label>
                <select id="chg-slot-sel" class="select">
                  ${altSlots.map((s) => `<option value="${s.id}" ${s.id === booking.slotId ? 'selected' : ''}>${formatKoreanDate(toSeoulDateStr(s.startAt))} ${toSeoulTimeStr(s.startAt)} (잔여 ${store.getRemainingSeats(s)}석)</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="chg-ppl-inp">인원</label>
                <input id="chg-ppl-inp" class="input" type="number" min="1" max="8" value="${booking.people}" />
              </div>
              <button type="button" class="btn-primary" id="confirm-change-btn">변경 요청 적용</button>
            </div>
          ` : ''}

          ${this.state.c04Panel === 'CANCEL' ? `
            <div style="margin-top:var(--sp-4);padding-top:var(--sp-3);border-top:1px solid var(--c-border);">
              <div class="c-card-soft" style="margin-bottom:var(--sp-3);">
                <div class="kv-row"><span class="kv-label">적용 정책</span><span class="kv-val">${escapeHtml(refundPreview.label)}</span></div>
                <div class="kv-row"><span class="kv-label">예상 환불액</span><span class="kv-val" style="color:var(--c-primary);">${formatKRW(refundPreview.amount)}</span></div>
              </div>
              <div class="field">
                <label for="cancel-reason-inp">취소 사유 (선택)</label>
                <input id="cancel-reason-inp" class="input" type="text" placeholder="개인 일정 변경" />
              </div>
              <button type="button" class="btn-danger-outline" style="width:100%;" id="confirm-cancel-btn">예약 취소 확정</button>
            </div>
          ` : ''}
        </section>
      ` : ''}
    `;
  }

  _renderC05() {
    const demoBookings = store.db.bookings.slice(0, 3);
    return `
      <section class="c-card">
        <h1 class="c-section-title">예약 조회 및 링크 복구</h1>
        <p class="class-meta" style="margin-bottom:var(--sp-3);">예약번호와 연락처 인증 후 새로운 비밀 조회 링크를 발급받습니다. (기존 링크는 즉시 폐기됩니다)</p>
        <div class="field">
          <label for="rec-pubnum">예약번호</label>
          <input id="rec-pubnum" class="input" type="text" placeholder="예: OG-261201-101" />
        </div>
        <div class="field">
          <label for="rec-phone">휴대폰 번호</label>
          <input id="rec-phone" class="input" type="tel" inputmode="numeric" placeholder="01012345678" />
        </div>
        <button type="button" class="btn-primary" id="rec-request-btn">인증번호 요청</button>

        ${this.state.recoveryChallengeId ? `
          <div style="margin-top:var(--sp-4);padding-top:var(--sp-3);border-top:1px solid var(--c-border);">
            <p class="class-meta" style="color:var(--c-sage);font-weight:700;">${escapeHtml(this.state.recoveryMsg)}</p>
            <div class="field">
              <label for="rec-otp">인증번호 6자리</label>
              <input id="rec-otp" class="input" type="text" inputmode="numeric" maxlength="6" placeholder="123456" />
            </div>
            <button type="button" class="btn-primary" id="rec-verify-btn">인증 확인 및 링크 재발급</button>
          </div>
        ` : ''}
      </section>

      <section class="c-card-soft">
        <strong style="font-size:0.88rem;">💡 테스트용 시드 예약 정보 (복구 테스트용)</strong>
        <p class="class-meta" style="margin:4px 0 8px;">아래 예약번호와 연락처로 복구 인증(OTP: 123456)을 바로 테스트할 수 있습니다.</p>
        ${demoBookings.map((b) => {
          const p = store.db.bookingPrivate[b.id];
          return `<div class="kv-row"><span>${escapeHtml(b.publicNumber)} (${escapeHtml(p?.name || '')})</span><span class="kv-val">${escapeHtml(p?.phone || '')}</span></div>`;
        }).join('')}
      </section>
    `;
  }

  _renderC06() {
    const studio = store.getStudio();
    return `
      <section class="c-card">
        <h1 class="c-section-title">${escapeHtml(studio.name)} 안내</h1>
        <div class="kv-row"><span class="kv-label">주소</span><span class="kv-val">${escapeHtml(studio.address)}</span></div>
        <div class="kv-row"><span class="kv-label">연락처</span><span class="kv-val">${escapeHtml(studio.contact)}</span></div>
        <div class="kv-row"><span class="kv-label">인스타그램</span><span class="kv-val">${escapeHtml(studio.instagram)}</span></div>
        <div class="kv-row"><span class="kv-label">주차 안내</span><span class="kv-val">${escapeHtml(studio.parking)}</span></div>
        <div style="display:flex;gap:8px;margin-top:var(--sp-3);">
          <a class="btn-secondary" style="flex:1;text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center;" target="_blank" rel="noopener noreferrer" href="https://map.naver.com/v5/search/${encodeURIComponent(studio.address)}">네이버 지도</a>
          <a class="btn-secondary" style="flex:1;text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center;" target="_blank" rel="noopener noreferrer" href="https://map.kakao.com/link/search/${encodeURIComponent(studio.address)}">카카오맵</a>
        </div>
      </section>
      <section class="c-card">
        <h2 class="c-section-title">자주 묻는 질문 (FAQ)</h2>
        ${(studio.settings.faq || []).map((item) => `
          <div style="padding:var(--sp-2) 0;border-bottom:1px solid var(--c-surface-soft);">
            <strong style="display:block;font-size:0.94rem;margin-bottom:4px;">Q. ${escapeHtml(item.q)}</strong>
            <p class="class-meta" style="margin:0;">A. ${escapeHtml(item.a)}</p>
          </div>
        `).join('')}
      </section>
    `;
  }

  _bindEvents() {
    this.root.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.screen = btn.dataset.nav;
        this.state.c04Panel = null;
        this.render();
      });
    });

    // C01 events
    const introBtn = this.root.querySelector('#toggle-intro-btn');
    if (introBtn) {
      introBtn.addEventListener('click', () => {
        this.state.introOpen = !this.state.introOpen;
        this.render();
      });
    }
    this.root.querySelectorAll('[data-class-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.selectedClassId = btn.dataset.classId;
        this.state.selectedSlotId = null;
        this.render();
      });
    });
    const pplMinus = this.root.querySelector('#ppl-minus');
    const pplPlus = this.root.querySelector('#ppl-plus');
    if (pplMinus) {
      pplMinus.addEventListener('click', () => {
        this.state.people -= 1;
        this.state.selectedSlotId = null;
        this.render();
      });
    }
    if (pplPlus) {
      pplPlus.addEventListener('click', () => {
        this.state.people += 1;
        this.state.selectedSlotId = null;
        this.render();
      });
    }
    const pickNext = this.root.querySelector('#pick-next-slot');
    if (pickNext) {
      pickNext.addEventListener('click', () => {
        const dStr = pickNext.dataset.date;
        const [y, m] = dStr.split('-').map(Number);
        this.state.calYear = y;
        this.state.calMonth = m;
        this.state.selectedDate = dStr;
        this.state.selectedSlotId = pickNext.dataset.slot;
        this.render();
      });
    }
    const calPrev = this.root.querySelector('#cal-prev');
    const calNext = this.root.querySelector('#cal-next');
    if (calPrev) {
      calPrev.addEventListener('click', () => {
        this.state.calMonth -= 1;
        if (this.state.calMonth < 1) {
          this.state.calMonth = 12;
          this.state.calYear -= 1;
        }
        this.render();
      });
    }
    if (calNext) {
      calNext.addEventListener('click', () => {
        this.state.calMonth += 1;
        if (this.state.calMonth > 12) {
          this.state.calMonth = 1;
          this.state.calYear += 1;
        }
        this.render();
      });
    }
    this.root.querySelectorAll('[data-date]').forEach((btn) => {
      if (btn.id === 'pick-next-slot') return;
      btn.addEventListener('click', () => {
        this.state.selectedDate = btn.dataset.date;
        this.state.selectedSlotId = null;
        this.render();
      });
    });
    this.root.querySelectorAll('[data-slot-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.selectedSlotId = btn.dataset.slotId;
        this.render();
      });
    });
    const goC02 = this.root.querySelector('#go-c02-btn');
    if (goC02) {
      goC02.addEventListener('click', () => {
        this.state.idempotencyKey = generateTokenHex(8);
        this.state.screen = 'C02';
        this.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // C02 events (preserve form values on every input for T51)
    const backC01 = this.root.querySelector('#back-to-c01');
    if (backC01) {
      backC01.addEventListener('click', () => {
        this.state.screen = 'C01';
        this.render();
      });
    }
    const c02Form = this.root.querySelector('#c02-form');
    if (c02Form) {
      const syncForm = () => {
        this.state.form.name = c02Form.querySelector('#f-name')?.value || '';
        this.state.form.phone = c02Form.querySelector('#f-phone')?.value || '';
        this.state.form.note = c02Form.querySelector('#f-note')?.value || '';
        this.state.form.agreePolicy = Boolean(c02Form.querySelector('#f-agree-policy')?.checked);
        this.state.form.agreePrivacy = Boolean(c02Form.querySelector('#f-agree-privacy')?.checked);
        const fb = c02Form.querySelector('#f-fallback');
        if (fb) this.state.form.fallbackConsent = fb.checked;
      };
      c02Form.addEventListener('input', syncForm);
      c02Form.querySelectorAll('input[name="notiChannel"]').forEach((r) => {
        r.addEventListener('change', () => {
          syncForm();
          this.state.form.notificationChannel = r.value;
          this.render();
        });
      });
      c02Form.querySelectorAll('input[name="payMethod"]').forEach((r) => {
        r.addEventListener('change', () => {
          syncForm();
          this.state.form.paymentMethod = r.value;
          this.render();
        });
      });
      c02Form.addEventListener('submit', (e) => {
        e.preventDefault();
        syncForm();
        const errors = {};
        if (!this.state.form.name.trim()) errors.name = '이름을 입력해 주세요.';
        const digits = this.state.form.phone.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 11) errors.phone = '올바른 휴대폰 번호(10~11자리)를 입력해 주세요.';
        if (!this.state.form.agreePolicy || !this.state.form.agreePrivacy) errors.consent = '필수 약관 및 개인정보 동의가 필요합니다.';
        this.state.formErrors = errors;
        if (Object.keys(errors).length > 0) {
          this.render();
          return;
        }
        const policy = store.getCurrentPolicy();
        this.state.submitting = true;
        this.render();

        const res = store.createBooking(
          {
            slotId: this.state.selectedSlotId,
            people: this.state.people,
            name: this.state.form.name,
            phone: this.state.form.phone,
            note: this.state.form.note,
            paymentMethod: this.state.form.paymentMethod,
            notificationChannel: this.state.form.notificationChannel,
            fallbackConsent: this.state.form.fallbackConsent,
            policyVersion: policy.version,
            privacyVersion: policy.privacyVersion
          },
          this.state.idempotencyKey
        );

        this.state.submitting = false;
        if (!res.ok) {
          showToast(res.error.message, 'error');
          this.render();
          return;
        }
        this.state.activeBookingId = res.data.bookingId;
        this.state.activeToken = res.data.token;
        this.state.screen = 'C03';
        if (this.state.form.paymentMethod === 'PG') {
          this.state.pgModalOpen = true;
          this.state.pgStep = 'READY';
        }
        showToast('예약이 접수되었습니다.', 'success');
        this.render();
      });
    }

    // C03 events
    this.root.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await copyToClipboard(btn.dataset.copy);
        showToast('클립보드에 복사되었습니다.', 'success');
      });
    });
    const reportBtn = this.root.querySelector('#report-transfer-btn');
    if (reportBtn) {
      reportBtn.addEventListener('click', () => {
        const dep = this.root.querySelector('#f-depositor')?.value || '';
        const res = store.reportTransfer(this.state.activeBookingId, this.state.activeToken, dep);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast(res.data.message, 'success');
        this.render();
      });
    }
    const openPgBtn = this.root.querySelector('#open-pg-modal-btn');
    if (openPgBtn) {
      openPgBtn.addEventListener('click', () => {
        this.state.pgModalOpen = true;
        this.state.pgStep = 'READY';
        this.render();
      });
    }
    const closePgBtn = this.root.querySelector('#close-pg-modal');
    if (closePgBtn) {
      closePgBtn.addEventListener('click', () => {
        this.state.pgModalOpen = false;
        this.render();
      });
    }
    this.root.querySelectorAll('[data-pg-outcome]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const outcome = btn.dataset.pgOutcome;
        this.state.pgStep = 'VERIFYING';
        this.render();
        setTimeout(() => {
          const res = store.confirmPgPayment(this.state.activeBookingId, this.state.activeToken, outcome);
          this.state.pgModalOpen = false;
          this.state.pgStep = 'READY';
          if (!res.ok) showToast(res.error.message, 'error');
          else showToast('결제 검증 완료! 예약이 확정되었습니다.', 'success');
          this.render();
        }, 650);
      });
    });
    const goC04 = this.root.querySelector('#go-c04-btn');
    if (goC04) {
      goC04.addEventListener('click', () => {
        this.state.screen = 'C04';
        this.render();
      });
    }

    // C04 events
    const goC03Pay = this.root.querySelector('#go-c03-pay');
    if (goC03Pay) {
      goC03Pay.addEventListener('click', () => {
        this.state.screen = 'C03';
        this.render();
      });
    }
    const addIcs = this.root.querySelector('#add-ics-btn');
    if (addIcs) {
      addIcs.addEventListener('click', () => {
        const res = store.getBookingByToken(this.state.activeBookingId, this.state.activeToken);
        if (res.ok) downloadIcs(res.data.booking, store.getStudio());
      });
    }
    const saveChBtn = this.root.querySelector('#save-channel-btn');
    if (saveChBtn) {
      saveChBtn.addEventListener('click', () => {
        const ch = this.root.querySelector('#c04-channel-sel')?.value;
        const res = store.updateNotificationChannel(this.state.activeBookingId, this.state.activeToken, ch);
        if (res.ok) showToast('알림 수신 채널이 변경되었습니다.', 'success');
        this.render();
      });
    }
    const togChange = this.root.querySelector('#toggle-change-panel');
    const togCancel = this.root.querySelector('#toggle-cancel-panel');
    if (togChange) {
      togChange.addEventListener('click', () => {
        this.state.c04Panel = this.state.c04Panel === 'CHANGE' ? null : 'CHANGE';
        this.render();
      });
    }
    if (togCancel) {
      togCancel.addEventListener('click', () => {
        this.state.c04Panel = this.state.c04Panel === 'CANCEL' ? null : 'CANCEL';
        this.render();
      });
    }
    const confirmChange = this.root.querySelector('#confirm-change-btn');
    if (confirmChange) {
      confirmChange.addEventListener('click', () => {
        const newSlotId = this.root.querySelector('#chg-slot-sel')?.value;
        const newPpl = this.root.querySelector('#chg-ppl-inp')?.value;
        const res = store.changeBooking(this.state.activeBookingId, this.state.activeToken, newSlotId, newPpl);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast(res.data.message, 'success');
        this.state.c04Panel = null;
        this.render();
      });
    }
    const confirmCancel = this.root.querySelector('#confirm-cancel-btn');
    if (confirmCancel) {
      confirmCancel.addEventListener('click', () => {
        const reason = this.root.querySelector('#cancel-reason-inp')?.value || '고객 요청 취소';
        const res = store.cancelBooking(this.state.activeBookingId, this.state.activeToken, reason);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('예약이 취소되었습니다.', 'success');
        this.state.c04Panel = null;
        this.render();
      });
    }

    // C05 events
    const recReq = this.root.querySelector('#rec-request-btn');
    if (recReq) {
      recReq.addEventListener('click', () => {
        const pub = this.root.querySelector('#rec-pubnum')?.value;
        const ph = this.root.querySelector('#rec-phone')?.value;
        const res = store.requestRecovery(pub, ph);
        this.state.recoveryChallengeId = res.data.challengeId;
        this.state.recoveryMsg = res.data.message;
        this.render();
      });
    }
    const recVer = this.root.querySelector('#rec-verify-btn');
    if (recVer) {
      recVer.addEventListener('click', () => {
        const otp = this.root.querySelector('#rec-otp')?.value;
        const res = store.verifyRecovery(this.state.recoveryChallengeId, otp);
        if (!res.ok) {
          showToast(res.error.message, 'error');
          return;
        }
        this.state.activeBookingId = res.data.bookingId;
        this.state.activeToken = res.data.token;
        this.state.recoveryChallengeId = null;
        this.state.screen = 'C04';
        showToast('새 비밀 링크가 발급되었습니다 (기존 링크 폐기).', 'success');
        this.render();
      });
    }
  }
}
