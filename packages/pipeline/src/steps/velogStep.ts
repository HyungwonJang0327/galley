// 벨로그 본문 단계(velog) — 첫 실제 모델 호출. 입력은 **주제 + EvidenceBundle + 어투 프롬프트 + 수정 지시**뿐이다.
// 리포 경로·분석 글 원문이 들어갈 자리가 입력 타입에 없다(BE11 규칙, CLAUDE.md §5 "요약만으로 본문을 쓰지 않는다").
// 번들은 EvidenceStore(DATA_DIR)에서 `sources.evidence ?? runId`로 읽고, 어투는 `.galley/prompts/velog.md`(BS1),
// 산출물은 ArtifactStore(DATA_DIR)에 직접 쓴다(워커는 artifacts를 저장하지 않는다). 모델은 ctx.modelId로 레지스트리에서
// 고른다(provider를 모른다 — decisions/model-selection.md).
import { StepFailure, type StepContext, type StepResult, type StepRunner } from './StepRunner.ts';
import type { ArtifactStore } from '../artifacts/ArtifactStore.ts';
import type { EvidenceBundle } from '../evidence/bundle.ts';
import type { EvidenceStore } from '../evidence/EvidenceStore.ts';
import type { GenerateResult, ModelAdapter } from '../model/ModelAdapter.ts';
import { loadTonePrompt, type TonePrompt } from '../prompts/tonePrompts.ts';
import { stripTopicHints } from '../queue/normalizeTitle.ts';
import { WRITING_LIMITS, type WritingLimits } from './limits.ts';
import {
  abortable,
  classifyModelError,
  hasStoryLayers,
  renderEvidenceBundle,
  tonePromptFailure,
  unwrapFence,
} from './writing.ts';
import { REVIEW_RESULT_ARTIFACT } from '../review/answerResult.ts';
import { runVelogPatch } from './velogPatch.ts';
import {
  applyVelogSeries,
  renderSeriesScopeLine,
  renderSeriesSystemLine,
  type SeriesStepInfo,
} from './series.ts';

export interface VelogStepDeps {
  store: EvidenceStore;
  /** 산출물 저장소(DATA_DIR) — 뒤 단계가 sources.velog ?? runId로 읽는다. */
  artifacts: ArtifactStore;
  /** 어투 프롬프트 폴더(절대경로) — 조립 루트가 resolveTonePromptsDir로 정해 넘긴다. */
  promptsDir: string;
  /** 레지스트리 조회(모델 id → 어댑터). */
  adapters: { get(id: string): ModelAdapter | undefined };
  limits?: WritingLimits;
}

/** 본문 단계의 입력 전부 — 이 타입 밖의 것은 프롬프트에 들어갈 수 없다(리포 경로·분석 글 원문 자리 없음). */
export interface VelogInput {
  /** 제목은 괄호 힌트를 뗀 것만 프롬프트에 넣는다(힌트의 리포 별칭이 모델에 가지 않게). */
  topic: { title: string; slug: string };
  bundle: EvidenceBundle;
  tone: TonePrompt;
  instruction?: string;
  /** 시리즈 편이면 SYSTEM 머리에 서술 지시 한 줄(편 번호·이전 편 제목). 안내 줄 자체는 코드가 붙인다. */
  series?: SeriesStepInfo;
}

/** 워커에 돌려주는 산출물 이름 — posts/<슬러그>/velog.md(B3a). */
export const VELOG_ARTIFACT = 'velog.md';

