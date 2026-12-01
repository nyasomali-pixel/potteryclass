# 공방 원데이 클래스 예약 — 상세 개발 PRD v1.1

- 작성일: 2026-11-30
- 상태: 개선 개발 기준안 / 브랜드명 미확정 / 외부 서비스 검증 전
- 표기: [확정] 사용자 결정, [기본안] 변경 가능한 설계 제안, [검증] 개발 전 확인 필요
- 앱 버전: v1.0 핵심 운영, v1.1 운영 자동화, v2.0 확장

## 00. 8칸 미니 PRD
| 항목 | 내용 |
|---|---|
| 이름 | 공방 원데이 클래스 예약(가칭) |
| 대상 | 도자기 체험 고객, 공방 운영자 |
| 문제 | DM 예약 누락, 중복, 정원 및 결제 확인 혼선 |
| 핵심 | 비회원 예약, 전액 선결제, 정원 자동 관리 |
| 화면 | 모바일 고객 / PC 운영자 |
| 데이터 | Firebase Auth, Firestore, 서버 API |
| 보안 | 승인된 관리자, 비회원 비밀 조회 토큰, 서버 검증 |
| 제외 | 현장 결제, 예약금·잔금, AI/OCR/STT, GAS |

## 01. 브랜드 및 제품 방향
[기본안] 따뜻한 흙과 도자기 질감, 아이보리·테라코타·우드톤, 작품 사진 중심. 고객에게는 편안하고 신뢰감 있는 예약 경험, 운영자에게는 전문 SaaS 수준의 업무 화면을 제공한다. 앱 이름과 로고는 목업 단계에서 확정한다.

## 02. 제품 목표 및 3T
- Target: 모바일로 체험을 예약하는 고객, PC로 수업을 운영하는 공방 운영자.
- Task: 고객은 날짜·시간·인원을 선택하고 전액 결제한다. 운영자는 달력에서 일정과 예약을 관리한다.
- Technology: Firebase 기반 서버, 반응형 PWA, PG 및 메시지 API.
- 성공 지표 [기본안]: 초과 예약 0건, 중복 결제 0건, 정상 예약 흐름 1분 이내 입력 목표(외부 결제 및 입금 확인 제외), 운영자 수동 등록 1분 이내 목표. 실제 운영 후 DM 업무 감소율 측정.

## 03. 사용자 이야기
| ID | 사용자 이야기 | 연결 기능 |
|---|---|---|
| U01 | 가입 없이 가능한 수업을 찾고 싶다 | F01~03 |
| U02 | 남은 자리를 확인하고 인원을 선택하고 싶다 | F03~05 |
| U03 | 계좌이체 또는 온라인으로 전액 결제하고 싶다 | F06~10 |
| U04 | 원하는 방식으로 안내받고 싶다 | F11~13 |
| U05 | 예약 상태와 취소 가능 여부를 확인하고 싶다 | F14~17 |
| U06 | 운영자는 달력에서 예약을 보고 싶다 | F18~19 |
| U07 | 일정·정원·휴무를 직접 관리하고 싶다 | F20~23 |
| U08 | DM 예약도 같은 정원에 반영하고 싶다 | F24 |
| U09 | 입금·환불·매출을 확인하고 싶다 | F25~28 |
| U10 | 고객에게 변경 안내를 보내고 싶다 | F29 |
| U11 | 작품 완성 및 수령을 관리하고 싶다 | F35~36 |

## 04. 시스템 아키텍처
```mermaid
flowchart TD
 C[고객 모바일 PWA] --> A[서버 API]
 M[운영자 PC/모바일] --> G[Firebase Google Auth]
 G --> A
 A --> D[Firestore]
 A --> P[PG 결제 API]
 P --> W[검증된 Webhook]
 W --> A
 A --> Q[알림 Outbox]
 Q --> N[알림톡 / SMS]
 S[예약 작업] --> A
```
고객은 공개 일정 API만 조회한다. 운영자는 승인된 UID 및 역할을 서버에서 확인한다. 모든 정원·결제·환불 변경은 서버 전용 트랜잭션으로 처리한다. Firebase Hosting 및 Functions/Cloud Run 후보를 검증한다. 개발·테스트·운영 프로젝트 분리. 시간대 Asia/Seoul, DB 시각 UTC Timestamp, 금액 원 단위 정수.

## 05. 계정 및 사용자 유형
[확정] 고객 회원가입 없음, 이름과 연락처만 필수 개인정보로 수집. 운영자는 Google 로그인. [기본안] 단일 공방부터 시작, studioId로 확장 대비. 최초 관리자 UID는 배포 시 안전하게 등록, 공개 가입으로 관리자 권한 부여 금지. 관리자 로그아웃 및 세션 만료, 민감 작업 재인증. 고객은 예약별 고엔트로피 비밀 링크로 조회하며 분실 시 연락처 OTP 또는 운영자 확인을 거쳐 재발급한다. 앱 내부 알림 선택 고객에게도 링크 저장 방법을 제공한다.

## 06. 권한 및 공유 정책
| 역할 | 허용 | 금지 |
|---|---|---|
| 공개 고객 | 공개 클래스·일정·잔여석 조회, 예약 요청 | 고객 명단·결제 내역 조회 |
| 예약 소유자 | 해당 예약 조회, 정책 내 변경·취소 요청 | 타 예약, 가격·결제 상태 조작 |
| 운영자 | 소속 공방 일정·예약·결제·알림 관리 | 타 공방 접근, 감사 로그 변조 |
| 서버 | 정원·결제·환불·알림 처리 | 권한 없는 요청 수락 |
토큰은 128비트 이상 난수, 서버에는 해시 저장, 로그/분석 도구/Referer 노출 방지, 만료 및 재발급 지원. 민감 변경은 OTP 또는 운영자 검증 등 추가 확인을 기본안으로 한다.

## 07. 화면 이동 구조
고객 예약은 실제 입력 화면 2개만 사용한다. C01 일정 선택 → C02 정보·결제 → 외부 PG 창(온라인만) → C03 결과. C04 예약 상세에서 변경·취소·알림·작품 확인을 제공하고 C05 복구, C06 공방 안내는 보조 화면이다. 클래스별 인스타 링크는 C01의 클래스를 미리 선택한다. 별도 소개·인원·최종 확인 페이지 없음.
운영자 A01 로그인 이후 6개 메뉴: A02 달력(기본 홈), A03 예약, A04 결제·환불, A05 클래스·일정 설정, A06 작품, A07 통계·설정. 업무 센터는 공통 상단 패널. 상세 업무는 우측 패널/모달로 처리하고 모바일에서는 전체 화면 패널로 전환한다.

