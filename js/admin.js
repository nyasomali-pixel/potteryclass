// Admin SaaS Console A01 ~ A07 (PRD §09, §24)
import { store } from './store.js';
import { initFirebaseAuth, signInWithGoogle, signOutGoogle } from './firebase-auth.js';
import {
  escapeHtml,
  formatKRW,
  toSeoulDateStr,
  toSeoulTimeStr,
  formatSeoulDateTime,
  formatPhone,
  maskPhone,
  downloadCsv,
  showToast,
  BOOKING_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  WORK_STAGE_LABEL
} from './utils.js';

export class AdminApp {
  constructor(rootEl) {
    this.root = rootEl;
    const todayStr = toSeoulDateStr(Date.now());
    const [y, m] = todayStr.split('-').map(Number);

    this.state = {
      menu: 'A02', // A02, A03, A04, A05, A06, A07
      calMode: 'WEEK', // MONTH, WEEK, DAY
      calYear: y,
      calMonth: m,
      calFocusDate: todayStr,
      selectedSlotId: null,
      selectedBookingId: null,
      manualModalSlotId: null,
      classModalId: null, // 'NEW' or classId
      bulkPreview: null,
      searchQuery: '',
      statusFilter: 'ALL',
      unmaskPhone: false
    };
  }

  render() {
    const admin = store.getAdminSession();
    if (!admin) {
      this.root.innerHTML = this._renderA01();
      this._bindA01();
      return;
    }

    const tasks = store.getTaskCenterSummary();
    const menus = [
      { id: 'A02', label: '운영 달력' },
      { id: 'A03', label: '예약 관리' },
      { id: 'A04', label: '결제 · 환불', badge: tasks.reconcileOpen + tasks.depositPending + tasks.refundPending },
      { id: 'A05', label: '클래스 · 일정' },
      { id: 'A06', label: '작품 관리' },
      { id: 'A07', label: '통계 · 설정' }
    ];

    let contentHtml = '';
    if (this.state.menu === 'A02') contentHtml = this._renderA02();
    else if (this.state.menu === 'A03') contentHtml = this._renderA03();
    else if (this.state.menu === 'A04') contentHtml = this._renderA04();
    else if (this.state.menu === 'A05') contentHtml = this._renderA05();
    else if (this.state.menu === 'A06') contentHtml = this._renderA06();
    else if (this.state.menu === 'A07') contentHtml = this._renderA07();

    this.root.innerHTML = `
      <div class="admin-layout">
        <aside class="admin-sidebar no-print" aria-label="운영자 메뉴">
          <div style="padding:4px 10px 10px;border-bottom:1px solid rgba(255,255,255,0.12);margin-bottom:4px;">
            <div style="font-size:0.78rem;color:#94A3B8;">승인된 관리자</div>
            <div style="font-weight:700;font-size:0.95rem;color:#FFFFFF;">${escapeHtml(admin.name)} (${escapeHtml(admin.role)})</div>
          </div>
          ${menus.map((m) => `
            <button type="button" class="admin-nav-btn ${this.state.menu === m.id ? 'active' : ''}" data-amenu="${m.id}">
              <span>${m.label}</span>
              ${m.badge ? `<span class="badge badge-danger">${m.badge}</span>` : ''}
            </button>
          `).join('')}
          <div style="margin-top:auto;padding-top:12px;">
            <button type="button" class="admin-nav-btn" id="admin-logout-btn" style="color:#FCA5A5;">로그아웃</button>
          </div>
        </aside>

        <main class="admin-main">
          ${this._renderTaskCenter(tasks)}
          ${contentHtml}
        </main>
      </div>
      ${this.state.selectedSlotId ? this._renderSlotDrawer() : ''}
      ${this.state.selectedBookingId ? this._renderBookingDrawer() : ''}
      ${this.state.manualModalSlotId ? this._renderManualModal() : ''}
      ${this.state.classModalId ? this._renderClassModal() : ''}
    `;
    this._bindEvents();
  }