const SYSTEM_PREFIX = `당신은 아래 "어투" 규칙대로 기술 블로그 초안을 쓰는 작성자입니다.
- 사실(수치·시점·동작·결정과 그 이유·에피소드)은 오직 사용자 메시지의 "근거 묶음"에 있는 것만 씁니다. 근거에 없는 사실은 지어내지 말고,
  확실하지 않은 것은 그 문단 바로 뒤에 <!-- [확인 필요] 작성자에게 물을 질문 한 문장 — 왜 확인하지 못했는지 한 줄 --> 형식의 주석으로 남깁니다
  (질문과 사유 사이는 공백으로 둘러싼 줄표 "—" 하나. 예: <!-- [확인 필요] 응답 시간이 실제로 얼마나 줄었나요? — 근거에 측정값이 없음 -->).
- 코드·식별자·경로는 어투 규칙대로 일반 이름으로 바꿔 클린룸으로 다시 씁니다. 바꾸는 것은 이름뿐이고 새 사실을 만들지 않습니다.
- 근거 조각에 든 대괄호 치환 표기(예: [COMPANY], [EMAIL], [INTERNAL_URL] 같은 대문자 토큰)는 풀어 쓰지 말고 그대로 둡니다.
- 출력은 마크다운 본문 하나이며, 전체를 코드 펜스로 감싸거나 앞뒤에 설명을 붙이지 않습니다.
- 분량은 본문 2,000~3,000자(코드 제외), 코드 블록 2~4개입니다. 넘치면 주제에서 먼 절부터 줄입니다.
- 번호 절은 주제(이 글의 제목)에 직접 닿는 결정만 둡니다. 보통 3개, 많아도 4개입니다. 주제 밖의 결정은 절을 만들지 않고 한 문장으로만 언급하거나 뺍니다.
- 삽질 기록은 이 글의 주제 안에서 일어난 것만 씁니다.
- 같은 문두를 반복하지 않습니다. "핵심은 …"처럼 코드 블록 뒤에 붙는 정형 문장을 쓰지 않고, 코드 뒤 설명은 그 코드에서 새로 드러나는 점 한두 문장으로 씁니다.

`;

/** 배경 메모가 있을 때만 SYSTEM 머리에 붙는 줄 — 메모가 없는 실행의 프롬프트는 그대로다. */
const BACKGROUND_SYSTEM_LINE = `- 사용자 메시지의 "배경 메모"는 작성자가 직접 적은 사실이며 근거 묶음의 일부입니다. 서론의 시점·조건(언제, 어떤 상황, 기간·규모 같은 숫자)과 작성자의 조건(혼자 만들었는지, 기간, 사용자가 있는지)은 배경 메모를 우선 씁니다. 메모에 없는 조건을 보태지 않습니다.

`;

/**
 * 묶음에 이야기의 재료(배경 메모·작업 문서·커밋 이력)가 있을 때만 SYSTEM 머리에 붙는 서술 규칙(decisions "근거의 층과 순서" 4).
 * 어투 프롬프트 파일(사용자 소유)은 건드리지 않는다 — 여기는 "근거를 어떻게 쓰는가"만 말한다. 재료가 없는 묶음(옛 실행)의 프롬프트는 그대로다.
 */
const STORY_SYSTEM_LINES = `- 근거 묶음은 배경 메모·작업 문서(worklog·decisions)·커밋 이력·코드 조각으로 이뤄집니다. 시점·조건·사건의 전개는 배경 메모 → 작업 문서 → 커밋 이력 순으로 찾고, 코드 조각은 "코드가 어떻게 생겼는지"에 씁니다.
- 첫 문단은 배경 메모·작업 문서·커밋 날짜에서 뽑은 사건 한 장면(언제, 어떤 상황에서, 무슨 일이 있었는지)으로 시작합니다. 제품이나 기능 소개로 시작하지 않습니다.
- "삽질 기록" 같은 시행착오 항목은 "실수 → 발견 → 고침"의 흐름이 작업 문서나 커밋 이력에 실제로 있을 때만 씁니다. 그런 근거가 없으면 항목을 만들지 않고, 지금 코드에 대한 아쉬움은 결과 절의 '아쉬운 것'으로 보냅니다.
- 결과 절의 타임라인(날짜 목록)은 커밋·작업 문서의 날짜에서 4개 이상 뽑아 씁니다. 근거에 있는 날짜가 그보다 적으면 있는 만큼만 쓰고, 날짜를 지어내지 않습니다.
- 작업 문서·커밋 메시지에 나오는 사람 이름과 에이전트 역할 이름은 본문에 옮기지 않습니다.

`;