## 08. 고객 화면 상세
| ID | 구성 및 동작 | 완료 기준 |
|---|---|---|
| C01 | 공방 소개 접기, 클래스 카드/탭, 날짜·시간·잔여석·인원·총액, 하단 예약하기 | 단일 클래스 자동 선택, 인원 기준 가능한 일정 및 가장 빠른 시간 표시, 마감 선택 불가 |
| C02 | 일정 요약, 이름·휴대폰, 선택 요청사항, 알림 3종, 결제 2종, 필수 동의 및 총액, 결제 버튼 | 서버 가격·정책·정원 재검증, 변경 시 재동의, 별도 확인 화면 없음 |
| C03 | 계좌이체: 계좌·금액 복사, 기한, 입금자명(다를 때), 입금 완료 신고; PG: 검증 중/확정/실패/만료 | 서버 확정 전 확정 문구 금지, 예약번호·비밀 링크 저장, 재결제 전 상태 확인 |
| C04 | 예약 상세, 결제·알림·작품 상태, 일정/인원 변경 및 취소 패널, 달력 추가, 공방 안내 | 소유권 검증, 환불 예상액과 처리 상태 구분, 민감 작업 추가 인증 |
| C05 | 예약 링크 분실 복구, 연락처 인증 또는 운영자 확인 | 번호만으로 조회 금지, 기존 토큰 폐기 |
| C06 | 주소·지도 앱·주차·전화·SNS·FAQ | 운영자 설정 반영 |
공통: 모바일 하단 CTA 고정(안전 영역 고려), 숫자 키패드, 접근성 라벨, 오류 위치 안내, 스켈레톤, 뒤로가기 입력 유지(메모리/짧은 세션만), 오프라인 제출 금지. PWA 설치 안내는 예약 중 노출하지 않는다. 외부 결제 인증과 입금 확인 시간은 1분 목표에서 제외한다. 비밀 링크는 일반 공유 버튼 대신 안전한 저장/복사 안내를 제공한다.

## 09. 운영자 화면 상세
| ID | 메뉴 및 동작 | 완료 기준 |
|---|---|---|
| A01 | Google 로그인 | 승인 UID만 접근 |
| A02 | 월/주/일 달력, 날짜 클릭 시 시간별 정원·예약 명단·입금 확인·수동 예약·열기/닫기 패널 | 실시간 반영, 기존 예약 보호 |
| A03 | 예약 검색, 상세, 변경·취소·방문·노쇼, 수동 등록 | 이름·전화·예약번호·입금자·클래스·날짜·상태 검색, 감사 기록 |
| A04 | 입금 확인, PG 내역, 대사, 환불, 실패 재시도 | 실제 입금 검증, 중복 결제/환불 방지 |
| A05 | 클래스 CRUD, 반복 일정, 복제·일괄 개설·정원·휴무·닫기 | 변경 영향 미리보기, 예약 있는 일정 일괄 변경 제외 |
| A06 | 제작 중·완성·수령 완료, 예상 완성일, 완료 알림 | 방문 완료 예약에 연결, 본인만 조회 |
| A07 | 수납·환불·순수납·예약률, CSV·인쇄, 공방·계좌·정책·알림 설정, 감사 이력 | 실제 수납과 예상액 분리, 정책 버전 보존 |
공통 업무 센터: 결제 완료/예약 미확정 최우선, 입금 확인, 환불, 변경 요청, 발송 실패 순으로 표시. PC 사이드바·우측 패널, 모바일 긴급 업무 중심. 검색 페이지네이션, 개인정보 마스킹, 중복 조작 방지.

## 10. 예약 및 일정 정책
[기본안] 여러 클래스와 단체 클래스 지원, 개별 시간 슬롯 정원, 예약 기간 60일, 시작 3시간 전 마감, 준비 30분, 최소 1명. 실제 가격·시간·정원은 운영자 입력. 반복 일정은 미리 생성한 개별 슬롯으로 관리하고 예외 휴무 적용. 정원은 확보된 인원보다 작게 줄일 수 없다. 닫기는 신규 예약만 차단하며 기존 예약 자동 취소 금지. 수업 취소는 영향 고객 목록 확인 후 환불·알림 처리. 동일 공간/강사 충돌은 v1.0 단일 자원 기준 차단, 복합 장비 배정 v1.1. 수동 예약도 동일 규칙 적용. 예약 확정은 전액 확인 후 자동 처리(계좌는 관리자 확인 필요).

[기본안] 공유형은 인원 단위, 단독형은 한 팀의 확보/확정만 허용. 가격 유형 PER_PERSON/PER_GROUP, 연령·보호자 동반·포함 재료/소성비·추가 비용 안내. 초기 추가 비용은 결제 전 총액에 포함된 고정 옵션만 허용하거나 별도 문의로 처리. 동일 자원 시간 충돌은 준비 시간까지 포함하여 서버에서 검사. 일/주 복제, 월간 생성, 기간 휴무, 시간/정원 일괄 수정은 dry-run으로 영향 목록을 반환하고 버전 확인 후 실행. 예약 있는 일정은 개별 변경/취소 절차로만 처리.

