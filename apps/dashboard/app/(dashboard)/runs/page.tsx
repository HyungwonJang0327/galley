// pipeline 런타임 값(INSTRUCTION_MAX_LENGTH)을 쓰므로 서버 전용 마커(decisions/server-only-boundary.md).
import 'server-only';
import { parseRunView, runsHref } from '../../../lib/run-view';
import { getRunList } from '../../../lib/run-list';
import { evidenceFlagText, runListRowView } from '../../../lib/run-list-row';
import { pickActiveId, resolveRunPane } from '../../../lib/run-page';
import {
  APPROVAL_NOTE_MAX_CHARS,
  INSTRUCTION_MAX_LENGTH,
  RUN_STATUS,
  firstUnfinishedStep,
} from '@galley/pipeline';
import {
  Badge,
  Card,
  EmptyState,
  InlineAlert,
  ListRow,
  ListRows,
  PageHeader,
  SplitPane,
} from 'galley-ui';
import {
  canRevise,
  isPendingApproval,
  isRunInProgress,
  runStatusBadge,
  STEP_OPTIONS,
} from '../../../lib/run-labels';
import Link from 'next/link';
import { getRunDetail } from '../../../lib/run-detail';
import { getRunArtifacts, getRunVerificationFlags } from '../../../lib/run-artifacts';
import { getRunReview } from '../../../lib/run-review';
import { getRunSeries } from '../../../lib/run-series';
import { getRunModelChoices } from '../../../lib/run-model-options';
import styles from './page.module.css';
import { RunTimeline } from './RunTimeline';
import { RunPoller } from './RunPoller';
import { RunActionBar } from './RunActionBar';
import { RunReviewPanel } from './RunReviewPanel';
import { RunStepDots } from './RunStepDots';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { filter, selectedId } = parseRunView(params);

  // ?id=가 있으면 상세는 목록과 무관하다 — 둘을 같이 띄운다. 없을 때만 목록 첫 행을 기다려 하나 더.
  const [result, preselected] = await Promise.all([
    getRunList(filter),
    selectedId ? getRunDetail(selectedId) : undefined,
  ]);
  if (!result.ok) {
    return (
      <>
        <PageHeader title="실행" />
        <Card>
          <InlineAlert tone="danger">{result.error.message}</InlineAlert>
        </Card>
      </>
    );
  }
  const { data: lists } = result;
  const activeId = pickActiveId(lists, selectedId);
  // 목록 행의 "근거 없음 n"은 각 Run의 verification.json(DATA_DIR)에서 — 못 읽는 행은 조용히 빠진다.
  // 모델 Select 항목(재실행 ActionBar)은 실행 시작 Dialog와 같은 목록 — 던지지 않는다.
  const [detail, flags, modelChoices] = await Promise.all([
    preselected ?? (activeId ? getRunDetail(activeId) : undefined),
    getRunVerificationFlags(lists),
    getRunModelChoices(),
  ]);
  const pane = resolveRunPane(detail);
  const selected = pane.kind === 'selected' ? pane.run : undefined;
  const headerBadge = selected ? runStatusBadge(selected.status, selected.approvalKind) : undefined;
  // 시리즈 편이면 헤더 아래 한 줄(○○ 시리즈 N/M편 · 이전·다음 편). 못 읽으면 줄만 빠진다.
  // 산출물 미리보기는 성공한 단계의 DATA_DIR 파일 — 폴링(2s)마다 다시 읽지만 로컬 파일 몇 개라 가볍다.
  // 확인 질문(승인 대기)·답 반영 결과(미반영 안내)는 DATA_DIR 파일에서 — 보일 것이 없으면 패널이 빠진다.
  const [series, artifacts, review] = selected
    ? await Promise.all([
        getRunSeries(selected.topicId),
        getRunArtifacts(selected),
        getRunReview(selected.id),
      ])
    : [undefined, undefined, undefined];
  return (
    <>
      <PageHeader title="실행" />
      <Card>
        <SplitPane
          listLabel="실행 목록"
          detailLabel="실행 상세"
          list={
            <ListRows>
              {lists.map((list) => {
                const badge = runStatusBadge(list.status, list.approvalKind);
                const view = runListRowView(list);
                const doneCount = view.dots.filter((d) => d.status === 'done').length;
                const flag = evidenceFlagText(flags[list.id]);
                return (
                  <ListRow
                    key={list.id}
                    leading={
                      <RunStepDots
                        dots={view.dots}
                        label={`단계 진행 ${doneCount}/${view.dots.length}`}
                      />
                    }
                    meta={`${view.lastStep} · ${view.time}`}
                    title={
                      <Link href={runsHref({ ...filter, selectedId: list.id })}>
                        {list.topicTitle}
                      </Link>
                    }
                    trailing={
                      <>
                        {flag === undefined ? null : <span className={styles.flag}>{flag}</span>}
                        <Badge tone={badge.tone} pulse={badge.pulse}>
                          {badge.label}
                        </Badge>
                      </>
                    }
                    isActive={list.id === activeId}
                  />
                );
              })}
            </ListRows>
          }
          header={
            selected &&
            headerBadge && (
              <div className={styles.detailHeaderGroup}>
                <div className={styles.detailHeader}>
                  <h2 className={styles.topicTitle}>{selected.topicTitle}</h2>
                  <span className={styles.attempt}>{selected.attempt}차</span>
                  <Badge tone={headerBadge.tone} pulse={headerBadge.pulse}>
                    {headerBadge.label}
                  </Badge>
                  {/* 이 Run의 모델(decisions/model-selection.md "실행 상세"). 단계가 다른 모델이면 타임라인 줄에 따로 붙는다. */}
                  <span className={styles.model}>{selected.modelLabel}</span>
                </div>
                {/* 승인 판정 메모(decisions/approval-kinds.md) — 사람이 쓴 글 그대로. 닫은 실행은 항상 있다. */}
                {selected.approvalNote === null ? null : (
                  <p className={styles.approvalNote}>
                    <span className={styles.approvalNoteLabel}>판정 메모</span>
                    {selected.approvalNote}
                  </p>
                )}
                {series ? (
                  <p className={styles.series}>
                    <span className={styles.seriesSummary}>{series.summary}</span>
                    {series.previousTitle === undefined ? null : (
                      <span className={styles.seriesNeighbor}>이전 편: {series.previousTitle}</span>
                    )}
                    {series.nextTitle === undefined ? null : (
                      <span className={styles.seriesNeighbor}>다음 편: {series.nextTitle}</span>
                    )}
                  </p>
                ) : null}
              </div>
            )
          }
          footer={
            // 실행이 바뀌면 입력·Dialog 상태를 버린다. 판정(재실행·승인 가능한가, 실패한 단계)은 서버가 한다.
            <RunActionBar
              key={selected?.id ?? 'none'}
              runId={selected?.id ?? ''}
              enabled={selected !== undefined && canRevise(selected.status)}
              approveEnabled={selected !== undefined && isPendingApproval(selected.status)}
              failedStep={
                selected !== undefined && selected.status === RUN_STATUS.failed
                  ? firstUnfinishedStep(selected.steps)
                  : undefined
              }
              steps={STEP_OPTIONS}
              maxLength={INSTRUCTION_MAX_LENGTH}
              approvalNoteMaxLength={APPROVAL_NOTE_MAX_CHARS}
              modelOptions={modelChoices.options}
              runModelId={selected?.modelId}
            />
          }
        >
          {selected ? (
            <>
              {/* 다른 실행을 고르면 폴러를 새로 만든다 — 같은 인스턴스가 "running → 아님" 전환으로
                  오인해 refresh를 한 번 더 부르지 않도록. */}
              <RunPoller key={`poller-${selected.id}`} active={isRunInProgress(selected.status)} />
              {/* 실행이 바뀌면 입력을 버린다(다른 실행의 질문에 같은 id가 있다). key는 형제인 폴러와 겹치지 않게 접두어를 붙인다. */}
              {review ? (
                <RunReviewPanel key={`review-${selected.id}`} runId={selected.id} review={review} />
              ) : null}
              <RunTimeline
                steps={selected.steps}
                artifacts={artifacts}
                runModelId={selected.modelId}
              />
            </>
          ) : pane.kind === 'failed' ? (
            <InlineAlert tone="danger" variant="plain">
              {pane.message}
            </InlineAlert>
          ) : (
            <EmptyState message="선택된 실행이 없습니다." />
          )}
        </SplitPane>
      </Card>
    </>
  );
}