/** 모델에 보내는 프롬프트 — 테스트·미리보기용으로 공개. system = 어투, user = 주제·지시·요약·근거. */
export function buildVelogPrompt(
  input: VelogInput,
  limits: WritingLimits = WRITING_LIMITS,
): { system: string; prompt: string } {
  const { bundle } = input;
  const lines: string[] = [`# 주제`, stripTopicHints(input.topic.title), ''];
  if (input.instruction !== undefined && input.instruction.trim() !== '') {
    lines.push('# 수정 지시(재실행)', input.instruction.trim(), '');
  }

  const analyses = bundle.analyses ?? [];
  if (analyses.length > 0) {
    lines.push('# 근거 글 요약(인덱스)');
    let used = 0;
    for (const a of analyses) {
      const full = `- [${a.kind}] ${a.title}: ${a.summary}`;
      if (used + full.length > limits.summaryChars) lines.push(`- [${a.kind}] ${a.title}`);
      else {
        lines.push(full);
        used += full.length;
      }
    }
    lines.push('');
  }

  lines.push(...renderEvidenceBundle(bundle, limits));
  lines.push('# 요청', '위 어투 규칙과 근거로 벨로그 본문 초안을 마크다운으로 작성하세요.');
  const seriesLine =
    input.series === undefined
      ? ''
      : `${renderSeriesSystemLine(input.series)}\n${renderSeriesScopeLine(input.series)}\n\n`;
  const hasBackground = bundle.background !== undefined && bundle.background.text.trim() !== '';
  const storyLines = hasStoryLayers(bundle) ? STORY_SYSTEM_LINES : '';
  const backgroundLine = hasBackground ? BACKGROUND_SYSTEM_LINE : '';
  return {
    system: SYSTEM_PREFIX + storyLines + backgroundLine + seriesLine + input.tone.text,
    prompt: lines.join('\n'),
  };
}