## 11. 기능 명세 및 수용 기준
| ID | 기능 | 버전 | 완료 기준 |
|---|---|---|---|
| F01 | 공개 클래스 조회 | 1.0 | 활성 클래스만 노출 |
| F02 | 클래스 상세 | 1.0 | 가격·시간·안내 정확 |
| F03 | 달력/잔여석 | 1.0 | 마감·휴무 선택 불가 |
| F04 | 인원·가격 계산 | 1.0 | 서버 금액과 일치 |
| F05 | 좌석 확보 | 1.0 | 동시 요청 초과 0 |
| F06 | 계좌이체 안내 | 1.0 | 전액·기한 표시 |
| F07 | 입금 신고 | 1.0 | 신고만으로 확정 불가 |
| F08 | PG 결제 | 1.0 | 서버 검증 후 확정 |
| F09 | 결제 대사 | 1.0 | 지연·중복 결제 식별 |
| F10 | 미결제 만료 | 1.0 | 좌석 한 번만 반환 |
| F11 | 알림 선택 | 1.0 | 3종 중 선택 저장 |
| F12 | 알림 발송 | 1.0 | 이벤트별 중복 방지 |
| F13 | 실패 대응 | 1.0 | 재시도 및 실패 표시 |
| F14 | 예약 조회 | 1.0 | 소유자만 접근 |
| F15 | 조회 복구 | 1.0 | 검증 후 토큰 재발급 |
| F16 | 예약 변경 | 1.0 | 기존 좌석 보호·차액 처리 |
| F17 | 취소 | 1.0 | 정책 적용 및 좌석 반환 |
| F18 | Google 관리자 로그인 | 1.0 | 승인 계정만 접근 |
| F19 | 운영 달력 | 1.0 | 변경 자동 반영 |
| F20 | 일정 CRUD | 1.0 | 충돌 검증 |
| F21 | 반복 일정 | 1.0 | 중복 생성 방지 |
| F22 | 휴무·열기/닫기 | 1.0 | 기존 예약 보호 |
| F23 | 정원 변경 | 1.0 | 확보 인원 미만 불가 |
| F24 | 수동 예약 | 1.0 | 동일 정원 규칙 |
| F25 | 입금 확인 | 1.0 | 관리자 검증·감사 기록 |
| F26 | 환불 | 1.0 | 중복 환불 0 |
| F27 | 방문·노쇼 | 1.0 | 상태 및 이력 저장 |
| F28 | 매출·CSV | 1.0 | 결제-환불 집계 일치 |
| F29 | 운영자 알림 | 1.0 | 신규/실패/대기 표시 |
| F30 | 클래스 관리 | 1.0 | 가격 변경 소급 금지 |
| F31 | 정책·동의 | 1.0 | 버전별 동의 보존 |
| F32 | PWA | 1.0 | 선택 설치 및 실기기 검증 |
| F33 | 보안·감사 | 1.0 | 권한 우회 차단 |
| F34 | 백업·복구 | 1.0 | 복구 테스트 통과 |
| F35 | 기본 작품 제작 상태 | 1.0 | 제작 중·완성·수령 이력 |
| F36 | 방문 수령 | 1.0 | 수령 완료 기록 |
| F37 | 장비·강사 배정 | 1.1 | 공유 자원 초과 방지 |
| F38 | 대기 예약·쿠폰 등 | 2.0 | 별도 정책 확정 후 구현 |

| 추가 ID | 기능 | 버전 | 완료 기준 |
|---|---|---|---|
| F39 | 2단계 예약·가능 일정 추천 | 1.0 | 인원 기준 조회 및 입력 복구 |
| F40 | 단독형·팀 가격 | 1.0 | 한 팀만 확보, 가격 서버 계산 |
| F41 | 일정 일괄 관리 | 1.0 | 영향 미리보기 및 중복 방지 |
| F42 | 업무 센터·검색 | 1.0 | 대사 우선 및 필터 정확 |
| F43 | 미결제 악용 방지 | 1.0 | 제한·신고 연장 상한 적용 |
| F44 | 결제 복구·입금 대조 | 1.0 | 불일치 대사 및 중복 연결 차단 |
| F45 | 민감 작업 인증 | 1.0 | 토큰만으로 환불계좌 변경 불가 |
| F46 | 예약 편의 기능 | 1.0 | 복사·달력 추가·지도·FAQ |
| F47 | 가상계좌·상세 작품/배송·대기 | 1.1 | 업체 및 정책 검증 후 구현 |

## 12. 정원 및 동시성 처리
slot.capacity >= slot.heldCount + slot.confirmedCount를 항상 만족한다. 잔여석은 차감 카운터로 계산. 서버 트랜잭션에서 슬롯 상태·시간·가격·인원·정원 확인 후 예약과 heldCount를 함께 기록한다. 요청별 idempotencyKey를 저장하고 동일 요청은 기존 결과 반환. 결제 확정 시 held→confirmed 이동, 만료/취소 시 해당 카운터를 한 번만 반환. 방문/노쇼는 과거 확정 좌석 유지. 외부 PG 호출은 트랜잭션 밖에서 수행하고 상태를 재검증한다. 만료 작업 지연 시 일시적으로 좌석 부족을 허용하되 초과 예약은 금지. 관리자 변경도 같은 트랜잭션 사용. 동시 예약 100건 부하 시험을 기본안으로 한다.

단독형 슬롯은 heldCount+confirmedCount가 0일 때만 신규 팀 확보 가능(동일 예약 재시도 제외). 동일 연락처 미결제 최대 1건 기본안은 정규화된 연락처 해시 잠금 문서로 원자적 검사; IP/기기/요청률 제한 및 의심 요청 추가 인증 병행, 공유 연락처 예외는 운영자 검증. 입금 신고 연장은 서버 시각 기준 1회, 만료 후 신고는 대사 큐로 이동. 정원 변경·자원 충돌 검사는 동일 자원/일자 잠금 문서로 직렬화한다. 만료 스케줄 지연은 안전하게 좌석 부족으로 처리하고 주기적 대사로 카운터 검증. 카운터 오류 자동 덮어쓰기 금지, 운영자 경고 및 검증 후 복구.

## 13. 결제 명세
[확정] 계좌이체 및 온라인 모두 전액 선결제. 현장 결제·예약금·잔금 없음. 계좌이체는 운영자 실제 입금 확인, 온라인은 PG 서버 검증. [기본안] 계좌 60분(30~60분 범위 제안), PG 10분 제한(수업 마감 이전으로 제한), 입금 신고 1회 최대 30분 연장(운영자 설정, 수업 마감 이전) 및 관리자 확인 큐. 신고 자체는 결제 증빙 아님. 운영자는 은행 내역과 금액·입금자·시각을 대조한다. PG 주문 ID·결제 ID·금액·통화·가맹점·상태를 서버에서 검증, 서명 등 업체 인증 규격 준수, 브라우저 성공 화면만으로 확정 금지. 결제 중 네트워크 장애는 상태 조회로 복구. 만료 후 결제 성공/지연 입금은 자동 확정 금지: 대사 큐에서 좌석 재확보 가능 여부 확인 후 고객 동의 또는 환불. 중복 결제·과소/과다 입금 별도 대사. 카드 정보 직접 저장 금지. PG 업체 미확정.

결제 복구: 결제 준비 시 주문 ID를 먼저 영속화하고 PG 호출은 트랜잭션 밖에서 실행. Webhook 인증 후 이벤트를 영속화하고 처리 큐에서 업체 조회로 실제 상태 확인. 이벤트 중복/역순은 고유 키 및 허용 상태 전이로 차단. 승인 후 DB 장애는 재시도 및 주기적 PG 대사로 복구. 만료 경합은 예약·슬롯 트랜잭션으로 판정하며 이미 반환된 좌석은 자동 확정 금지. 운영자 확인 및 고객 동의 후 재확보하거나 환불. 과소 입금은 확정 보류, 과다 입금은 차액 대사 후 처리, 동일 은행 거래 참조는 고유 키로 중복 연결 금지. 은행 거래 고유 참조가 없으면 수동 대조 및 감사 기록. 결제 결과 미확인 중 새 결제 금지. 수동 예약도 전액 확인 전 확정 금지. 가상계좌는 v1.1 후보.

