# planning.md — Galley

> **확정 사항만.** 왜 그렇게 정했나는 `decisions/`, 오늘 한 일은 `worklog/`, 다음 작업은 `todo/`.
> 이 파일에 맥락·일지를 중복해서 쓰지 않는다.

## 서비스 개요

기술 블로그 초안 파이프라인을 큐로 관리하고, 실행 결과를 사람이 검수·승인한 뒤 발행 준비(Zenn 下書き)까지 끝내는 로컬 대시보드. → [INTENT.md](./INTENT.md)

## 확정된 기술 스택

| #    | 영역                 | 확정                                                 | 근거                                      |
| ---- | -------------------- | ---------------------------------------------------- | ----------------------------------------- |
| ①    | DB 접근 계층         | SQLite + Prisma                                      | decisions/db-access-layer.md              |
| ②    | 파이프라인 실행 위치 | 별도 워커 프로세스(SQLite 폴링·heartbeat)            | decisions/run-location.md (② 변경)        |
| ③    | 큐 동기화 방향       | 파일(주제_큐.md)이 진실, DB 파생 캐시                | decisions/queue-sync-direction.md         |
| ④    | Zenn push            | GitHub 연동 리포 커밋(published:false)               | decisions/zenn-push.md                    |
| ⑤    | ui 스타일            | CSS Modules + 토큰 CSS 변수                          | decisions/ui-style.md                     |
| ⑥    | DnD                  | pragmatic-drag-and-drop (apps/dashboard)             | decisions/dnd-library.md                  |
| ⑦    | 사이드바 접힘 저장   | localStorage                                         | decisions/sidebar-collapse-persistence.md |
| ⑧    | turborepo            | 미도입(pnpm --filter)                                | decisions/turborepo.md                    |
| ⑨    | 시크릿 스캔          | gitleaks (CI + pre-commit)                           | decisions/secret-scanning.md              |
| ⑩    | dashboard 테스트     | vitest + happy-dom + testing-library (ui와 동일)     | decisions/dashboard-testing.md            |
| ⑪    | 레이아웃 실측        | headless Chrome CDP 스크립트 + CI `layout` 잡(병렬)  | decisions/layout-measurement.md           |
| ⑫    | 환경 변수 파일       | 루트 `.env` 하나 (Node 내장 로더)                    | decisions/env-location.md                 |
| ⑬    | 서버 전용 경계       | `server-only` 마커(pipeline 값을 쓰는 대시보드 파일) | decisions/server-only-boundary.md         |
| 공통 | 모노레포             | pnpm (apps/dashboard + galley-ui + @galley/pipeline) | decisions/monorepo.md                     |
| 공통 | UI 기반              | Base UI(헤드리스), shadcn/ui 기각                    | decisions/base-ui-over-shadcn.md          |

## 확정 기능 범위

### 포함 (Phase 1)