export function createVelogStepRunner(deps: VelogStepDeps): StepRunner {
  const limits = deps.limits ?? WRITING_LIMITS;
  return {
    async run(ctx: StepContext): Promise<StepResult> {
      if (ctx.step !== 'velog')
        throw new Error(`velog 단계 러너에 ${ctx.step} 단계가 들어왔다 — 라우팅(BS5) 오류`);
      ctx.signal.throwIfAborted();
      // `(기존 글)` 편은 이미 발행된 글 — 다시 쓰지 않는다(decisions/series.md). 모델을 부르기 전에 멈춘다.
      if (ctx.series?.alreadyPublished === true)
        throw new StepFailure(
          'SERIES_EPISODE_ALREADY_PUBLISHED',
          '이미 발행된 시리즈 편((기존 글))이라 본문을 쓰지 않습니다.',
          false,
        );

      // 답 반영 실행 — 처음부터 다시 쓰지 않고 이전 본문에서 답한 곳만 고친다(velogPatch.ts). 시리즈 줄은 이전 본문에 이미 있다.
      const { patch } = ctx;
      if (patch !== undefined) return runVelogPatch(deps, { ...ctx, patch }, limits);

      const adapter = deps.adapters.get(ctx.modelId);
      if (adapter === undefined)
        throw new StepFailure(
          'VELOG_MODEL_UNKNOWN',
          '이 실행의 모델이 레지스트리에 없습니다.',
          false,
        );
      if (!adapter.available)
        throw new StepFailure('VELOG_MODEL_UNAVAILABLE', '모델 API 키가 .env에 없습니다.', false);

      const tone = await loadTonePrompt(deps.promptsDir, 'velog');
      if (!tone.ok) throw tonePromptFailure(tone);

      // 번들: carried면 그 결과를 만든 Run의 것(sources.evidence), 아니면 이 Run.
      const read = await deps.store.read(ctx.topic.slug, ctx.sources.evidence ?? ctx.runId);
      if (!read.ok) {
        const message =
          read.code === 'EVIDENCE_BUNDLE_MISSING'
            ? '근거 묶음이 없습니다. 근거 수집 단계부터 다시 실행하세요.'
            : read.code === 'EVIDENCE_BUNDLE_UNREADABLE'
              ? '근거 묶음을 읽지 못했습니다(DATA_DIR 권한을 확인하세요).'
              : '근거 묶음 형식이 깨졌습니다. 근거 수집 단계부터 다시 실행하세요.';
        throw new StepFailure(
          read.code === 'EVIDENCE_BUNDLE_MISSING'
            ? 'VELOG_EVIDENCE_MISSING'
            : 'VELOG_EVIDENCE_INVALID',
          message,
          false,
        );
      }
      if (read.bundle.items.length === 0)
        throw new StepFailure(
          'VELOG_EVIDENCE_EMPTY',
          '근거 조각이 0개라 본문을 쓰지 않습니다. 주제에 분석 글을 연결하고 근거 수집부터 다시 실행하세요.',
          false,
        );

      const { system, prompt } = buildVelogPrompt(
        {
          topic: { title: ctx.topic.title, slug: ctx.topic.slug },
          bundle: read.bundle,
          tone: tone.value,
          ...(ctx.instruction !== undefined ? { instruction: ctx.instruction } : {}),
          ...(ctx.series !== undefined ? { series: ctx.series } : {}),
        },
        limits,
      );
      ctx.signal.throwIfAborted();
      let generated: GenerateResult;
      try {
        generated = await abortable(
          adapter.generate({ system, prompt, maxOutputTokens: limits.velogMaxOutputTokens }),
          ctx.signal,
        );
      } catch (error) {
        if (ctx.signal.aborted) throw error; // 워커가 끊은 것 — 실패가 아니라 중단(toStepFailure가 ABORTED로)
        throw classifyModelError(error, 'VELOG_MODEL_FAILED');
      }
      if (generated.truncated)
        throw new StepFailure(
          'VELOG_OUTPUT_TRUNCATED',
          '본문이 출력 상한에서 잘렸습니다. 근거를 줄이거나 출력 상한을 올리세요.',
          false,
        );
      const text = unwrapFence(generated.text.trim()).trim();
      if (text === '')
        throw new StepFailure('VELOG_OUTPUT_EMPTY', '모델이 빈 본문을 돌려줬습니다.', true);
      // 시리즈 편이면 제목 끝 `| 시리즈명 N편`·인용 줄·다음 편 줄을 코드가 붙인다(모델 출력 뒤 후처리).
      const body = ctx.series === undefined ? `${text}\n` : applyVelogSeries(text, ctx.series);
      try {
        await deps.artifacts.write(ctx.topic.slug, ctx.runId, VELOG_ARTIFACT, body);
      } catch (error) {
        throw new StepFailure(
          'VELOG_STORE_WRITE_FAILED',
          '본문을 저장하지 못했습니다(DATA_DIR 설정·권한·용량을 확인하세요).',
          false,
          { cause: error },
        );
      }
      return {
        artifacts: { [VELOG_ARTIFACT]: body },
        tokens: { input: generated.usage.inputTokens, output: generated.usage.outputTokens },
        costUsd: generated.costUsd,
        model: adapter.id,
        promptHash: tone.value.hash,
      };
    },
    async discard(ctx) {
      await deps.artifacts.remove(ctx.topic.slug, ctx.runId, VELOG_ARTIFACT);
      await deps.artifacts.remove(ctx.topic.slug, ctx.runId, REVIEW_RESULT_ARTIFACT);
    },
  };
}