## 14. 예약 변경·취소·환불
예약 상태: HELD, CONFIRMED, CANCELLED, EXPIRED, ATTENDED, NO_SHOW. 결제 상태: UNPAID, REPORTED, VERIFYING, PAID, FAILED, RECONCILE, REFUND_PENDING, PARTIAL_REFUNDED, REFUNDED. 별도 상태로 관리한다. 변경은 같은 가격 일정 이동을 원자적으로 처리하고, 증액은 차액 선결제 후 확정, 감액은 환불 요청 생성. 복잡한 차액 변경은 v1.0 운영자 처리 기본안; 기존 예약은 새 좌석 확보 실패 시 유지. 취소 정책은 결제 시점 스냅샷을 적용하고 법적 기준 우선. 환불 비율은 미확정이며 임의로 0% 정책 적용 금지. 공방 사정 취소는 전액 환불 기본안. 계좌 환불은 운영자 이체 후 기록, PG 환불은 API 검증. 환불 실패는 재처리 큐에 남기고 예약 취소와 구분. 환불 누계는 결제액 초과 금지. 수수료와 환불액 산정 규칙은 계약 및 법률 검증 후 확정.

| 전이 | 조건 및 원자적 효과 |
|---|---|
| HELD→CONFIRMED | 전액 검증 및 유효 좌석 확보; held 감소/confirmed 증가 |
| HELD→EXPIRED/CANCELLED | 기한 또는 취소; held 한 번 반환 |
| CONFIRMED→CANCELLED | 정책/권한 확인; confirmed 반환 및 환불 요청 생성 |
| CONFIRMED→ATTENDED/NO_SHOW | 운영자 방문 판정; 과거 좌석 유지 |
| EXPIRED→CONFIRMED | 예외 대사, 고객 동의 및 새 좌석 원자적 확보 시만 |
변경 요청 상태 REQUESTED/PROCESSING/COMPLETED/REJECTED/EXPIRED, 환불 상태 REQUESTED/PROCESSING/FAILED/COMPLETED를 별도 문서로 관리. 동일 금액 변경은 기존/새 슬롯 동시 트랜잭션. 증액은 새 좌석 임시 확보 후 차액 검증, 실패 시 기존 예약 유지 및 새 좌석 반환. 감액은 변경 확정과 환불 요청을 함께 기록. 차액 변경은 초기 운영자 처리. 환불 요청 시 미완료 환불액도 누계 한도에 포함하고 PG 결과 불명 시 조회 후 재시도. 계좌 환불은 실제 이체 확인 및 참조 기록 후 완료. 취소와 환불은 별개이며 고객에게 각각 표시.

## 15. 알림 시스템
[확정] 고객 선택: 카카오 알림톡, SMS, 앱 내부 및 예약 조회. 내부 예약 상태는 모든 고객에게 제공하고 외부 발송은 선택 채널만 사용. 이벤트: 신청·입금 안내·확정·변경·취소·환불·방문 전날·작품 완료(v1.0). 당일 안내는 설정 가능. 알림톡 실패 시 SMS 대체는 사전 동의가 있을 때만. 내부 알림은 조회 페이지 접속 시 확인, 푸시 자동 수신을 보장하지 않음. Outbox에 eventId+channel 고유 키, 발송 상태·재시도 횟수·providerId 저장. 일시 오류 지수 백오프, 영구 오류 운영자 확인. 외부 발송 실패로 예약 취소 금지. 알림톡 템플릿·발신 프로필·SMS 발신번호 등록 필요. 메시지 업체 미확정.

알림 채널 변경은 미래 이벤트에만 적용, 이미 발송한 이벤트는 재발송하지 않는다. 내부 조회 이력은 모든 고객에게 제공. 발송 결과 불명 시 업체 조회 우선, 무조건 재발송 금지. 발송 실패 대체 SMS는 별도 동의가 있는 경우만. 예약 변경 시 이전 방문 알림 작업 무효화 및 새 일정 재등록. 발송 직전 예약 상태·채널·일정 버전 재검증. 내부 선택 고객에게도 복구용 OTP는 별도 요청 시 비용/목적 안내 후 사용.

## 16. 공방 특화 및 확장
[기본안] 앱 v1.0: 방문 완료 후 예약 단위 작품 기록 생성, 제작 중→완성→수령 완료, 예상 완성일, 완료 알림, 고객 예약 상세에서 확인. 여러 작품의 개별 진행 관리가 필요하면 v1.1에서 분리한다.
v1.1: 작품별 사진·건조·초벌·유약·재벌·배송, 가상계좌 자동 입금 확인, 대기 예약 및 빈자리 알림, 공유 장비·강사 배정, 상세 통계. 배송 주소는 배송 선택 시에만 수집. v2.0: 쿠폰·기프트카드·후기·다중 공방/강사. studioId는 유지하되 다중 공방 UI·CRM·단체 견적은 선구현하지 않는다.

## 17. 디자인 시스템
[기본안] 고객: 아이보리 #FAF7F2, 테라코타 #A66B50, 짙은 갈색 #49372D, 세이지 #71856A. 운영자: 네이비 #26354A, 중립 회색, 상태별 색상과 텍스트 병행. 최종 대비 WCAG AA 목표, 터치 영역 44px 이상, 본문 16px 권장, 4/8px 간격 체계, 카드 모서리 12~20px. 모바일 360px부터, 태블릿 768px, PC 1280px 기준 검수. 고객은 사진 중심의 감성적 디자인, 운영자는 밀도 높은 달력·표·필터. 최종 토큰은 목업 승인 후 확정.

## 18. 디자인 리소스
| 파일 예시 | 규격 기본안 | 사용처 |
|---|---|---|
| logo.svg | 벡터 | 공통 |
| studio-hero.webp | 1600×900 | C01 |
| class-cover.webp | 1200×900 | C01 |
| class-thumb.webp | 320px 긴 변 | 목록 |
| icon-192.png / icon-512.png | PWA 아이콘 | 설치 |
| maskable-512.png | 안전 영역 포함 | Android |
| empty-calendar.svg | 벡터 | A02/C01 |
실제 공방 사진 우선, 저작권 및 초상권 확인. 목업 3종→선택→리소스 제작→실제 렌더 비교. 미승인 이미지 대체 금지.