- 큐 관리: **큐 1화면 + 탭 4개(대기/후보/보류/완료)**, 순서 변경(DnD), 섹션 이동, `주제_큐.md` 반영, 파일 기준 수동 갱신(큐 헤더 버튼, 자동 적재와 병행 — decisions/queue-sync-direction.md)
- 파이프라인 실행: **7단계**(근거 수집 → 벨로그 본문 → 근거 검증 → 링크드인 → Zenn → 삽화 → 발행정보·썸네일 — 삽화는 2026-11-22 추가, decisions/illustrations.md) 상태 머신 + 승인 게이트(실행→승인 대기→수정 재실행→완료; 실패에서도 수정 재실행 — B2d-2 결정 2026-11-10, decisions/failed-run-rerun.md). **별도 워커 프로세스가 실행**(decisions/run-location.md; 상시 기동은 launchd — docs/worker-setup.md, BW5 완료 2026-11-08). 워커는 실제 단계 구현으로 돌고 Mock 러너는 `NODE_ENV` `test`·`development`만(BS5, decisions/run-execution-model.md §2)
- 모델 어댑터 인터페이스(교체 가능 + 토큰·비용 기록) + **실행별 모델 선택**(모델은 Run 속성, 어댑터 레지스트리, 재실행 ActionBar 모델 Select = 새 시도의 모델 — BM8 완료 2026-11-08 — decisions/model-selection.md)
- **리포 인덱스**: 연결 리포를 워커가 한 번 훑어 분석 글(포인터 ≥ 1)을 SQLite에 캐시, HEAD 변경 시 증분 재인덱싱. 인덱싱 모델 기본 Haiku 4.5(레지스트리 상수) + CLI `--model`. 입력 상한 16KB/20개·160KB/30개. Phase 1-B 진입은 CLI `index <path>`. 주제↔분석 글 자동 연결(키워드·기간, `TopicAnalysisLink` 키는 `topicId`) + 큐 행 "근거 편집" Dialog·"근거 n건"·실행 Dialog 0건 경고(BE12 완료 2026-11-08, 제거는 `dismissed`) (decisions/evidence-collection.md)
- **근거 수집·근거 검증**: 실행마다 분석 글 포인터를 따라 원본 코드 조각을 읽어 EvidenceBundle 생성(snippet은 `DATA_DIR`에만, `posts/<슬러그>/evidence.json`은 포인터만), 본문 입력은 EvidenceBundle뿐. 주제 제목·시리즈명·편 제목은 단계 진입 전 한 곳에서 식별 정보 필터(TD8 결정 2026-11-10 — decisions/title-redact.md). discovered는 키워드 점수만(겹침 필수 + 기간 근접 가중, 글 8·조각 16 — BE9 완료 2026-11-08). 본문 뒤 근거 검증이 주장(정규식 + 서술은 모델)을 대조해 `verification.json`(supported/unsupported/uncertain) — 표시 조건, 실패 아님. 식별 정보 필터 `.galley/redact.json` 한 곳
- **단계 구현(모델 호출)**: 벨로그 본문·링크드인·Zenn 단계는 StepRunner 구현이 ModelAdapter를 부른다. **어투 프롬프트는 `.galley/prompts/{velog,linkedin,zenn}.md`**(리포 파일, 사람 편집)이고 읽은 내용의 해시를 `RunStep.promptHash`에 기록한다(UI 노출 없음 — decisions/tone-prompts.md)
- 실행 이력 SQLite 저장·조회
- 산출물 쓰기: `posts/<슬러그>/` 5개 파일 + 썸네일(설치된 Chrome headless, `ThumbnailRenderer` 뒤 — B3b 결정 변경) + `evidence.json`(포인터)·`verification.json` = 7개 **루트에 최신본**(Run별 이력은 DATA_DIR). **승인 시** 복사·큐 완료 이동(B3a, decisions/run-execution-model.md §1). 파일 이름은 blog 폴더 기존 관례(`<제목>_링크드인.md` 등). 발행정보에 `## 근거` 섹션(EvidenceBundle에서 생성), 소개·태그는 모델 1회
- 화면: TopBar/Sidebar 셸(사용 흐름 순 IA — decisions/navigation.md), 큐(패턴 A·탭 4개), 실행 상세(패턴 B), 실행 이력(패턴 A 표 — galley-ui Table, 2026-11-15)
- 컴포넌트 갤러리(`/design`, 셸 안, A3 이후) — 개발 확인용. 정식 쇼케이스는 Storybook → GitHub Pages(P7c 결정 2026-11-12 — decisions/docs-site.md). (decisions/component-gallery.md)
- **galley-ui npm 배포**(Phase P, 2026-09-15 추가 — 대시보드 B·BM·BE·BS 항목보다 우선; **0.1.0 2026-09-21 · 0.2.0 2026-11-12 · 0.2.1 2026-11-14(첫 CI publish) · 0.3.0 2026-11-15 · 0.4.0 2026-11-15** — `--ui-font-mono`·Avatar·Breadcrumb·Storybook 링크 · Pagination·Table(표현 전용, 로직은 앱 — decisions/table-component.md)·forced-colors 토큰(decisions/forced-colors.md) · disabled 흐린 색 통일(decisions/disabled-style.md)·Button md 32/lg 36(decisions/button-height.md)·Table numeric nowrap; **로드맵은 닫음**(2026-11-15 P7l 재계획 — 새 컴포넌트는 Galley 자리가 생길 때, 1.0은 리허설 뒤 /decide — decisions/ui-roadmap.md); publish는 태그 push → Actions(npm Trusted Publishing, P7b 결정 2026-11-12 — decisions/ci-publish.md)): 라이트+다크 토큰 · 폼·피드백 최소 구색 8개 + `useAwaitDialog`/`useConfirm`/`useAlert`(decisions/confirm-dialog-usage.md) · README · 배포 메타데이터. 배포명 `galley-ui`(unscoped, decisions/package-name.md). 절차는 todo/mvp-todo.md Phase P. [x] **배포됨(2026-09-21, galley-ui@0.1.0 — https://www.npmjs.com/package/galley-ui, 90파일 141.7 kB)**
- **MVP 리허설**(2026-11-15 추가): INTENT 시나리오 1~~3을 실제 리포·실제 모델로 1회 통과해야 Phase 1 완료로 본다. 기능 항목이 다 체크돼도 실측 전엔 미완 — todo MR1~~MR3. **1회 실측 2026-11-16**(pono-api·pono-web 인덱싱, Pono 1편 실행·수정 재실행까지): 흐름은 통과, **근거 검증 판정 잘림(RH1)** 발견 → 수정 뒤 승인(MR2 ③). 후속 RH1~RH12. **MVP 완료(2026-11-29)**: 같은 주제의 11차 실행을 사용자가 "승인 · 사이클 종료"(`approvalKind: closed`, 판정 메모 "결과물이 기대치에 미치지 못함.")로 닫았다 — 큐 → 실행 → 승인 대기 → 수정 재실행 → 승인(판정 기록)까지 루프가 끝까지 돌았고, closed도 MVP 조건의 승인으로 센다(decisions/approval-kinds.md). 발행한 글은 없다(posts·큐 파일 미변경, 주제는 대기에 남음). 글의 문장 결은 이 판정 밖의 과제로 남는다.
- **본문 삽화**(2026-11-16 결정 — decisions/illustrations.md): 소프트 UI v2 삽화 N장 + 일본어 캡션판을 Galley 산출물에 넣는다(RH4). 썸네일도 v2로(RH3). 단계 형태 확정(2026-11-19): 7번째 단계 "삽화"(Zenn 뒤·발행정보 앞). 순서도 바뀜 — 리허설 승인(MR2 ③)을 RH3·RH4 뒤로 미뤄 MVP 완료 판정 앞에 둔다(사용자 2026-11-19).
- **확인 질문**(2026-11-22 결정 — decisions/review-questions.md, todo RH13): 실행이 확인할 곳 2~3개를 규칙으로 골라 묻고(`[확인 필요]` 주석 → 근거 없음), 답(채움/모름/삭제)을 받은 곳만 고친다(이전 본문 입력 + 문단 diff 검사). MVP에 포함 — MVP 완료 기록은 이 뒤. RH5(재실행 입력에 이전 본문)는 여기에 합친다.

### 제외

- 배포·인증·멀티유저 구현 (구조만 유지 — decisions/deploy-readiness.md)
- 자동 공개 발행(velog 공개, Zenn 公開)
- 반응형·모바일 (데스크톱 전용 min-width 1200)
- shadcn/ui, 이모지 아이콘
- 기존 수·토 스케줄 대체 (Phase 2 완료까지 스케줄 유지)

### Phase 2 (예정, 지금 구현 안 함)

- AI 주제 후보 생성 (모델 어댑터 활용)
- Zenn push 실 연동 + 원격 배포 판단 (2026-09-13 범위 재확인 — INTENT 문구 정정, decisions/zenn-push.md 갱신 이력)
- 설정 화면(리포 연결 `/settings/repos` — 인덱싱 상태·재인덱싱·모델·비용, `/settings/prompts`는 `.galley/prompts/*.md` 파일 편집 UI — 저장소를 DB로 바꾸지 않는다), 비용 합계(홈 타일·모델·비용 화면, 인덱싱 비용 포함 — TopBar 칩은 2026-10-04 제거)
- 근거 검증 unsupported 본문 밑줄, discovered 후보 모델 재순위 (evidence-collection)
- **단계별 모델 오버라이드**(스키마는 Phase 1부터 `RunStep.modelId`로 대비 — decisions/model-selection.md)
- 모델 단가·레지스트리 외부화(설정 파일 / provider 가격 API)
- ~~Storybook 실행 환경~~ → 2026-11-12 Storybook 10 + GitHub Pages(decisions/docs-site.md)
- 스케줄을 DB 연동으로 이전할지 판단

## 라우트 (decisions/navigation.md)

| 경로                          | 화면                       | 패턴           | Phase         |
| ----------------------------- | -------------------------- | -------------- | ------------- |
| /                             | 홈(요약 대시보드)          | A 변형(요약형) | 1 (분할)      |
| /queue                        | 큐(탭 대기/후보/보류/완료) | A              | 1             |
| /runs                         | 실행(2분할 상세, ?id=)     | B              | 1             |
| /runs/history                 | 이력(표)                   | A              | 2 (빈 페이지) |
| /publish                      | 발행 대기(글×채널 3)       | A              | 2 (빈 페이지) |
| /settings/repos·model·prompts | 설정 폼                    | A 변형         | 2             |
| /design                       | 컴포넌트 갤러리            | —              | dev 전용      |

- 루트 `/`: **홈(요약 대시보드).** redirect 제거(2026-09-09 결정 변경 — decisions/navigation.md). 사이드바 맨 위 단독 "홈" 항목. 구현 분할: 뼈대+다음 실행 먼저, 승인 대기·최근 실행(B1e)·발행 대기(Phase 2) 뒤.
- 구 경로 /queue/candidates·/queue/done·/runs/active·/publish/zenn·/publish/velog → redirect.
- TopBar 워크스페이스 탭 제거(워크스페이스 개념 폐기).

## 핵심 결정 표 (변경 불가 / 변경 시 decisions에 "결정 변경" 기록)

| 결정                | 요지                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 로컬 우선           | 배포 보류, 가능성만 유지("막지 않기")                                                                                                    |
| 승인 게이트         | 사람 승인 전 공개 발행 코드 없음. Zenn 下書き까지만                                                                                      |
| 클린룸              | 회사 리포 미열람·미복사                                                                                                                  |
| 팀 네이밍           | 역할명 그대로(사람 이름 금지)                                                                                                            |
| ui 경계             | galley-ui는 도메인 단어·next·앱 의존 금지, 공개 배럴만                                                                                   |
| 패키지명            | npm 배포명 `galley-ui`(unscoped — `@galley` 스코프 선점됨), 워크스페이스명도 통일. `@galley/pipeline`은 비공개 유지                      |
| 리포 분리 안 함     | galley-ui는 이 모노레포에서 `packages/ui`째로 배포(`repository.directory`). 두 번째 소비자가 생기면 재검토 — decisions/ui-repo-split.md  |
| 주제 슬러그         | 힌트 뗀 제목에서 첫 실행 때 한 번, 같은 주제의 실행은 승계(주제당 posts 폴더 하나). 완료 주제는 되돌린 뒤 실행 — decisions/topic-slug.md |
| 핵심 모듈 직접 작성 | (a') 실행 상세 2분할 화면(B2c), (b) 모델 어댑터(BM1 완료) — AI는 테스트·리뷰만. (a) 상태 머신에서 2026-09-12 교체                        |

## 미결 질문

- ~~apps/dashboard 단위 테스트 인프라 도입 여부~~ **해소(2026-09-10)** → decisions/dashboard-testing.md(vitest+happy-dom+testing-library, ui와 동일). ~~레이아웃 실측 스크립트 리포 반영~~ **해소(2026-09-10)** → decisions/layout-measurement.md(`apps/dashboard/scripts/verify-layout/`, 수동 `verify:layout`).
- ~~실측 스크립트 CI 통합(2-B)~~ **해소(2026-09-10)** → decisions/layout-measurement.md 결정 변경: CI `layout` 잡을 `verify`와 병렬로 항상 실행 + 실패 시 스크린샷 artifact(A). required check 등록 완료(2026-09-10, 사용자 — decisions/branch-protection.md).
- ~~사이드바 IA 재정비~~ **해소(2026-09-08)** → decisions/navigation.md 확정. layout.md §2~§4·라우트 표·CLAUDE.md·todo AN1~6 반영. 구현은 승인 후 AN1부터.
- ~~공개 리포 상태 확인 2건~~ **해소(2026-09-21, 사용자)**: ① 회사 리포 폴더명은 현행 유지 ② 리포 전체 MIT(루트 README 라이선스 절, decisions/ui-repo-split.md 갱신 이력). 원문 — 공개 리포 상태 확인 2건(2026-09-20, decisions/ui-repo-split.md): ① CLAUDE.md §5·clean-room.md에 적힌 회사 리포 폴더명을 공개 상태에서 그대로 둘지 ② `@galley/pipeline`·`dashboard`(npm 비공개)도 루트 LICENSE(MIT)를 따르는 것이 의도인지. npm 배포(P6) 전에 사용자 판단.
