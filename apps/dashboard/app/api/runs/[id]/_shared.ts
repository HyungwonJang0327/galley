// /api/runs/[id]/* 핸들러들이 같이 쓰는 것 — 응답 봉투, 본문 파싱, 코드→HTTP 상태.
// 상태 표는 decisions/error-handling.md "HTTP 상태 매핑": 형식 400 · 없음 404 · 상태 충돌 409 · 그 밖 500.
import 'server-only';
import {
  APPROVAL_NOTE_MAX_CHARS,
  INSTRUCTION_MAX_LENGTH,
  isApprovalKind,
  isStepName,
  type ApprovalInput,
  type StepName,
} from '@galley/pipeline';
import type {
  RunAnswerErrorCode,
  RunApproveErrorCode,
  RunRerunPlanErrorCode,
  RunReviseErrorCode,
} from '../../../../lib/run-commands';
import type {
  RunIllustrationErrorCode,
  RunThumbnailErrorCode,
} from '../../../../lib/run-artifacts';
import type { ReviewAnswerInput } from '../../../../lib/run-review';

/** Next 16 동적 라우트 — `params`는 Promise다. */
export type RouteContext = { params: Promise<{ id: string }> };

/** 핸들러들이 낼 수 있는 코드 전부. 어댑터에 코드가 늘면 아래 표가 타입으로 깨진다. */
export type ErrorCode =
  | 'INVALID_BODY'
  | RunApproveErrorCode
  | RunReviseErrorCode
  | RunAnswerErrorCode
  | RunRerunPlanErrorCode
  | RunThumbnailErrorCode
  | RunIllustrationErrorCode;

const STATUS_OF: Record<ErrorCode, number> = {
  INVALID_BODY: 400,
  INSTRUCTION_TOO_LONG: 400,
  UNKNOWN_MODEL: 400,
  MODEL_UNAVAILABLE: 400,
  RUN_NOT_FOUND: 404,
  NOT_PENDING_APPROVAL: 409,
  // 승인 등급 — 닫는 승인에 메모 없음·메모 길이는 형식 오류.
  APPROVAL_NOTE_REQUIRED: 400,
  APPROVAL_NOTE_TOO_LONG: 400,
  NOT_LATEST_ATTEMPT: 409,
  CARRIED_STEP_NOT_SUCCEEDED: 409,
  // 수정 지시의 주제 가드 — 다시 돌려도 승인이 거절할 주제(완료·파일에서 사라짐). 적재 실패는 500.
  TOPIC_ALREADY_DONE: 409,
  TOPIC_MISSING_FROM_FILE: 409,
  QUEUE_RELOAD_FAILED: 500,
  // 승인의 발행 준비(B3a) — 산출물·큐·폴더 상태가 맞지 않음은 충돌(409), 설정·쓰기 실패는 500.
  ARTIFACT_MISSING: 409,
  PUBLISH_TITLE_MISSING: 409,
  TOPIC_NOT_IN_QUEUE: 409,
  INVALID_COMPLETION: 409,
  POSTS_DIR_EXISTS: 409,
  POSTS_WRITE_FAILED: 500,
  BLOG_DIR_MISSING: 500,
  DATA_DIR_MISSING: 500,
  RUN_APPROVE_FAILED: 500,
  RUN_REVISE_FAILED: 500,
  RUN_RERUN_PLAN_FAILED: 500,
  // 확인 질문의 답 — 형식(빈 답·빈 채움·길이) 400, 질문 목록이 그새 바뀜·본문 없음 409, 설정·그 밖 500.
  ANSWERS_EMPTY: 400,
  ANSWERS_TOO_MANY: 400,
  ANSWER_INVALID: 400,
  ANSWER_TOO_LONG: 400,
  REVIEW_QUESTION_UNKNOWN: 409,
  REVIEW_QUESTIONS_MISSING: 409,
  RUN_ANSWER_FAILED: 500,
  // 썸네일 GET(B2e) — 파일 없음은 404(이미지 요청이라 브라우저가 깨진 이미지로 보인다), 읽기 실패는 500.
  THUMBNAIL_MISSING: 404,
  THUMBNAIL_UNREADABLE: 500,
  RUN_THUMBNAIL_FAILED: 500,
  // 삽화 GET — 썸네일과 같은 규칙(번호가 범위 밖인 것도 없음 404).
  ILLUSTRATION_MISSING: 404,
  ILLUSTRATION_UNREADABLE: 500,
  RUN_ILLUSTRATION_FAILED: 500,
};