## 19. 인터랙션 및 안내 문구
버튼 눌림 100~150ms, 화면 전환 150~250ms 기본안, reduced-motion 지원. 결제 진행 중 로딩과 이탈 안내, 성공 애니메이션은 서버 확정 후만. 오류 문구: '선택한 시간의 남은 자리가 부족합니다. 다른 시간을 선택해 주세요.', '결제 결과를 확인 중입니다. 다시 결제하지 마세요.', '입금 확인 후 예약이 확정됩니다.', '인터넷 연결을 확인해 주세요. 아직 예약되지 않았습니다.' 색상만으로 상태 전달 금지. 음성 기능 없음.

## 20. Firestore 데이터 상세 명세
공통: ID String, 금액 Int(KRW), 시각 Timestamp, 상태 Enum, 필수 필드는 별도 표기 없으면 필수. 서버 생성 필드 클라이언트 변경 금지. 모든 업무 문서 studioId 필수. 선택 필드는 ? 표시.
| 컬렉션 | 필드: 자료형 | 제약/용도 |
|---|---|---|
| studios | name:String, timezone:String, address?:String, contact?:String, active:Bool | 공방 설정 |
| admins | uid:String, studioId:String, role:Enum, active:Bool | 승인 계정 |
| classes | title:String, description:String, price:Int, durationMin:Int, minPeople:Int, maxPeople:Int, photoId?:String, active:Bool | 가격>=0, 인원 양수 |
| slots | classId:String, startAt:Timestamp, endAt:Timestamp, capacity:Int, heldCount:Int, confirmedCount:Int, status:Enum, resourceId:String, version:Int | 카운터 불변식 |
| bookings | slotId:String, classId:String, people:Int, total:Int, unitPrice:Int, status:Enum, paymentMethod:Enum, notificationChannel:Enum, expiresAt:Timestamp, policyVersion:String, createdAt:Timestamp, updatedAt:Timestamp, source:Enum | 가격·정책 스냅샷 |
| bookingPrivate | bookingId:String, name:String, phone:String, note?:String, depositor?:String, consentAt:Timestamp | 이름 50자, 요청 500자 기본안, 전화 정규화 |
| bookingTokens | bookingId:String, tokenHash:String, expiresAt:Timestamp, revokedAt?:Timestamp | 서버 전용 |
| payments | bookingId:String, method:Enum, amount:Int, currency:String, status:Enum, providerOrderId?:String, providerPaymentId?:String, verifiedAt?:Timestamp, createdAt:Timestamp | PG ID 고유성 별도 키 문서 |
| refunds | paymentId:String, bookingId:String, amount:Int, status:Enum, reason:String, providerRefundId?:String, createdAt:Timestamp, completedAt?:Timestamp | 누계 검증 |
| policies | version:String, cutoffMinutes:Int, bookingWindowDays:Int, refundRules:Array, publishedAt:Timestamp | 불변 버전 |
| notifications | bookingId:String, eventId:String, channel:Enum, status:Enum, attempts:Int, nextAttemptAt?:Timestamp, providerId?:String | 고유 발송 키 |
| auditLogs | actorId:String, action:String, targetId:String, timestamp:Timestamp, summary:Map | 서버 추가 전용, PII 최소화 |
| idempotency | keyHash:String, requestHash:String, resultId:String, expiresAt:Timestamp | 재요청 처리 |
| reconciliation | bookingId:String, paymentId?:String, reason:Enum, status:Enum, createdAt:Timestamp | 지연·불일치 처리 |
| works (v1.0) | bookingId:String, stage:Enum, expectedAt?:Timestamp, deliveryMode?:Enum | 작품 이력 별도 |
인덱스: slots(studioId,startAt,status), bookings(studioId,slotId,status), bookings(status,expiresAt), payments(studioId,status,createdAt), notifications(status,nextAttemptAt), refunds(studioId,status,createdAt). 실제 쿼리로 인덱스 검증. 삭제 시 연관 토큰 폐기, 법정 보존 대상 거래는 분리 보관. TTL은 좌석 반환 수단으로 사용하지 않는다.

### 추가 데이터 계약 (v1.1 문서 개정)
기존 표와 충돌 시 아래 개정 명세 우선. admins 문서 ID는 Firebase UID, studios ID는 studioId. bookings에 publicNumber:String(고유), classTitle:String, startAt/endAt:Timestamp, pricingType:Enum, policySnapshot:Map, paymentStatus:Enum, holdReleased:Bool, extensionUsed:Bool, version:Int 추가. classes에 bookingType:SHARED/PRIVATE, pricingType:PER_PERSON/PER_GROUP, ageMin?:Int, guardianRequired:Bool, included:String 추가. slots에 templateId?:String, bookingType:Enum, pricingType:Enum, price:Int, cutoffAt:Timestamp 추가. bookingPrivate에 phoneHash:String, privacyVersion:String, fallbackConsent:Bool 추가. works는 v1.0부터 stage=IN_PROGRESS/READY/COLLECTED, expectedAt?, completedAt?, collectedAt?, version:Int 사용; 상세 배송은 v1.1. studios에 bankName/accountNumber/accountHolder(공개 입금 안내용), settings:Map 추가. 환불 계좌는 별도 제한 컬렉션.
| 컬렉션 / 문서 ID | 필드(기존 공통 studioId 포함) | 제약 |
|---|---|---|
| scheduleTemplates / auto | classId:String, weekdays:Array<Int>, localTime:String, durationMin:Int, capacity:Int, active:Bool, version:Int | 생성 슬롯 키 고유 |
| closures / auto | startAt:Timestamp, endAt:Timestamp, reason:String | 기존 예약 자동 취소 금지 |
| bookingChanges / auto | bookingId:String, oldSlotId:String, newSlotId:String, people:Int, delta:Int, status:Enum, expiresAt?:Timestamp | 기존 예약 보호 |
| bookingEvents / auto | bookingId:String, from:String, to:String, actorId:String, at:Timestamp | 추가 전용 |
| paymentEvents / provider+event hash | provider:String, eventId:String, orderId:String, status:Enum, receivedAt:Timestamp | 고유·민감 원문 최소화 |
| recoveryChallenges / random | bookingId:String, proofHash:String, expiresAt:Timestamp, attempts:Int, used:Bool | 짧은 TTL, 횟수 제한 |
| adminSummaries / studio+date | date:String, counts:Map, updatedAt:Timestamp | 승인 관리자 읽기 전용, PII 없음 |
| uniqueKeys / namespace+hash | targetId:String, createdAt:Timestamp | PG ID·은행 거래·공개번호 고유 |
| holdLocks / studio+phoneHash | bookingId:String, expiresAt:Timestamp | 트랜잭션 잠금 |
| resourceLocks / studio+resource+date | version:Int | 일정 충돌 직렬화 |
| refundPrivate / refundId | encryptedAccount:Bytes, holder:String, expiresAt:Timestamp | 최소 접근·보존 |
| workEvents / auto | workId:String, stage:Enum, at:Timestamp, actorId:String | 추가 전용 |
인덱스 추가: bookingPrivate(studioId,phoneHash), bookingChanges(studioId,status), reconciliation(studioId,status,createdAt), works(studioId,stage,expectedAt). 이름/입금자 검색은 정규화된 제한적 접두 검색 또는 기간 제한 서버 검색; 전체 개인정보 외부 검색 서비스 전송 금지. 공개번호는 고유하되 인증 수단 아님.

