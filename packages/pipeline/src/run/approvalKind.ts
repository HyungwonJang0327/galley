// 승인 등급 — 승인(done)의 종류와 판정 메모(decisions/approval-kinds.md). 실행 상태(RUN_STATUS)는 그대로 다섯 개이고,
// 승인은 계속 done 하나다. 이 파일은 "어떤 승인인가"의 어휘와 입력 검증만 가진다 — 전이는 상태 머신이 정한다.
// 저장값은 영어, 화면 라벨은 앱이 붙인다(decisions/db-value-language.md). 메모는 사람이 쓴 글이라 원문 그대로.

export const APPROVAL_KIND = {
  /** 그대로 발행해도 된다 — posts 복사·큐 완료 이동까지 한다. */
  publishable: 'publishable',
  /** 루프는 끝까지 돌았으나 발행하지 않고 닫는다 — Run만 닫는다(blog 폴더·큐 파일을 건드리지 않는다). */
  closed: 'closed',
} as const;

export type ApprovalKind = (typeof APPROVAL_KIND)[keyof typeof APPROVAL_KIND];

export function isApprovalKind(value: unknown): value is ApprovalKind {
  return value === APPROVAL_KIND.publishable || value === APPROVAL_KIND.closed;
}

/** 판정 메모 최대 길이(글자). 왜 그렇게 닫았는지 한두 문장이 목적이다. */
export const APPROVAL_NOTE_MAX_CHARS = 500;

/** 승인 명령의 입력 — 등급은 필수다(기본값이 없다). */
export interface ApprovalInput {
  kind: ApprovalKind;
  note?: string;
}

export type ApprovalFailure =
  /** closed인데 메모가 비었다 — 발행하지 않는 이유가 기록에 남아야 한다. */
  'APPROVAL_NOTE_REQUIRED' | 'APPROVAL_NOTE_TOO_LONG';

export type ResolvedApproval =
  { ok: true; kind: ApprovalKind; note: string | null } | { ok: false; code: ApprovalFailure };

/** 입력을 저장할 값으로 — 줄바꿈을 `\n`으로 맞추고 앞뒤 공백을 뗀다. 빈 메모는 null(closed면 거절). */
export function resolveApproval(input: ApprovalInput): ResolvedApproval {
  const note = (input.note ?? '').replace(/\r\n?/g, '\n').trim();
  if (note.length > APPROVAL_NOTE_MAX_CHARS) return { ok: false, code: 'APPROVAL_NOTE_TOO_LONG' };
  if (input.kind === APPROVAL_KIND.closed && note === '')
    return { ok: false, code: 'APPROVAL_NOTE_REQUIRED' };
  return { ok: true, kind: input.kind, note: note === '' ? null : note };
}