export function fail(code: ErrorCode, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status: STATUS_OF[code] });
}

export function ok(data: unknown, status = 200): Response {
  return Response.json({ ok: true, data }, { status });
}

export const APPROVE_BODY_HINT = `kind("publishable" | "closed")가 필요합니다. note(문자열, ${APPROVAL_NOTE_MAX_CHARS}자 이하)는 closed일 때 필수입니다.`;

/** 승인 본문. 형식만 본다 — 등급은 필수이고 기본값이 없다(메모 필수·길이는 pipeline이 거절한다). */
export function parseApproveBody(raw: unknown): ApprovalInput | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { kind, note } = raw as Record<string, unknown>;
  if (!isApprovalKind(kind)) return null;
  if (note !== undefined && typeof note !== 'string') return null;
  return note === undefined ? { kind } : { kind, note };
}

export interface RerunBody {
  instruction: string;
  startStep?: StepName;
  modelId?: string;
}

export const RERUN_BODY_HINT = `instruction(문자열, ${INSTRUCTION_MAX_LENGTH}자 이하)이 필요합니다. startStep(단계 이름)·modelId는 선택입니다.`;

/**
 * 수정 지시·미리보기 본문. 형식만 본다(길이 상한은 pipeline이 같은 상수로 거절한다 — 여기서
 * 한 번 더 자르지 않아 두 층의 답이 어긋나지 않게).
 */
export function parseRerunBody(raw: unknown, allowModel: boolean): RerunBody | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { instruction, startStep, modelId } = raw as Record<string, unknown>;
  if (typeof instruction !== 'string') return null;
  if (startStep !== undefined && (typeof startStep !== 'string' || !isStepName(startStep))) {
    return null;
  }
  if (modelId !== undefined && (!allowModel || typeof modelId !== 'string')) return null;

  const body: RerunBody = { instruction };
  if (startStep !== undefined) body.startStep = startStep;
  if (modelId !== undefined) body.modelId = modelId;
  return body;
}

export const ANSWER_BODY_HINT =
  'answers(배열)가 필요합니다. 항목은 { id, kind: "fill" | "keep" | "delete" | "redo", text? } — text는 fill일 때만.';

/** 확인 질문의 답 본문. 형식만 본다(빈 답·빈 채움·길이·중복은 pipeline이 거절한다). */
export function parseAnswerBody(raw: unknown): ReviewAnswerInput[] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { answers } = raw as Record<string, unknown>;
  if (!Array.isArray(answers)) return null;
  const out: ReviewAnswerInput[] = [];
  for (const entry of answers as unknown[]) {
    if (typeof entry !== 'object' || entry === null) return null;
    const { id, kind, text } = entry as Record<string, unknown>;
    if (typeof id !== 'string') return null;
    if (kind === 'fill') {
      if (typeof text !== 'string') return null;
      out.push({ id, kind, text });
    } else if (kind === 'keep' || kind === 'delete' || kind === 'redo') {
      out.push({ id, kind });
    } else return null;
  }
  return out;
}

export async function readJson(
  request: Request,
): Promise<{ ok: true; raw: unknown } | { ok: false }> {
  try {
    return { ok: true, raw: await request.json() };
  } catch {
    return { ok: false };
  }
}