  _renderA01() {
    return `
      <div class="admin-login-wrap">
        <div class="admin-login-card">
          <h1 class="a-title" style="margin-bottom:8px;">운영자 콘솔 로그인 (A01)</h1>
          <p style="font-size:0.88rem;color:var(--a-text-muted);margin:0 0 var(--sp-4);">
            승인된 Google 계정만 공방 운영 콘솔에 접근할 수 있습니다.
          </p>
          <div style="display:grid;gap:10px;">
            <button type="button" class="a-btn a-btn-primary" id="real-google-login-btn">🔐 실제 Google 아이디로 로그인</button>
            <div style="border-top:1px solid var(--a-border);margin:6px 0;padding-top:10px;font-size:0.78rem;color:var(--a-text-muted);">
              ▼ 테스트/시뮬레이션용 계정 (Firebase 설정 전에도 테스트 가능)
            </div>
            <button type="button" class="a-btn" data-login-uid="uid-owner-01">테스트: 김도예 대표 (OWNER)</button>
            <button type="button" class="a-btn" data-login-uid="uid-staff-02">테스트: 이물레 강사 (MANAGER)</button>
            <button type="button" class="a-btn a-btn-danger" data-login-uid="uid-unapproved">미승인 계정 차단 테스트 (T15)</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderTaskCenter(t) {
    return `
      <section class="task-center no-print" aria-label="업무 센터">
        <strong style="font-size:0.9rem;color:var(--a-navy);">업무 센터 (우선순위)</strong>
        <div class="task-pills">
          <button type="button" class="task-pill ${t.reconcileOpen > 0 ? 'urgent' : ''}" data-jump="A04">결제 대사 ${t.reconcileOpen}</button>
          <button type="button" class="task-pill ${t.depositPending > 0 ? 'warn' : ''}" data-jump="A04">입금 확인 ${t.depositPending}</button>
          <button type="button" class="task-pill ${t.refundPending > 0 ? 'warn' : ''}" data-jump="A04">환불 대기 ${t.refundPending}</button>
          <button type="button" class="task-pill" data-jump="A03">변경 요청 ${t.changeRequested}</button>
          <button type="button" class="task-pill ${t.notiFailed > 0 ? 'urgent' : ''}" data-jump="A07">알림 실패 ${t.notiFailed}</button>
        </div>
      </section>
    `;
  }

  _renderA02() {
    const { calMode, calYear, calMonth, calFocusDate } = this.state;
    const slots = store.db.slots.filter((s) => s.studioId === store.db.studioId);
    const classes = store.db.classes;

    let datesToRender = [];
    if (calMode === 'DAY') {
      datesToRender = [calFocusDate];
    } else if (calMode === 'WEEK') {
      const base = new Date(`${calFocusDate}T12:00:00+09:00`);
      const wd = base.getUTCDay();
      for (let i = 0; i < 7; i++) {
        const d = new Date(base.getTime() + (i - wd) * 86400000);
        datesToRender.push(toSeoulDateStr(d));
      }
    } else {
      const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0, 3, 0, 0)).getUTCDate();
      for (let d = 1; d <= daysInMonth; d++) {
        datesToRender.push(`${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
    }

    return `
      <section class="a-card">
        <div class="a-header-row">
          <h1 class="a-title">운영 달력 (A02)</h1>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="a-btn ${calMode === 'MONTH' ? 'a-btn-primary' : ''}" data-calmode="MONTH">월간</button>
            <button type="button" class="a-btn ${calMode === 'WEEK' ? 'a-btn-primary' : ''}" data-calmode="WEEK">주간</button>
            <button type="button" class="a-btn ${calMode === 'DAY' ? 'a-btn-primary' : ''}" data-calmode="DAY">일간</button>
            <input type="date" id="a-cal-focus" class="a-input" value="${calFocusDate}" />
          </div>
        </div>

        <div style="overflow-x:auto;">
          <div class="a-cal-grid" style="grid-template-columns:repeat(${calMode === 'DAY' ? 1 : 7}, minmax(120px, 1fr));">
            ${datesToRender.map((dStr) => {
              const daySlots = slots.filter((s) => toSeoulDateStr(s.startAt) === dStr).sort((a, b) => a.startAt - b.startAt);
              const isClosed = store.db.closures.some((c) => dStr === toSeoulDateStr(c.startAt));
              return `
                <div class="a-cal-cell ${isClosed ? 'closed' : ''}">
                  <div class="a-cal-date">
                    <span>${dStr.slice(5)}</span>
                    ${isClosed ? '<span class="badge badge-neutral">휴무</span>' : ''}
                  </div>
                  ${daySlots.map((s) => {
                    const cls = classes.find((c) => c.id === s.classId);
                    const used = s.heldCount + s.confirmedCount;
                    const isFull = used >= s.capacity || (s.bookingType === 'PRIVATE' && used > 0);
                    return `
                      <button type="button" class="a-slot-pill ${s.status === 'CLOSED' ? 'closed' : isFull ? 'full' : ''}" data-open-slot="${s.id}">
                        <span>${toSeoulTimeStr(s.startAt)} ${escapeHtml((cls?.title || '').slice(0, 6))}</span>
                        <span>${used}/${s.capacity}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </section>
    `;
  }

  _renderA03() {
    const q = this.state.searchQuery.trim().toLowerCase();
    const stFilter = this.state.statusFilter;
    const rows = store.db.bookings.filter((b) => {
      if (stFilter !== 'ALL' && b.status !== stFilter) return false;
      if (!q) return true;
      const priv = store.db.bookingPrivate[b.id] || {};
      return (
        b.publicNumber.toLowerCase().includes(q) ||
        b.classTitle.toLowerCase().includes(q) ||
        (priv.name || '').toLowerCase().includes(q) ||
        (priv.phone || '').includes(q) ||
        (priv.depositor || '').toLowerCase().includes(q)
      );
    });

    const firstOpenSlot = store.db.slots.find((s) => s.status === 'OPEN' && s.startAt > Date.now());

    return `
      <section class="a-card">
        <div class="a-header-row">
          <h1 class="a-title">예약 관리 (A03)</h1>
          <div style="display:flex;gap:8px;">
            <button type="button" class="a-btn" id="toggle-mask-btn">${this.state.unmaskPhone ? '연락처 마스킹' : '연락처 전체 보기'}</button>
            ${firstOpenSlot ? `<button type="button" class="a-btn a-btn-primary" data-manual-slot="${firstOpenSlot.id}">+ 수동 예약 등록</button>` : ''}
          </div>
        </div>

        <div class="a-toolbar">
          <input id="a-bk-search" class="a-input" style="flex:1;min-width:220px;" type="search" placeholder="예약번호, 이름, 연락처, 입금자, 클래스 검색" value="${escapeHtml(this.state.searchQuery)}" />
          <select id="a-bk-status" class="a-select">
            <option value="ALL" ${stFilter === 'ALL' ? 'selected' : ''}>전체 상태</option>
            <option value="HELD" ${stFilter === 'HELD' ? 'selected' : ''}>입금/결제 대기</option>
            <option value="CONFIRMED" ${stFilter === 'CONFIRMED' ? 'selected' : ''}>예약 확정</option>
            <option value="ATTENDED" ${stFilter === 'ATTENDED' ? 'selected' : ''}>방문 완료</option>
            <option value="NO_SHOW" ${stFilter === 'NO_SHOW' ? 'selected' : ''}>노쇼</option>
            <option value="CANCELLED" ${stFilter === 'CANCELLED' ? 'selected' : ''}>취소됨</option>
            <option value="EXPIRED" ${stFilter === 'EXPIRED' ? 'selected' : ''}>기한 만료</option>
          </select>
        </div>

        <div class="table-wrap">
          <table class="a-table">
            <thead>
              <tr>
                <th>예약번호</th>
                <th>일시</th>
                <th>클래스</th>
                <th>예약자</th>
                <th>인원</th>
                <th>금액</th>
                <th>예약 상태</th>
                <th>결제 상태</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              ${rows.slice(0, 30).map((b) => {
                const priv = store.db.bookingPrivate[b.id] || {};
                const bBadge = BOOKING_STATUS_LABEL[b.status] || { text: b.status, cls: 'badge-neutral' };
                const pBadge = PAYMENT_STATUS_LABEL[b.paymentStatus] || { text: b.paymentStatus, cls: 'badge-neutral' };
                return `
                  <tr>
                    <td><strong>${escapeHtml(b.publicNumber)}</strong></td>
                    <td>${formatSeoulDateTime(b.startAt)}</td>
                    <td>${escapeHtml(b.classTitle)}</td>
                    <td>${escapeHtml(priv.name || '-')} <span style="color:var(--a-text-muted);font-size:0.78rem;">${this.state.unmaskPhone ? formatPhone(priv.phone) : maskPhone(priv.phone)}</span></td>
                    <td>${b.people}명</td>
                    <td>${formatKRW(b.total)}</td>
                    <td><span class="badge ${bBadge.cls}">${bBadge.text}</span></td>
                    <td><span class="badge ${pBadge.cls}">${pBadge.text}</span></td>
                    <td><button type="button" class="a-btn a-btn-sm" data-open-booking="${b.id}">상세</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  _renderA04() {
    const depositQueue = store.db.bookings.filter((b) => b.paymentMethod === 'BANK_TRANSFER' && ['UNPAID', 'REPORTED'].includes(b.paymentStatus) && ['HELD', 'EXPIRED'].includes(b.status));
    const recons = store.db.reconciliation.filter((r) => r.status === 'OPEN');
    const refunds = store.db.refunds;

    return `
      <section class="a-card">
        <h1 class="a-title" style="margin-bottom:var(--sp-3);">결제 대사 큐 (A04)</h1>
        ${recons.length === 0 ? '<p style="color:var(--a-text-muted);font-size:0.88rem;">미해결 대사 항목이 없습니다.</p>' : `
          <div class="table-wrap">
            <table class="a-table">
              <thead><tr><th>사유</th><th>예약 ID</th><th>상세</th><th>발생 시각</th><th>처리</th></tr></thead>
              <tbody>
                ${recons.map((r) => `
                  <tr>
                    <td><span class="badge badge-danger">${escapeHtml(r.reason)}</span></td>
                    <td>${escapeHtml(r.bookingId)}</td>
                    <td>${escapeHtml(r.detail || '-')}</td>
                    <td>${formatSeoulDateTime(r.createdAt)}</td>
                    <td><button type="button" class="a-btn a-btn-sm a-btn-primary" data-resolve-recon="${r.id}">대사 완료</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <section class="a-card">
        <h2 class="a-title" style="margin-bottom:var(--sp-3);">계좌이체 입금 확인 대기</h2>
        ${depositQueue.length === 0 ? '<p style="color:var(--a-text-muted);font-size:0.88rem;">입금 확인 대기 건이 없습니다.</p>' : `
          <div class="table-wrap">
            <table class="a-table">
              <thead><tr><th>예약번호</th><th>예약자/입금자</th><th>청구액</th><th>상태</th><th>은행 참조번호 · 실입금액 확인</th></tr></thead>
              <tbody>
                ${depositQueue.map((b) => {
                  const priv = store.db.bookingPrivate[b.id] || {};
                  return `
                    <tr>
                      <td><strong>${escapeHtml(b.publicNumber)}</strong></td>
                      <td>${escapeHtml(priv.name)} / 입금자: ${escapeHtml(priv.depositor || '-')}</td>
                      <td><strong>${formatKRW(b.total)}</strong></td>
                      <td><span class="badge ${(PAYMENT_STATUS_LABEL[b.paymentStatus] || {}).cls}">${(PAYMENT_STATUS_LABEL[b.paymentStatus] || {}).text}</span></td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <input type="text" class="a-input" style="width:120px;" id="ref-${b.id}" placeholder="은행거래번호" value="KB-${b.publicNumber.slice(-3)}" />
                          <input type="number" class="a-input" style="width:110px;" id="amt-${b.id}" value="${b.total}" />
                          <button type="button" class="a-btn a-btn-sm a-btn-primary" data-verify-deposit="${b.id}">입금 확인</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <section class="a-card">
        <h2 class="a-title" style="margin-bottom:var(--sp-3);">환불 관리</h2>
        ${refunds.length === 0 ? '<p style="color:var(--a-text-muted);font-size:0.88rem;">환불 내역이 없습니다.</p>' : `
          <div class="table-wrap">
            <table class="a-table">
              <thead><tr><th>환불 ID</th><th>예약 ID</th><th>환불액</th><th>사유</th><th>상태</th><th>처리</th></tr></thead>
              <tbody>
                ${refunds.map((r) => `
                  <tr>
                    <td>${escapeHtml(r.id)}</td>
                    <td>${escapeHtml(r.bookingId)}</td>
                    <td><strong>${formatKRW(r.amount)}</strong></td>
                    <td>${escapeHtml(r.reason)}</td>
                    <td><span class="badge ${r.status === 'COMPLETED' ? 'badge-success' : r.status === 'FAILED' ? 'badge-danger' : 'badge-warn'}">${r.status}</span></td>
                    <td>
                      ${r.status !== 'COMPLETED' ? `
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="a-btn a-btn-sm a-btn-primary" data-refund-ok="${r.id}">환불 완료 처리</button>
                          <button type="button" class="a-btn a-btn-sm a-btn-danger" data-refund-fail="${r.id}">실패 시뮬(T12)</button>
                        </div>
                      ` : formatSeoulDateTime(r.completedAt)}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;
  }

  _renderA05() {
    const classes = store.db.classes;
    const todayStr = toSeoulDateStr(Date.now());
    return `
      <section class="a-card">
        <div class="a-header-row">
          <h1 class="a-title">클래스 관리 (A05)</h1>
          <button type="button" class="a-btn a-btn-primary" id="new-class-btn">+ 새 클래스 추가</button>
        </div>
        <div class="table-wrap">
          <table class="a-table">
            <thead><tr><th>클래스명</th><th>유형</th><th>가격</th><th>시간</th><th>인원</th><th>상태</th><th>수정</th></tr></thead>
            <tbody>
              ${classes.map((c) => `
                <tr>
                  <td><strong>${escapeHtml(c.title)}</strong></td>
                  <td>${c.bookingType === 'PRIVATE' ? '단독형' : '공유형'} / ${c.pricingType === 'PER_GROUP' ? '팀당' : '인당'}</td>
                  <td>${formatKRW(c.price)}</td>
                  <td>${c.durationMin}분</td>
                  <td>${c.minPeople}~${c.maxPeople}명</td>
                  <td><span class="badge ${c.active ? 'badge-success' : 'badge-neutral'}">${c.active ? '활성' : '비활성'}</span></td>
                  <td><button type="button" class="a-btn a-btn-sm" data-edit-class="${c.id}">편집</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>

      <section class="a-card">
        <h2 class="a-title" style="margin-bottom:var(--sp-3);">개별 일정 개설 (준비시간 30분 충돌 검증)</h2>
        <div class="a-toolbar">
          <select id="new-slot-cls" class="a-select">
            ${classes.map((c) => `<option value="${c.id}">${escapeHtml(c.title)}</option>`).join('')}
          </select>
          <input id="new-slot-date" class="a-input" type="date" value="${todayStr}" />
          <input id="new-slot-time" class="a-input" type="time" value="10:00" />
          <input id="new-slot-cap" class="a-input" type="number" min="1" max="20" value="6" style="width:80px;" />
          <button type="button" class="a-btn a-btn-primary" id="create-slot-btn">일정 개설</button>
        </div>
      </section>

      <section class="a-card">
        <h2 class="a-title" style="margin-bottom:var(--sp-3);">반복 일정 일괄 개설 (Dry-run 미리보기) & 휴무 등록</h2>
        <div class="a-toolbar">
          <input id="bulk-start-date" class="a-input" type="date" value="${todayStr}" />
          <input id="bulk-days" class="a-input" type="number" min="1" max="60" value="14" style="width:85px;" />
          <button type="button" class="a-btn" id="bulk-preview-btn">영향 미리보기</button>
          <button type="button" class="a-btn a-btn-primary" id="bulk-apply-btn">일괄 개설 적용</button>
        </div>
        ${this.state.bulkPreview ? `
          <div style="font-size:0.86rem;background:var(--a-bg);padding:var(--sp-3);border-radius:var(--r-sm);margin-bottom:var(--sp-3);">
            생성 예정: <strong>${this.state.bulkPreview.willCreate.length}건</strong> · 중복/충돌 제외: <strong>${this.state.bulkPreview.skippedConflict.length}건</strong>
          </div>
        ` : ''}

        <div class="a-toolbar" style="margin-top:var(--sp-3);padding-top:var(--sp-3);border-top:1px solid var(--a-border);">
          <input id="closure-date" class="a-input" type="date" value="${todayStr}" />
          <input id="closure-reason" class="a-input" type="text" placeholder="휴무 사유 (예: 가마 소성 및 정비)" />
          <button type="button" class="a-btn a-btn-danger" id="add-closure-btn">휴무일 등록 (기존 예약 유지)</button>
        </div>
      </section>
    `;
  }

  _renderA06() {
    const works = store.db.works;
    return `
      <section class="a-card">
        <h1 class="a-title" style="margin-bottom:var(--sp-3);">작품 제작 및 수령 관리 (A06)</h1>
        <div class="table-wrap">
          <table class="a-table">
            <thead><tr><th>예약번호</th><th>고객명</th><th>클래스</th><th>현재 단계</th><th>예상 완성일</th><th>상태 변경</th></tr></thead>
            <tbody>
              ${works.length === 0 ? '<tr><td colspan="6">등록된 작품이 없습니다. 방문 완료 처리 시 자동 생성됩니다.</td></tr>' : works.map((w) => {
                const st = WORK_STAGE_LABEL[w.stage] || { text: w.stage, cls: 'badge-neutral' };
                return `
                  <tr>
                    <td><strong>${escapeHtml(w.publicNumber)}</strong></td>
                    <td>${escapeHtml(w.customerName)}</td>
                    <td>${escapeHtml(w.classTitle)}</td>
                    <td><span class="badge ${st.cls}">${st.text}</span></td>
                    <td><input type="date" class="a-input" id="wexp-${w.id}" value="${escapeHtml(w.expectedAt || '')}" /></td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="a-btn a-btn-sm ${w.stage === 'READY' ? 'a-btn-primary' : ''}" data-work-stage="${w.id}:READY">완성(알림발송)</button>
                        <button type="button" class="a-btn a-btn-sm" data-work-stage="${w.id}:COLLECTED">수령 완료</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  _renderA07() {
    const studio = store.getStudio();
    const paidPayments = store.db.payments.filter((p) => p.status === 'PAID');
    const actualCollected = paidPayments.reduce((s, p) => s + p.amount, 0);
    const completedRefunds = store.db.refunds.filter((r) => r.status === 'COMPLETED').reduce((s, r) => s + r.amount, 0);
    const netCollected = actualCollected - completedRefunds;
    const pgGross = paidPayments.filter((p) => p.method === 'PG').reduce((s, p) => s + p.amount, 0);
    const estPgFee = Math.round(pgGross * 0.03);
    const expectedHeld = store.db.bookings.filter((b) => b.status === 'HELD').reduce((s, b) => s + b.total, 0);

    return `
      <div class="kpi-grid no-print">
        <div class="kpi-card"><div class="kpi-label">실제 수납액 (검증 완료)</div><div class="kpi-val">${formatKRW(actualCollected)}</div></div>
        <div class="kpi-card"><div class="kpi-label">순수납액 (환불 차감)</div><div class="kpi-val">${formatKRW(netCollected)}</div></div>
        <div class="kpi-card"><div class="kpi-label">PG 추정 수수료 (3% 예시)</div><div class="kpi-val">${formatKRW(estPgFee)}</div></div>
        <div class="kpi-card"><div class="kpi-label">미결제 예상 예약액</div><div class="kpi-val">${formatKRW(expectedHeld)}</div></div>
      </div>

      <section class="a-card no-print">
        <div class="a-header-row">
          <h1 class="a-title">내보내기 · 인쇄 · 설정 (A07)</h1>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="a-btn a-btn-primary" id="export-csv-btn">CSV 다운로드 (UTF-8 BOM)</button>
            <button type="button" class="a-btn" id="print-roster-btn">오늘/전체 명단 A4 인쇄</button>
            <button type="button" class="a-btn a-btn-danger" id="reset-demo-btn">데모 데이터 초기화</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:var(--sp-3);">
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:4px;">공방명</label>
            <input id="set-studio-name" class="a-input" style="width:100%;" value="${escapeHtml(studio.name)}" />
          </div>
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:4px;">입금 계좌번호</label>
            <input id="set-bank-acc" class="a-input" style="width:100%;" value="${escapeHtml(studio.accountNumber)}" />
          </div>
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:4px;">예금주</label>
            <input id="set-bank-holder" class="a-input" style="width:100%;" value="${escapeHtml(studio.accountHolder)}" />
          </div>
        </div>
        <button type="button" class="a-btn a-btn-primary" style="margin-top:12px;" id="save-settings-btn">공방 설정 저장</button>
      </section>

      <section class="a-card">
        <h2 class="a-title" style="margin-bottom:var(--sp-2);">감사 로그 (최근 20건 · PII 최소화)</h2>
        <div class="table-wrap">
          <table class="a-table">
            <thead><tr><th>시각</th><th>수행자</th><th>행위</th><th>대상</th><th>요약</th></tr></thead>
            <tbody>
              ${store.db.auditLogs.slice(0, 20).map((a) => `
                <tr>
                  <td>${formatSeoulDateTime(a.timestamp)}</td>
                  <td>${escapeHtml(a.actorId)}</td>
                  <td><strong>${escapeHtml(a.action)}</strong></td>
                  <td>${escapeHtml(a.targetId)}</td>
                  <td style="font-size:0.78rem;color:var(--a-text-muted);">${escapeHtml(JSON.stringify(a.summary || {}))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  _renderSlotDrawer() {
    const slot = store.db.slots.find((s) => s.id === this.state.selectedSlotId);
    if (!slot) return '';
    const cls = store.db.classes.find((c) => c.id === slot.classId);
    const bookings = store.db.bookings.filter((b) => b.slotId === slot.id);
    return `
      <div class="drawer-backdrop" id="drawer-close-bg">
        <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="슬롯 상세">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2 class="a-title">${escapeHtml(cls?.title || '')}</h2>
            <button type="button" class="a-btn a-btn-sm" id="close-slot-drawer">닫기</button>
          </div>
          <div style="font-size:0.9rem;">
            <div>일시: <strong>${formatSeoulDateTime(slot.startAt)} ~ ${toSeoulTimeStr(slot.endAt)}</strong></div>
            <div>정원 현황: 확정 ${slot.confirmedCount}명 / 대기 ${slot.heldCount}명 / 총 정원 ${slot.capacity}명</div>
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <input type="number" id="slot-cap-inp" class="a-input" style="width:80px;" value="${slot.capacity}" min="1" />
            <button type="button" class="a-btn a-btn-sm" id="save-slot-cap">정원 변경</button>
            <button type="button" class="a-btn a-btn-sm ${slot.status === 'OPEN' ? 'a-btn-danger' : 'a-btn-primary'}" id="toggle-slot-status">
              ${slot.status === 'OPEN' ? '예약 닫기' : '예약 열기'}
            </button>
            <button type="button" class="a-btn a-btn-sm a-btn-primary" data-manual-slot="${slot.id}">+ 수동 예약</button>
          </div>

          <div>
            <h3 style="margin:0 0 8px;font-size:0.95rem;">예약자 명단 (${bookings.length}건)</h3>
            ${bookings.length === 0 ? '<p style="color:var(--a-text-muted);font-size:0.86rem;">예약이 없습니다.</p>' : bookings.map((b) => {
              const priv = store.db.bookingPrivate[b.id] || {};
              return `
                <div style="border:1px solid var(--a-border);border-radius:8px;padding:10px;margin-bottom:8px;font-size:0.86rem;">
                  <div style="display:flex;justify-content:space-between;">
                    <strong>${escapeHtml(priv.name)} (${b.people}명) · ${escapeHtml(b.publicNumber)}</strong>
                    <span class="badge ${(BOOKING_STATUS_LABEL[b.status] || {}).cls}">${(BOOKING_STATUS_LABEL[b.status] || {}).text}</span>
                  </div>
                  <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
                    ${b.status === 'CONFIRMED' ? `
                      <button type="button" class="a-btn a-btn-sm a-btn-primary" data-att="${b.id}:ATTENDED">방문 완료</button>
                      <button type="button" class="a-btn a-btn-sm a-btn-danger" data-att="${b.id}:NO_SHOW">노쇼</button>
                    ` : ''}
                    <button type="button" class="a-btn a-btn-sm" data-open-booking="${b.id}">예약 상세</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  _renderBookingDrawer() {
    const b = store.db.bookings.find((x) => x.id === this.state.selectedBookingId);
    if (!b) return '';
    const priv = store.db.bookingPrivate[b.id] || {};
    return `
      <div class="drawer-backdrop" id="bk-drawer-bg">
        <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="예약 상세">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h2 class="a-title">예약 ${escapeHtml(b.publicNumber)}</h2>
            <button type="button" class="a-btn a-btn-sm" id="close-bk-drawer">닫기</button>
          </div>
          <div class="kv-row"><span class="kv-label">클래스</span><span class="kv-val">${escapeHtml(b.classTitle)}</span></div>
          <div class="kv-row"><span class="kv-label">일시</span><span class="kv-val">${formatSeoulDateTime(b.startAt)}</span></div>
          <div class="kv-row"><span class="kv-label">예약자</span><span class="kv-val">${escapeHtml(priv.name)} (${formatPhone(priv.phone)})</span></div>
          <div class="kv-row"><span class="kv-label">인원 / 금액</span><span class="kv-val">${b.people}명 / ${formatKRW(b.total)}</span></div>
          <div class="kv-row"><span class="kv-label">요청사항</span><span class="kv-val">${escapeHtml(priv.note || '-')}</span></div>

          <div style="display:grid;gap:8px;margin-top:12px;">
            ${b.status === 'CONFIRMED' ? `
              <button type="button" class="a-btn a-btn-primary" data-att="${b.id}:ATTENDED">방문 완료 처리 (작품 생성)</button>
              <button type="button" class="a-btn" data-att="${b.id}:NO_SHOW">노쇼 처리</button>
            ` : ''}
            ${['HELD', 'CONFIRMED'].includes(b.status) ? `
              <button type="button" class="a-btn a-btn-danger" id="admin-cancel-bk" data-id="${b.id}">관리자 직권 취소 (100% 환불)</button>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  _renderManualModal() {
    const slot = store.db.slots.find((s) => s.id === this.state.manualModalSlotId);
    if (!slot) return '';
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 class="a-title" style="margin-bottom:8px;">수동 예약 등록 (DM/전화)</h2>
          <p style="font-size:0.84rem;color:var(--a-text-muted);margin:0 0 12px;">${formatSeoulDateTime(slot.startAt)} · 잔여 ${store.getRemainingSeats(slot)}석</p>
          <div class="field"><label>이름</label><input id="man-name" class="a-input" style="width:100%;" placeholder="홍길동" /></div>
          <div class="field"><label>연락처</label><input id="man-phone" class="a-input" style="width:100%;" placeholder="01012345678" /></div>
          <div class="field"><label>인원</label><input id="man-ppl" class="a-input" style="width:100%;" type="number" min="1" max="${slot.capacity}" value="1" /></div>
          <div class="field">
            <label>입금 상태</label>
            <select id="man-paid" class="a-select" style="width:100%;">
              <option value="PAID">전액 입금 확인됨 (즉시 확정)</option>
              <option value="UNPAID">입금 대기 (좌석 임시 확보)</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button type="button" class="a-btn" style="flex:1;" id="close-man-modal">취소</button>
            <button type="button" class="a-btn a-btn-primary" style="flex:1;" id="submit-man-modal">등록</button>
          </div>
        </div>
      </div>
    `;
  }

  _renderClassModal() {
    const cls = this.state.classModalId === 'NEW' ? null : store.db.classes.find((c) => c.id === this.state.classModalId);
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 class="a-title" style="margin-bottom:12px;">${cls ? '클래스 수정' : '새 클래스 추가'}</h2>
          <div class="field"><label>클래스명</label><input id="cls-title" class="a-input" style="width:100%;" value="${escapeHtml(cls?.title || '')}" /></div>
          <div class="field"><label>설명</label><input id="cls-desc" class="a-input" style="width:100%;" value="${escapeHtml(cls?.description || '')}" /></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="field"><label>가격(원)</label><input id="cls-price" type="number" class="a-input" style="width:100%;" value="${cls?.price ?? 50000}" /></div>
            <div class="field"><label>소요시간(분)</label><input id="cls-dur" type="number" class="a-input" style="width:100%;" value="${cls?.durationMin ?? 90}" /></div>
            <div class="field"><label>최소 인원</label><input id="cls-min" type="number" class="a-input" style="width:100%;" value="${cls?.minPeople ?? 1}" /></div>
            <div class="field"><label>최대 인원</label><input id="cls-max" type="number" class="a-input" style="width:100%;" value="${cls?.maxPeople ?? 6}" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="field">
              <label>예약 유형</label>
              <select id="cls-btype" class="a-select" style="width:100%;">
                <option value="SHARED" ${cls?.bookingType !== 'PRIVATE' ? 'selected' : ''}>공유형</option>
                <option value="PRIVATE" ${cls?.bookingType === 'PRIVATE' ? 'selected' : ''}>단독형</option>
              </select>
            </div>
            <div class="field">
              <label>가격 기준</label>
              <select id="cls-ptype" class="a-select" style="width:100%;">
                <option value="PER_PERSON" ${cls?.pricingType !== 'PER_GROUP' ? 'selected' : ''}>1인당</option>
                <option value="PER_GROUP" ${cls?.pricingType === 'PER_GROUP' ? 'selected' : ''}>팀당</option>
              </select>
            </div>
          </div>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <button type="button" class="a-btn" style="flex:1;" id="close-cls-modal">닫기</button>
            <button type="button" class="a-btn a-btn-primary" style="flex:1;" id="save-cls-modal">저장</button>
          </div>
        </div>
      </div>
    `;
  }

  _bindA01() {
    initFirebaseAuth();
    const realBtn = this.root.querySelector('#real-google-login-btn');
    if (realBtn) {
      realBtn.addEventListener('click', async () => {
        realBtn.disabled = true;
        realBtn.textContent = 'Google 로그인 창 여는 중...';
        const res = await signInWithGoogle();
        if (!res.ok) {
          showToast(res.error, 'error');
          realBtn.disabled = false;
          realBtn.textContent = '🔐 실제 Google 아이디로 로그인';
          return;
        }
        store.adminLoginWithGoogleUser(res.user);
        showToast(`${res.user.name}님(Google)으로 로그인되었습니다.`, 'success');
        this.render();
      });
    }
    this.root.querySelectorAll('[data-login-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.adminLogin(btn.dataset.loginUid);
        if (!res.ok) {
          showToast(res.error.message, 'error');
          return;
        }
        showToast(`${res.data.name}님으로 로그인되었습니다.`, 'success');
        this.render();
      });
    });
  }

  _bindEvents() {
    this.root.querySelectorAll('[data-amenu]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.menu = btn.dataset.amenu;
        this.render();
      });
    });
    this.root.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.menu = btn.dataset.jump;
        this.render();
      });
    });
    const logoutBtn = this.root.querySelector('#admin-logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await signOutGoogle();
        store.adminLogout();
        this.render();
      });
    }

    // A02
    this.root.querySelectorAll('[data-calmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.calMode = btn.dataset.calmode;
        this.render();
      });
    });
    const calFocus = this.root.querySelector('#a-cal-focus');
    if (calFocus) {
      calFocus.addEventListener('change', () => {
        this.state.calFocusDate = calFocus.value;
        const [y, m] = calFocus.value.split('-').map(Number);
        this.state.calYear = y;
        this.state.calMonth = m;
        this.render();
      });
    }
    this.root.querySelectorAll('[data-open-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.selectedSlotId = btn.dataset.openSlot;
        this.render();
      });
    });

    // A03
    const searchInp = this.root.querySelector('#a-bk-search');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        this.state.searchQuery = searchInp.value;
        this.render();
      });
    }
    const statusSel = this.root.querySelector('#a-bk-status');
    if (statusSel) {
      statusSel.addEventListener('change', () => {
        this.state.statusFilter = statusSel.value;
        this.render();
      });
    }
    const maskBtn = this.root.querySelector('#toggle-mask-btn');
    if (maskBtn) {
      maskBtn.addEventListener('click', () => {
        this.state.unmaskPhone = !this.state.unmaskPhone;
        this.render();
      });
    }
    this.root.querySelectorAll('[data-open-booking]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.selectedBookingId = btn.dataset.openBooking;
        this.render();
      });
    });

    // A04
    this.root.querySelectorAll('[data-verify-deposit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bId = btn.dataset.verifyDeposit;
        const ref = this.root.querySelector(`#ref-${bId}`)?.value;
        const amt = this.root.querySelector(`#amt-${bId}`)?.value;
        const res = store.verifyBankTransfer(bId, ref, amt);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('입금 확인 및 예약이 확정되었습니다.', 'success');
        this.render();
      });
    });
    this.root.querySelectorAll('[data-resolve-recon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.resolveReconciliation(btn.dataset.resolveRecon);
        showToast('대사 항목이 정리되었습니다.', 'success');
        this.render();
      });
    });
    this.root.querySelectorAll('[data-refund-ok]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.processRefund(btn.dataset.refundOk, false);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('환불 처리가 완료되었습니다.', 'success');
        this.render();
      });
    });
    this.root.querySelectorAll('[data-refund-fail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = store.processRefund(btn.dataset.refundFail, true);
        if (!res.ok) showToast(res.error.message, 'error');
        this.render();
      });
    });

    // A05
    const createSlotBtn = this.root.querySelector('#create-slot-btn');
    if (createSlotBtn) {
      createSlotBtn.addEventListener('click', () => {
        const res = store.createSingleSlot({
          classId: this.root.querySelector('#new-slot-cls').value,
          dateStr: this.root.querySelector('#new-slot-date').value,
          timeStr: this.root.querySelector('#new-slot-time').value,
          capacity: this.root.querySelector('#new-slot-cap').value
        });
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('새 일정이 개설되었습니다.', 'success');
        this.render();
      });
    }
    const bulkPrevBtn = this.root.querySelector('#bulk-preview-btn');
    if (bulkPrevBtn) {
      bulkPrevBtn.addEventListener('click', () => {
        const d = this.root.querySelector('#bulk-start-date').value;
        const days = Number(this.root.querySelector('#bulk-days').value || 14);
        this.state.bulkPreview = store.previewBulkSchedule(d, days);
        this.render();
      });
    }
    const bulkApplyBtn = this.root.querySelector('#bulk-apply-btn');
    if (bulkApplyBtn) {
      bulkApplyBtn.addEventListener('click', () => {
        const d = this.root.querySelector('#bulk-start-date').value;
        const days = Number(this.root.querySelector('#bulk-days').value || 14);
        const res = store.applyBulkSchedule(d, days);
        this.state.bulkPreview = null;
        if (res.ok) showToast(`${res.data.created}건 개설 (충돌 ${res.data.skipped}건 제외)`, 'success');
        this.render();
      });
    }
    const addClosureBtn = this.root.querySelector('#add-closure-btn');
    if (addClosureBtn) {
      addClosureBtn.addEventListener('click', () => {
        const d = this.root.querySelector('#closure-date').value;
        const r = this.root.querySelector('#closure-reason').value;
        store.addClosure(d, r);
        showToast(`${d} 휴무가 등록되었습니다.`, 'success');
        this.render();
      });
    }
    const newClsBtn = this.root.querySelector('#new-class-btn');
    if (newClsBtn) {
      newClsBtn.addEventListener('click', () => {
        this.state.classModalId = 'NEW';
        this.render();
      });
    }
    this.root.querySelectorAll('[data-edit-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.classModalId = btn.dataset.editClass;
        this.render();
      });
    });

    // A06
    this.root.querySelectorAll('[data-work-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [workId, stage] = btn.dataset.workStage.split(':');
        const exp = this.root.querySelector(`#wexp-${workId}`)?.value;
        const res = store.updateWorkStage(workId, stage, exp);
        if (res.ok) showToast(`작품 상태가 ${stage}(으)로 변경되었습니다.`, 'success');
        this.render();
      });
    });

    // A07
    const csvBtn = this.root.querySelector('#export-csv-btn');
    if (csvBtn) {
      csvBtn.addEventListener('click', () => {
        const headers = ['예약번호', '일시', '클래스', '예약자', '연락처(마스킹)', '인원', '금액', '예약상태', '결제상태'];
        const rows = store.db.bookings.map((b) => {
          const priv = store.db.bookingPrivate[b.id] || {};
          return [b.publicNumber, formatSeoulDateTime(b.startAt), b.classTitle, priv.name || '', maskPhone(priv.phone), b.people, b.total, b.status, b.paymentStatus];
        });
        downloadCsv(`pottery-bookings-${toSeoulDateStr(Date.now())}.csv`, headers, rows);
        showToast('CSV 파일이 다운로드되었습니다.', 'success');
      });
    }
    const printBtn = this.root.querySelector('#print-roster-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => window.print());
    }
    const resetBtn = this.root.querySelector('#reset-demo-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        store.resetDemoData();
        showToast('데모 데이터가 초기화되었습니다.', 'success');
        this.render();
      });
    }
    const saveSetBtn = this.root.querySelector('#save-settings-btn');
    if (saveSetBtn) {
      saveSetBtn.addEventListener('click', () => {
        store.updateStudioSettings({
          name: this.root.querySelector('#set-studio-name').value,
          accountNumber: this.root.querySelector('#set-bank-acc').value,
          accountHolder: this.root.querySelector('#set-bank-holder').value
        });
        showToast('공방 설정이 저장되었습니다.', 'success');
        this.render();
      });
    }

    // Drawers & Modals
    const closeSlot = this.root.querySelector('#close-slot-drawer');
    if (closeSlot) {
      closeSlot.addEventListener('click', () => {
        this.state.selectedSlotId = null;
        this.render();
      });
    }
    const saveCap = this.root.querySelector('#save-slot-cap');
    if (saveCap) {
      saveCap.addEventListener('click', () => {
        const res = store.updateSlotCapacity(this.state.selectedSlotId, this.root.querySelector('#slot-cap-inp').value);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('정원이 변경되었습니다.', 'success');
        this.render();
      });
    }
    const togSlot = this.root.querySelector('#toggle-slot-status');
    if (togSlot) {
      togSlot.addEventListener('click', () => {
        store.toggleSlotStatus(this.state.selectedSlotId);
        showToast('슬롯 상태가 변경되었습니다.', 'success');
        this.render();
      });
    }
    this.root.querySelectorAll('[data-att]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [bId, st] = btn.dataset.att.split(':');
        const res = store.setAttendance(bId, st);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast(`출석 상태(${st})가 저장되었습니다.`, 'success');
        this.render();
      });
    });
    const closeBk = this.root.querySelector('#close-bk-drawer');
    if (closeBk) {
      closeBk.addEventListener('click', () => {
        this.state.selectedBookingId = null;
        this.render();
      });
    }
    const adminCancelBk = this.root.querySelector('#admin-cancel-bk');
    if (adminCancelBk) {
      adminCancelBk.addEventListener('click', () => {
        const res = store.cancelBooking(adminCancelBk.dataset.id, null, '공방 사정/관리자 취소', true, true);
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('예약이 취소되었습니다.', 'success');
        this.state.selectedBookingId = null;
        this.render();
      });
    }

    this.root.querySelectorAll('[data-manual-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state.manualModalSlotId = btn.dataset.manualSlot;
        this.render();
      });
    });
    const closeMan = this.root.querySelector('#close-man-modal');
    if (closeMan) {
      closeMan.addEventListener('click', () => {
        this.state.manualModalSlotId = null;
        this.render();
      });
    }
    const submitMan = this.root.querySelector('#submit-man-modal');
    if (submitMan) {
      submitMan.addEventListener('click', () => {
        const res = store.createManualBooking({
          slotId: this.state.manualModalSlotId,
          name: this.root.querySelector('#man-name').value,
          phone: this.root.querySelector('#man-phone').value,
          people: this.root.querySelector('#man-ppl').value,
          paymentStatus: this.root.querySelector('#man-paid').value
        });
        if (!res.ok) showToast(res.error.message, 'error');
        else showToast('수동 예약이 등록되었습니다.', 'success');
        this.state.manualModalSlotId = null;
        this.render();
      });
    }

    const closeCls = this.root.querySelector('#close-cls-modal');
    if (closeCls) {
      closeCls.addEventListener('click', () => {
        this.state.classModalId = null;
        this.render();
      });
    }
    const saveCls = this.root.querySelector('#save-cls-modal');
    if (saveCls) {
      saveCls.addEventListener('click', () => {
        store.saveClass({
          id: this.state.classModalId === 'NEW' ? null : this.state.classModalId,
          title: this.root.querySelector('#cls-title').value,
          description: this.root.querySelector('#cls-desc').value,
          price: Number(this.root.querySelector('#cls-price').value),
          durationMin: Number(this.root.querySelector('#cls-dur').value),
          minPeople: Number(this.root.querySelector('#cls-min').value),
          maxPeople: Number(this.root.querySelector('#cls-max').value),
          bookingType: this.root.querySelector('#cls-btype').value,
          pricingType: this.root.querySelector('#cls-ptype').value,
          included: '기본 재료 및 소성비 포함'
        });
        showToast('클래스가 저장되었습니다.', 'success');
        this.state.classModalId = null;
        this.render();
      });
    }
  }
}