## 21. 서버 API 명세
공통 응답 {ok,data,error:{code,message},requestId}; HTTPS, JSON, 서버 입력 검증. 관리자 Firebase ID token, 고객 예약 토큰은 Authorization 헤더. 변경 요청 Idempotency-Key 필수. 공개 API에는 PII 금지.
| 메서드/경로 | 요청 → 응답 | 권한 |
|---|---|---|
| GET /classes | 날짜/필터 → 클래스 목록 | 공개 |
| GET /slots | classId,date → 시간·잔여석 | 공개 |
| POST /bookings | slotId,people,name,phone,method,channel,consent → bookingId,token,amount,expiresAt | 공개 제한 |
| GET /bookings/:id | 토큰 → 예약 상세 | 소유자/관리자 |
| POST /bookings/:id/report-transfer | depositor → 신고 상태 | 소유자 |
| POST /payments/prepare | bookingId → PG 주문 정보 | 소유자 |
| POST /payments/confirm | orderId,paymentKey → 검증 상태 | 소유자 |
| POST /webhooks/payment | 업체 이벤트 → 수신 확인 | 업체 인증 |
| POST /bookings/:id/change | 새 slotId,people → 변경/차액 상태 | 소유자/관리자 |
| POST /bookings/:id/cancel | reason → 취소·환불 상태 | 소유자/관리자 |
| POST /bookings/:id/channel | channel → 변경 결과 | 소유자 |
| POST /recovery/request | 연락처·예약번호 → 일반 응답 | 공개 제한 |
| POST /recovery/verify | challenge,proof → 새 토큰 | 검증 사용자 |
| GET /admin/calendar | 기간 → 슬롯·예약 요약 | 관리자 |
| POST /admin/slots | 일정·정원 → slotId | 관리자 |
| PATCH /admin/slots/:id | 상태·정원·version → 결과 | 관리자 |
| POST /admin/bookings | 예약 정보 → 예약 결과 | 관리자 |
| POST /admin/payments/:id/verify | 확인 근거 → 확정 상태 | 관리자 |
| POST /admin/refunds/:id/process | 처리 정보 → 환불 상태 | 관리자 |
| POST /admin/notifications/:id/retry | 사유 → 재발송 상태 | 관리자 |
| GET /admin/reports | 기간 → 집계/CSV | 관리자 |
관리자 클래스·정책 CRUD 및 방문 상태 API도 동일 권한 규칙 적용. 오류: 400 INVALID_INPUT, 401 UNAUTHENTICATED, 403 FORBIDDEN, 404 NOT_FOUND, 409 CAPACITY_EXCEEDED/STALE_VERSION/PRICE_CHANGED, 410 EXPIRED, 429 RATE_LIMITED, 503 PROVIDER_UNAVAILABLE. 오류에 비밀값·개인정보 금지.

### 추가 API 계약
모든 관리자 API는 승인 UID·studioId 검증, 변경 요청은 version 및 Idempotency-Key 사용. 성공 200/201, 비동기 처리 202, 충돌 409. 금액은 서버 산정. 오류 응답은 data=null, 성공은 error=null. 기존 API의 consent는 policyVersion, privacyVersion, accepted, fallbackConsent를 포함하며 불일치 시 409 POLICY_CHANGED. POST /bookings 응답은 publicNumber, status도 포함한다.
| 경로 | 요청 → 응답 | 권한 |
|---|---|---|
| GET /slots/next | classId,people,from → 가능한 슬롯 | 공개 |
| GET /admin/bookings | 기간,검색어,상태,cursor → 마스킹 목록,nextCursor | 관리자 |
| GET /admin/bookings/:id | id → 상세 | 관리자 |
| POST /admin/classes | 클래스 필드 → id,version | 관리자 |
| PATCH /admin/classes/:id | 변경 필드,version → 결과 | 관리자 |
| POST /admin/schedules/preview | 기간,템플릿,변경 → 영향 목록,previewId | 관리자 |
| POST /admin/schedules/apply | previewId,version → 생성/제외 목록 | 관리자 |
| POST /admin/slots/:id/cancel | 사유,version → 영향 예약 및 환불 작업 | 관리자 |
| POST /admin/bookings/:id/attendance | ATTENDED/NO_SHOW,version → 상태 | 관리자 |
| POST /admin/reconciliation/:id/resolve | 조치,근거,고객동의 여부 → 결과 | 관리자 |
| GET /admin/refunds/:id | id → 환불 상태 | 관리자 |
| POST /admin/policies | 정책,version → 새 불변 버전 | 관리자 |
| PATCH /admin/settings | 설정,version → 결과 | 관리자 |
| GET /admin/tasks | 상태,cursor → 업무 큐 | 관리자 |
| PATCH /admin/works/:id | stage,expectedAt,version → 작품 상태 | 관리자 |
| POST /bookings/:id/step-up | 인증 증명 → 단기 민감작업 권한 | 소유자 |
| GET /bookings/:id/payment-status | id → 검증된 결제 상태 | 소유자 |
오류 추가: PAYMENT_PENDING, PAYMENT_MISMATCH, DUPLICATE_TRANSFER, POLICY_CHANGED, RESOURCE_CONFLICT, STEP_UP_REQUIRED, HOLD_LIMIT, REFUND_PENDING. 변경/취소는 정책 내에서만 허용, 환불 계좌 변경은 별도 인증 및 제한 접근. API 상세 구현 시 JSON 스키마와 계약 테스트를 확정한다.

