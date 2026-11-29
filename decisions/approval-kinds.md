# 승인 등급: 승인은 done 하나, 종류는 Run의 필드로

## 결정

**실행 상태 다섯 개(`running | pendingApproval | done | failed | revised`)는 그대로 두고, 승인의 종류를 Run의 두 컬럼에 적는다.**

- `approvalKind`: `publishable` | `closed` (nullable — `done`일 때만 값이 있다)
- `approvalNote`: 사람이 쓴 판정 메모 원문 (nullable — `closed`면 필수, `publishable`이면 선택, 상한 500자)

뜻:

- **publishable** — 그대로 벨로그에 올려도 된다. 지금까지의 승인과 같다: 산출물을 `posts/<슬러그>/`에 복사하고 주제를 큐 파일의 완료 섹션으로 옮긴다.
- **closed** — 루프는 끝까지 돌았으나 발행하지 않고 닫는다. **Run만 닫는다**: blog 폴더에 아무것도 쓰지 않고, 큐 파일과 주제 행도 건드리지 않는다(주제는 큐에 그대로 남는다). 산출물은 `DATA_DIR`에 남는다.

어느 쪽이든 MVP 조건의 "승인"으로 센다. 기각(`failed`)의 의미는 바꾸지 않는다.

승인 게이트는 **등급을 필수로 받는다.** 기본값이 없다 — 등급 없는 승인 요청은 형식 오류(400)다. `closed`인데 메모가 비면 거절한다(`APPROVAL_NOTE_REQUIRED`).

## 이유

- 판정이 실행 기록·대시보드·todo에 같은 값으로 보여야 한다. "승인 게이트가 판정을 기록한다"가 이 프로젝트가 증명하려는 것이라 문서 메모만으로는 부족하다.
- 상태를 늘리지 않는다. 상태 머신의 전이(`approve` → `done`)는 그대로이고, 홈·사이드바의 상태별 개수와 "몇 번 만에 승인됐는가"도 그대로 센다.
- 닫는 이유가 기록에 남아야 한다 — 그래서 `closed`는 메모가 필수다.
- 마이그레이션이 작다(nullable 컬럼 2개).

## closed가 Run만 닫는 이유 (2026-11-29, 사용자 결정)

- 발행하지 않을 글이 `posts/<슬러그>/`에 놓이면 "posts에는 승인본만"이 "posts에는 발행할 글만"과 어긋난다.
- 닫은 주제를 다른 작업(스케줄 작업)이 다시 쓸 때 같은 슬러그 폴더·완료 줄이 겹치지 않는다.

따라서 **closed 승인은 "Galley가 posts에 쓴 승인"이 아니다.** 두 곳이 이를 지킨다.

- 재승인의 덮어쓰기 근거(`approveAndPublishRun`의 직전 승인): `closed` Run은 세지 않는다. 그 폴더는 Galley가 쓴 것이 아닐 수 있다 — 세면 남의 폴더를 덮어쓴다.
- 슬러그 승계(`startRun`의 "승인된 실행의 슬러그 우선"): `closed` Run은 "폴더가 있는 슬러그"로 세지 않는다.

등급이 생기기 전의 승인은 `approvalKind`가 null이다. 전부 posts에 쓴 승인이라 위 두 곳에서 publishable과 같이 센다. 과거 Run에 등급을 채워 넣지 않는다(사람이 내리지 않은 판정을 만들지 않는다) — 화면은 "완료"로 보인다.

## 기각된 대안

- **실행 상태에 여섯 번째 값**(`closed`): 상태별 개수·목록 탭·상태 머신 전이를 전부 다시 정해야 하고, "승인으로 센다"를 곳곳에서 두 값으로 물어야 한다.
- **문서(worklog·planning)에만 판정을 적기**: 실행 기록과 화면에 남지 않는다.
- **기존 승인 호출을 publishable로 간주**: 등급을 고르지 않은 승인이 조용히 "발행 가능"으로 기록된다. 호출부를 전부 명시하도록 고쳤다.
- **closed도 posts 복사·큐 완료 이동**: 위 "closed가 Run만 닫는 이유".
- **closed에서 큐 줄만 완료로**: 완료 줄이 가리키는 슬러그 폴더가 없는 상태가 된다.

## 영향

- 스키마: `Run.approvalKind`·`Run.approvalNote`(마이그레이션 `20261129120000_run_approval_kind`).
- pipeline: `run/approvalKind.ts`(어휘·`resolveApproval`), `approveRun`·`approveAndPublishRun`이 `ApprovalInput`을 필수 인자로 받는다. 실패 코드 `APPROVAL_NOTE_REQUIRED`·`APPROVAL_NOTE_TOO_LONG`. `closed` 결과에는 `postsDir`가 없다.
- API: `POST /api/runs/[id]/approve` 본문 `{ kind, note? }`.
- 화면: 실행 상세 하단에 버튼 둘("승인 · 발행 가능", "승인 · 사이클 종료") — 확인 Dialog 안에서 판정 메모를 받는다(사이클 종료는 필수). 실행 목록·상세·이력의 배지가 등급을 말하고(발행 가능 = 초록, 사이클 종료 = 회색), 상세 헤더에 판정 메모가 보인다.
- decisions/run-execution-model.md "posts는 승인 시 쓴다"는 **publishable 승인**으로 한정된다. decisions/topic-slug.md 규칙 2·4의 "승인된 Run"은 posts에 쓴 승인(publishable·등급 도입 전)이다.
- closed로 닫은 주제는 큐에 남아 다시 실행할 수 있다.

## 결정일

2026-11-29

## 갱신 이력

- 2026-11-29 최초 결정(사용자, 다른 세션에서 정해 전달 — 값·저장 위치·구현 범위). 같은 날 closed의 동작을 물어 "Run만 닫기"로 확정(선택지 3개 중).
