# decisions/

**왜 그렇게 정했나**를 기록한다. 확정 목록은 `planning.md`, 오늘 한 일은 `worklog/`.

## 규칙

- 주제별 kebab-case 파일 하나.
- 각 파일 항목: **결정 / 이유 / 기각된 대안 / 결정일 / 갱신 이력**.
- 기존 결정과 충돌하는 새 결정은 **덮어쓰지 않고** "⚠️ 결정 변경 확인 필요"로 표시하고 갱신 이력에 남긴다.
- 날짜는 `date +%Y-%m-%d`로 확인해 쓴다.

## 목록

### 기반 결정

- local-first — 로컬 우선, 배포 보류·가능성 유지
- monorepo — pnpm 모노레포 구조
- base-ui-over-shadcn — Base UI 채택(shadcn 기각)
- clean-room — 회사 코드 미열람·미복사
- publish-gate — 승인 전 공개 발행 금지
- ondemand-execution — 온디맨드 실행(스케줄 유지)
- team-naming — 역할명 그대로(사람 이름 기각)
- core-modules — 직접 작성 핵심 모듈 2개
- model-selection — 모델은 Run 속성(실행별 선택·비용 기록), 어댑터 레지스트리
- evidence-collection — 리포 인덱스 캐시 + 원본 조각(DATA_DIR) + 근거 검증. 파이프라인 6단계
- tone-prompts — 어투 프롬프트는 `.galley/prompts/*.md`, 내용 해시를 RunStep.promptHash에 기록

### 기술 결정 (①~⑨)

- db-access-layer — SQLite + Prisma
- pipeline-execution-location — 같은 프로세스 (⚠️ 2026-09-09 변경 → run-location)
- run-location — 별도 워커 프로세스(SQLite 폴링·heartbeat·중단 재개). 결정 ② 변경
- queue-sync-direction — 파일이 진실, DB 파생 캐시
- zenn-push — GitHub 연동 리포 커밋
- ui-style — CSS Modules + 토큰 변수
- dnd-library — pragmatic-drag-and-drop
- forced-colors — 강제 색상 모드: 토큰을 시스템 색으로 재정의 + Highlight 채움은 forced-color-adjust none + 구조 보정, 실측은 CDP 에뮬레이션
- table-component — Table은 표현 전용 직접 구현, 정렬·필터 로직은 앱(TanStack은 필요 시 앱에)
- disabled-style — 비활성 표현은 토큰 색(muted·bg·border)으로만, opacity 금지(강제 색상·중첩·다크에서 대비 예측 가능)
- button-height — Button md 32(= 폼 컨트롤) + lg 36 옵트인, sm 28 유지
- sidebar-collapse-persistence — localStorage
- turborepo — 미도입
- secret-scanning — gitleaks

### 경계·구조

- layout — 대시보드 레이아웃 스펙
- navigation — 사이드바·TopBar IA(사용 흐름 순), 워크스페이스 제거
- ui-package-boundary — galley-ui 경계 규칙
- confirm-dialog-usage — useConfirm 사용 규칙 6개(버튼 md·확인 즉시 닫힘·children 옵션·Provider 보류·축약 없음·useAlert 추가) — P4-11
- package-name — npm 배포명 `galley-ui`(unscoped, `@galley` 스코프는 선점됨), 워크스페이스명도 통일
- ui-repo-split — galley-ui는 모노레포에서 `packages/ui`째로 배포(git 리포 분리 안 함, `repository.directory`). 재검토 신호·오픈소스 상태 미결 2건
- server-only-boundary — pipeline 값을 쓰는 대시보드 파일은 `import 'server-only'`(클라 번들 유입을 빌드 실패로)
- deploy-readiness — 배포 가능성 유지 규칙
- toolchain-pins — 툴체인 버전 핀·빌드 우회(TS6 고정 등)
- branch-convention — 브랜치 이름(type/scope-desc)·Rebase merge
- branch-protection — main 표준 보호(PR·CI 필수·force-push 금지)
- component-gallery — in-app /design 갤러리(셸 안, A3 이후)
- dashboard-testing — apps/dashboard 단위 테스트(vitest+happy-dom+testing-library, ui와 동일 스택)
- topic-slug — 주제 슬러그(힌트 뗀 제목에서 첫 실행 때 한 번, 같은 주제는 승계, 완료 주제 실행 거절·되돌리기 절차, 재승인 시 직전 파일 정리)
- layout-measurement — 레이아웃 실측 스크립트(headless Chrome CDP, `verify:layout` 수동 실행, CI 통합은 10회 연속 통과 후 별도 결정)
- ui-roadmap — galley-ui 고도화 로드맵(Q1~Q4→1.0)을 닫고 개별 항목만 남김. 새 컴포넌트는 Galley 자리가 생길 때, 1.0은 리허설 뒤 /decide(P7l 재계획)
- illustrations — 본문 삽화(소프트 UI v2, 한국어+일본어 캡션판)를 Galley 산출물에 넣는다. 단계 형태는 착수 시 /decide, 썸네일 v2(RH3)와 한 묶음(RH4)
- review-questions — 확인 질문(규칙으로 2~3개 골라 묻고, 답한 곳만 고친다 — 이전 본문 입력 + 문단 diff 검사). MVP 포함, RH5 합침
- approval-kinds — 승인 등급(승인은 done 하나, 종류는 Run의 approvalKind: publishable | closed + 판정 메모. closed는 Run만 닫는다)