## 22. Firebase 보안 상세
기본 deny-all. 고객은 Firestore 직접 접근하지 않고 서버 API 사용. 운영자 실시간 조회는 승인 UID·studioId 검증된 읽기 전용 요약 컬렉션 또는 서버 스트림 사용. 모든 쓰기는 서버 전용. 예시 규칙(실제 배포 전 Emulator 검증):
```javascript
rules_version = '2';
service cloud.firestore {
 match /databases/{database}/documents {
  function adminOf(s) {
   return request.auth != null &&
    exists(/databases/$(database)/documents/admins/$(request.auth.uid)) &&
    get(/databases/$(database)/documents/admins/$(request.auth.uid)).data.active == true &&
    get(/databases/$(database)/documents/admins/$(request.auth.uid)).data.studioId == s;
  }
  match /adminSummaries/{id} {
   allow read: if adminOf(resource.data.studioId);
   allow write: if false;
  }
  match /{document=**} { allow read, write: if false; }
 }
}
```
Admin SDK는 규칙을 우회하므로 모든 API에서 역할·공방·예약 소유권 재검증. App Check, 요청 제한, 봇 방어, CSRF/XSS 방어, 비밀키 Secret Manager, 최소 권한 IAM. 관리자 조회 쿼리는 studioId 조건 필수. 보안 규칙 및 결제 검증 코드는 실제 구현·테스트 전에는 확정 배포 금지.

관리자 권한 회수는 매 요청 active 확인 및 세션 폐기, 실시간 구독 접근 차단으로 검증한다. 예약 토큰은 URL fragment에서 교환 후 주소에서 제거하고 Referrer-Policy:no-referrer, 민감 페이지 외부 분석 스크립트 금지. 복구 OTP는 짧은 만료·시도 제한·일반화된 응답으로 존재 여부 노출 방지. 환불계좌 변경/취소 등 민감 작업은 단기 추가 인증 또는 운영자 본인 확인. 비밀값 브라우저 영구 저장 금지. 관리자 쓰기 및 결제 Webhook은 서버에서만 수행.

## 23. 미디어·성능·PWA
공방 소개 사진만 사용. 고객 카메라 기능 없음. [기본안] 사진 긴 변 1600px, 500KB 목표, 썸네일 320px/30KB 목표, EXIF 제거. 관리자 업로드는 단일 이미지 저장소(Firebase Storage 우선 후보, 비용 검증 후 확정). Google Drive 이중 저장 제외. 공개 승인 사진만 공개하며 비공개 파일 접근 제한. 목록 lazy loading, 달력 기간별 조회, 실시간 구독 해제, 페이지네이션 30건 기본안. PWA manifest/service worker, 정적 리소스만 캐시, 예약·결제·개인정보 응답 no-store. 오프라인에서 예약 가능 상태로 표시 금지. iOS/Android 실기기 설치·복귀·PG 리다이렉트 검증. 목표: 정상 네트워크 주요 화면 2초 이내 표시, 외부 결제 시간 제외.

## 24. 출력 및 운영 기능
달력 월/주/일, 오늘 예약 명단 A4 인쇄, CSV UTF-8 BOM, 날짜·클래스·상태 필터. CSV 수식 삽입 방지 및 전화번호 마스킹 기본값. 실제 수납액=검증된 결제 합계, 순수납액=수납액-완료 환불액, PG 수수료 별도 표시, 예상 예약액 별도. 회계상 매출 인식과 단순 수납 통계 구분. 입금 확인·환불 대기·알림 실패·대사 큐 우선 표시. 정기 백업과 복구 시험, 관리자 변경 감사 로그. 예약률 분모는 개설 정원, 취소 제외 기준 명시.

## 25. 개인정보 및 안전
개인정보 최소 수집, 목적·보존기간·처리위탁·동의 철회 안내. 필수 예약 처리와 선택 마케팅 동의 분리(마케팅 초기 제외). 결제 및 알림 업체 위탁/국외 이전 여부 검증. 예약 링크는 비밀 정보로 취급. 로그에 전화·토큰·계좌 민감값 기록 금지. 보존 기간은 관련 법령 및 사업자 유형 확인 후 확정, 목적 종료 데이터 삭제 또는 법정 보존 분리. 환불 계좌는 필요한 경우만 제한 접근. 개인정보 요청 처리 및 사고 대응 절차 마련. 실제 고객 데이터로 개발 테스트 금지.

## 26. 비용 및 운영 규모
[가정] 월 300건 예약, 평균 2명, 1인 35,000원, 외부 알림 선택 70%, 예약당 4회 발송이면 월 840건 외부 메시지, 전액 결제 가정 총 거래액 2,100만원. 실제 매출 예측 아님. PG 비용=온라인 거래액×계약 수수료율+기타 계약 비용, 알림 비용=채널별 발송 건수×단가+대체 발송, Firebase 비용=읽기/쓰기/저장/서버/스케줄/트래픽. 무료 범위 우선이나 서버·스케줄·PG·알림은 유료 또는 결제 계정 필요 가능. 예산 알림은 하드 차단이 아님. 비용 한도 초과 시 비핵심 알림 제한 및 운영자 경고, 결제 대사·환불·좌석 반환은 유지. 계약/요금 확인 전 유료 전환 금지.

비용 예시(실제 요금 아님): 온라인 비율 60%, PG 3% 가정 시 378,000원, 외부 메시지 840건×20원=16,800원, 서버 10,000원 가정 합계 404,800원/월. OTP·부가세·가입비·대체 발송·환불 비용 제외. 채널별 단가, PG 계약, Firebase 결제 계정/Storage/스케줄 요구사항을 출시 전 확인한다.

