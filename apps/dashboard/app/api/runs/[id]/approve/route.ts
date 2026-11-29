// POST /api/runs/[id]/approve — 승인 대기 실행을 승인(done)한다. 본문 { kind, note? } — 등급은 필수(decisions/approval-kinds.md).
// 승인은 Run 상태 변경일 뿐이다 — 공개 발행은 여기서 일어나지 않는다(decisions/publish-gate.md).
import { approveRunById } from '../../../../../lib/run-commands';
import {
  APPROVE_BODY_HINT,
  fail,
  ok,
  parseApproveBody,
  readJson,
  type RouteContext,
} from '../_shared';

export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const { id } = await context.params;
  const json = await readJson(request);
  const approval = json.ok ? parseApproveBody(json.raw) : null;
  if (approval === null) return fail('INVALID_BODY', APPROVE_BODY_HINT);
  const result = await approveRunById(id, approval);
  if (!result.ok) return fail(result.error.code, result.error.message);
  return ok(result.data);
}