## 27. 테스트 및 완료 기준
| ID | 시나리오 | 기대 결과 |
|---|---|---|
| T01 | 잔여 2석에 2인 요청 동시 2건 | 한 건만 성공 |
| T02 | 예약 버튼 반복 클릭 | 예약 한 건 |
| T03 | 가격 조작 요청 | 서버 거절 |
| T04 | 미결제 만료 작업 반복 | 좌석 한 번 반환 |
| T05 | 입금 신고만 수행 | 확정되지 않음 |
| T06 | 만료 후 입금 | 대사 큐, 자동 확정 금지 |
| T07 | PG 성공 화면 위조 | 확정 불가 |
| T08 | Webhook 중복/역순 | 상태 역행·중복 결제 없음 |
| T09 | 결제 성공 후 통신 끊김 | 조회로 복구 |
| T10 | 결제와 만료 동시 발생 | 초과 예약 없음, 대사 가능 |
| T11 | 변경 대상 만석 | 기존 예약 유지 |
| T12 | 환불 API 실패 | 환불 대기 유지 |
| T13 | 환불 반복 요청 | 누계 초과 없음 |
| T14 | 다른 고객 예약번호 조회 | 접근 차단 |
| T15 | 미승인 Google 계정 | 관리자 차단 |
| T16 | 타 공방 ID 접근 | 차단 |
| T17 | 알림 실패 | 예약 유지, 실패 기록 |
| T18 | 정원 축소/휴무 충돌 | 경고 및 안전 차단 |
| T19 | iOS/Android PWA 및 PG 복귀 | 상태 복구 정상 |
| T20 | 오프라인 제출 | 예약 생성 안 됨 |
| T21 | CSV 한글/수식 입력 | 깨짐·수식 실행 없음 |
| T22 | 실시간 달력 변경 | 새로고침 없이 반영 |
| T23 | 백업 복원 | 데이터 및 정원 대사 일치 |
| T24 | 수동 예약 동시 처리 | 동일 정원 제한 |
| T25 | 정책 변경 후 기존 취소 | 기존 정책 스냅샷 적용 |
| T26 | 내부 알림 선택 | 외부 발송 없음 |
| T27 | 토큰 분실·재발급 | 기존 토큰 폐기 |
테스트 데이터는 가상 고객, PG 샌드박스, 테스트 메시지 수신번호 사용. 출시 전 보안·결제·정원·환불 핵심 테스트 전부 통과, 심각 결함 0건. 실제 계약 및 실기기 검증은 아직 미수행.

| 추가 ID | 시나리오 | 기대 결과 |
|---|---|---|
| T28 | 결제 도중 앱 종료 | 상태 복구 |
| T29 | 승인 후 DB 실패 | 대사 복구 |
| T30 | 금액 불일치 | 확정 차단 |
| T31 | 동일 입금 중복 연결 | 차단 |
| T32 | 과다 입금 | 차액 대사 |
| T33 | 과소 입금 | 확정 보류 |
| T34 | 입금 신고 반복 | 연장 제한 |
| T35 | 미결제 대량 생성 | 요청 제한 |
| T36 | 변경 중 새 일정 마감 | 기존 예약 유지 |
| T37 | 반복 일정 중복 | 중복 차단 |
| T38 | 일괄 취소 | 영향 확인 및 환불 |
| T39 | 알림톡 실패 | 동의 시만 SMS |
| T40 | 발송 결과 불명 | 조회 우선 |
| T41 | 토큰 유출 | 폐기 및 재발급 |
| T42 | 관리자 권한 회수 | 접근 차단 |
| T43 | 개인정보 캐시 | 저장 금지 |
| T44 | 인스타 내부 브라우저 | 예약 및 결제 복귀 |
| T45 | PG 외부 앱 이동 | 상태 복구 |
| T46 | 자정 경계 | 서울 시간 정확 |
| T47 | 단독형 동시 예약 | 한 팀만 성공 |
| T48 | 정책 변경 중 신청 | 재동의 |
| T49 | 환불 중 서버 재시작 | 중복 환불 없음 |
| T50 | PG 장애 | 안전한 복구 |
| T51 | 2단계 예약 뒤로가기 | 입력 유지 |
| T52 | 작품 완성 중복 처리 | 알림 한 번 |
| T53 | 예약 있는 일정 일괄 수정 | 제외 및 경고 |
| T54 | 인원 기준 다음 일정 | 충족 슬롯만 표시 |
| T55 | 공유 자원 준비시간 충돌 | 개설 차단 |

## 28. 개발 순서 및 로드맵
1. PRD 검토 및 미확정 정책 승인.
2. Firebase·PG·알림 업체 계약/비용/샌드박스 검증(인스타 내부 브라우저 포함).
3. 결제·환불·예약 정책 확정.
4. 고객/운영자 디자인 목업 3종 제작 및 선택.
5. 디자인 토큰·리소스 제작.
6. 데이터 모델·보안·관리자 인증.
7. 클래스·일정·정원·운영 달력.
8. 고객 2단계 예약 및 비회원 조회.
9. 동시성·좌석 확보·만료·악용 방지.
10. 계좌이체·PG·대사·변경·취소·환불.
11. 선택형 알림 및 실패 처리.
12. 작품·통계·CSV·PWA.
13. 실제 렌더와 목업 비교·교정.
14. 통합 QA·백업 복구·배포 승인.
각 단계 완료 기준 통과 후 다음 단계. v1.0 F01~36 및 F39~46, v1.1 F37 및 F47, v2.0 F38. 초기 출시에서 결제·알림을 임의로 제외하지 않는다. 계약 불가 시 테스트 모드만 허용하고 운영 출시 보류.

## 29. AI 코딩 규칙 및 변경 관리
- PRD의 확정 요구사항을 임의 삭제하거나 변경하지 않는다. 변경 요청은 영향 화면·기능 ID·데이터·테스트를 기록한다.
- 기능 구현 전 화면 설계와 데이터 계약을 확정하고, 기존 정상 기능 회귀 테스트를 수행한다.
- 디자인은 목업→구성→렌더링→교정 순서. 승인되지 않은 저품질 대체 금지.
- 프론트/백 분리, 환경 변수 예시만 제공, 비밀키 커밋 금지. README·설치·배포·롤백 절차 제공. GAS 사용 금지.
- 결제 및 알림 모의 구현은 테스트 환경에서만 허용하고 운영 환경에서 실제 성공으로 표시하지 않는다.
- 최종 승인 필요: 앱 이름, 클래스 종류/가격/정원, 입금·PG 제한시간, 환불/변경 정책, PG 및 메시지 업체, 비용 예산, 개인정보 보존 기간, 실제 공방 이미지, 최종 디자인. 미확정 값은 기본안이며 운영 배포 전에 승인한다.

### 변경 승인 및 추적
문서 v1.1은 앱 출시 버전 v1.0과 별개다. 사용자 확정: 비회원, Google 관리자, 전액 계좌이체/온라인, 3종 선택 알림, 2단계 예약. 그 외 작품 초기 도입·단독형·60분 확보·30분 연장·저장소·6개 관리자 메뉴는 검토 반영 기본안이며 운영 전 승인. 기능 ID를 삭제/재사용하지 않는다. 구현 PR마다 기능 ID, 화면, API, 데이터, 테스트 ID를 기록한다. F05/F10/F40/F43→C01~03,A02→slots/bookings/holdLocks→T01,T04,T35,T47; F08/F09/F26/F44→C03,A04→payments/refunds/paymentEvents→T07~13,T29~33,T49; F35/F36→C04,A06→works/workEvents→T52; F39→C01,C02→slots/bookings→T51,T54. 나머지 기능도 구현 전 추적표 완성. 운영 배포 승인 전 실제 계약·법률·실기기·보안 테스트를 완료해야 한다.
