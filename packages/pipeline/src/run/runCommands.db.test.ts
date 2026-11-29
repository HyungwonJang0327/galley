// 승인·수정 지시·미리보기 통합 테스트(실제 임시 SQLite). 워커 흐름은 PrismaWorkerRepo.db.test가 본다.
import { describe, test, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import type { ModelAdapter } from '../model/ModelAdapter.ts';
import { createModelRegistry } from '../model/ModelRegistry.ts';
import type { ReviewAnswerItem } from '../review/answerSet.ts';
import { answerRun, approveRun, previewRerun, reviseRun } from './runCommands.ts';
import {
  INSTRUCTION_MAX_LENGTH,
  RUN_STATUS,
  STEP_ORDER,
  STEP_ORIGIN,
  STEP_STATUS,
  type RunStatus,
} from './stateMachine.ts';

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));

let dbDir: string;
let prisma: PrismaClient;

beforeAll(async () => {
  dbDir = await mkdtemp(join(tmpdir(), 'galley-run-commands-db-'));
  const url = `file:${join(dbDir, 'test.db')}`;
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: packageRoot,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  });
  prisma = new PrismaClient({ datasources: { db: { url } } });
});

let topicId: string;

beforeEach(async () => {
  await prisma.run.deleteMany();
  await prisma.queueItem.deleteMany();
  topicId = (await prisma.queueItem.create({ data: { title: '무한 스크롤', order: 0 } })).id;
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(dbDir, { recursive: true, force: true });
});

const adapter = (id: string, available: boolean): ModelAdapter => ({
  id,
  label: id,
  provider: 'mock',
  pricing: { inputPerMTok: 0, outputPerMTok: 0 },
  available,
  generate: () => Promise.reject(new Error('명령은 모델을 호출하지 않는다')),
});
const registry = createModelRegistry({
  adapters: [adapter('mock:default', true), adapter('mock:no-key', false)],
  defaultId: 'mock:default',
  indexingDefaultId: 'mock:default',
});
const deps = () => ({ prisma, registry });

const NOW = new Date('2026-09-13T03:00:00Z');

/** 워커가 7단계를 끝낸 Run. 기본은 승인 대기. */
async function finishedRun(status: RunStatus = RUN_STATUS.pendingApproval) {
  const attempts = await prisma.run.count({ where: { topicId } });
  return prisma.run.create({
    data: {
      topicId,
      attempt: attempts + 1,
      topicSlug: '무한-스크롤',
      topicTitle: '무한 스크롤',
      modelId: 'mock:default',
      status,
      finishedAt: status === RUN_STATUS.pendingApproval ? null : NOW,
      steps: {
        createMany: {
          data: STEP_ORDER.map((name, order) => ({ name, order, status: STEP_STATUS.succeeded })),
        },
      },
    },
  });
}

/** 워커가 `failedAt` 단계에서 실패한 Run — 그 앞은 성공, 뒤는 pending. 종결(finishedAt=NOW). */
async function failedRun(failedAt: (typeof STEP_ORDER)[number]) {
  const attempts = await prisma.run.count({ where: { topicId } });
  const at = STEP_ORDER.indexOf(failedAt);
  return prisma.run.create({
    data: {
      topicId,
      attempt: attempts + 1,
      topicSlug: '무한-스크롤',
      topicTitle: '무한 스크롤',
      modelId: 'mock:default',
      status: RUN_STATUS.failed,
      finishedAt: NOW,
      steps: {
        createMany: {
          data: STEP_ORDER.map((name, order) => ({
            name,
            order,
            status:
              order < at
                ? STEP_STATUS.succeeded
                : order === at
                  ? STEP_STATUS.failed
                  : STEP_STATUS.pending,
          })),
        },
      },
    },
  });
}

describe('approveRun', () => {
  test('승인 대기 Run을 done으로 끝낸다', async () => {
    const run = await finishedRun();

    const result = await approveRun(prisma, run.id, { kind: 'publishable' }, NOW);

    expect(result).toMatchObject({ ok: true, run: { id: run.id, status: RUN_STATUS.done } });
    const after = await prisma.run.findUniqueOrThrow({ where: { id: run.id } });
    expect(after.finishedAt).toEqual(NOW);
  });

  test.each([RUN_STATUS.running, RUN_STATUS.done, RUN_STATUS.failed, RUN_STATUS.revised])(
    '%s Run은 승인하지 못한다',
    async (status) => {
      const run = await finishedRun(status);

      expect(await approveRun(prisma, run.id, { kind: 'publishable' })).toEqual({
        ok: false,
        code: 'NOT_PENDING_APPROVAL',
      });
      expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(status);
    },
  );

  test('없는 Run이면 RUN_NOT_FOUND', async () => {
    expect(await approveRun(prisma, 'no-such-run', { kind: 'publishable' })).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });
  });

  test('등급과 메모를 Run에 적는다 — closed는 메모가 없으면 거절하고 Run을 바꾸지 않는다', async () => {
    const run = await finishedRun();

    expect(await approveRun(prisma, run.id, { kind: 'closed' })).toEqual({
      ok: false,
      code: 'APPROVAL_NOTE_REQUIRED',
    });
    expect(await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({
      status: RUN_STATUS.pendingApproval,
      approvalKind: null,
    });

    expect(
      await approveRun(prisma, run.id, { kind: 'closed', note: '발행하지 않음' }, NOW),
    ).toMatchObject({ ok: true });
    expect(await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({
      status: RUN_STATUS.done,
      approvalKind: 'closed',
      approvalNote: '발행하지 않음',
    });
  });

  test('두 번 승인하면 두 번째는 거절된다', async () => {
    const run = await finishedRun();
    await approveRun(prisma, run.id, { kind: 'publishable' });

    expect(await approveRun(prisma, run.id, { kind: 'publishable' })).toEqual({
      ok: false,
      code: 'NOT_PENDING_APPROVAL',
    });
  });
});

describe('reviseRun', () => {
  test('이 Run은 revised로 끝나고 새 Run이 시작 단계부터 queued로 생긴다', async () => {
    const run = await finishedRun();

    const result = await reviseRun(deps(), { runId: run.id, instruction: '도입부를 짧게' }, NOW);

    expect(result).toMatchObject({
      ok: true,
      previous: { id: run.id, status: RUN_STATUS.revised, finishedAt: NOW },
      run: { topicId, attempt: 2, status: RUN_STATUS.running, finishedAt: null },
      plan: { startStep: 'velog', carried: ['evidence'] },
    });
    if (!result.ok) return;

    const created = await prisma.run.findUniqueOrThrow({
      where: { id: result.run.id },
      include: { steps: { orderBy: { order: 'asc' } } },
    });
    expect(created).toMatchObject({
      workerState: 'queued',
      instruction: '도입부를 짧게',
      startStep: 'velog',
    });
    expect(created.steps[0]).toMatchObject({
      name: 'evidence',
      origin: STEP_ORIGIN.carried,
      status: STEP_STATUS.succeeded,
      sourceRunId: run.id,
    });
    expect(created.steps.slice(1).every((s) => s.status === STEP_STATUS.pending)).toBe(true);
  });

  test('단계 Select 지정이 지시 텍스트보다 우선한다', async () => {
    const run = await finishedRun();

    const result = await reviseRun(deps(), {
      runId: run.id,
      startStep: 'zenn',
      instruction: '커밋을 다시 봐',
    });

    expect(result).toMatchObject({ ok: true, plan: { startStep: 'zenn' } });
  });

  test('승인 대기가 아니면 거절하고 아무것도 만들지 않는다', async () => {
    const run = await finishedRun(RUN_STATUS.done);

    expect(await reviseRun(deps(), { runId: run.id, instruction: '' })).toEqual({
      ok: false,
      code: 'NOT_PENDING_APPROVAL',
    });
    expect(await prisma.run.count()).toBe(1);
  });

  test('revised된 Run에 다시 수정 지시하지 못한다 — 새 시도에서 해야 한다', async () => {
    const first = await finishedRun();
    const revised = await reviseRun(deps(), { runId: first.id, instruction: '' });
    if (!revised.ok) throw new Error(revised.code);

    expect(await reviseRun(deps(), { runId: first.id, instruction: '한 번 더' })).toEqual({
      ok: false,
      code: 'NOT_PENDING_APPROVAL',
    });
    expect(await prisma.run.count()).toBe(2);
  });

  test('실패 Run: 시작 단계 기본값 = 실패한 단계, 이 Run은 failed·finishedAt 그대로, 새 Run은 앞 단계를 이어받는다', async () => {
    const run = await failedRun('zenn');
    const later = new Date(NOW.getTime() + 60_000);

    const result = await reviseRun(deps(), { runId: run.id, instruction: '' }, later);

    expect(result).toMatchObject({
      ok: true,
      previous: { id: run.id, status: RUN_STATUS.failed, finishedAt: NOW },
      run: { attempt: 2, status: RUN_STATUS.running },
      plan: { startStep: 'zenn', carried: ['evidence', 'velog', 'verify', 'linkedin'] },
    });
    if (!result.ok) return;
    const created = await prisma.run.findUniqueOrThrow({
      where: { id: result.run.id },
      include: { steps: { orderBy: { order: 'asc' } } },
    });
    expect(created.steps.slice(0, 4).every((s) => s.origin === STEP_ORIGIN.carried)).toBe(true);
    expect(created.steps.slice(4).every((s) => s.status === STEP_STATUS.pending)).toBe(true);
    // 실패 Run은 손대지 않았다(workerId만 비움)
    const previous = await prisma.run.findUniqueOrThrow({ where: { id: run.id } });
    expect(previous).toMatchObject({ status: RUN_STATUS.failed, finishedAt: NOW });
  });

  test('실패 Run: 더 앞 단계는 고를 수 있고, 실패한 단계보다 뒤는 CARRIED_STEP_NOT_SUCCEEDED(아무것도 안 만든다)', async () => {
    const run = await failedRun('verify');

    expect(
      await reviseRun(deps(), { runId: run.id, startStep: 'evidence', instruction: '근거부터' }),
    ).toMatchObject({ ok: true, plan: { startStep: 'evidence', carried: [] } });
    expect(await prisma.run.count()).toBe(2);

    const next = await prisma.run.findFirstOrThrow({ where: { attempt: 2 } });
    await prisma.run.update({
      where: { id: next.id },
      data: { status: RUN_STATUS.failed, finishedAt: NOW },
    });
    await prisma.runStep.updateMany({
      where: { runId: next.id },
      data: { status: STEP_STATUS.failed },
    });
    // attempt 2는 evidence부터 실패 — zenn을 고르면 이어받을 성공 결과가 없다
    expect(await reviseRun(deps(), { runId: next.id, startStep: 'zenn', instruction: '' })).toEqual(
      { ok: false, code: 'CARRIED_STEP_NOT_SUCCEEDED' },
    );
    expect(await prisma.run.count()).toBe(2);
  });

  test('새 Run을 못 만들면 이 Run도 승인 대기로 남는다(한 트랜잭션)', async () => {
    const run = await finishedRun();

    const result = await reviseRun(deps(), {
      runId: run.id,
      instruction: '',
      modelId: 'mock:no-key',
    });

    expect(result).toEqual({ ok: false, code: 'MODEL_UNAVAILABLE' });
    expect(await prisma.run.count()).toBe(1);
    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.pendingApproval,
    );
  });

  test('파일에서 사라진 주제면 수정 지시를 거절하고 이 Run은 승인 대기로 남는다', async () => {
    const run = await finishedRun();
    await prisma.queueItem.update({ where: { id: topicId }, data: { missingSince: new Date() } });

    expect(await reviseRun(deps(), { runId: run.id, instruction: '' })).toEqual({
      ok: false,
      code: 'TOPIC_MISSING_FROM_FILE',
    });
    expect(await prisma.run.count()).toBe(1);
    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.pendingApproval,
    );
  });

  test('지시가 상한을 넘으면 DB를 보지 않고 거절한다', async () => {
    const run = await finishedRun();

    expect(
      await reviseRun(deps(), {
        runId: run.id,
        instruction: 'a'.repeat(INSTRUCTION_MAX_LENGTH + 1),
      }),
    ).toEqual({ ok: false, code: 'INSTRUCTION_TOO_LONG' });
    expect(await prisma.run.count()).toBe(1);
  });

  test('없는 Run이면 RUN_NOT_FOUND', async () => {
    expect(await reviseRun(deps(), { runId: 'no-such-run', instruction: '' })).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });
  });
});

describe('answerRun', () => {
  const comment: ReviewAnswerItem['question'] = {
    id: 'c1',
    source: 'comment',
    question: 'CHECK 제약을 검토했나요?',
    anchor: { paragraph: 12, line: 40 },
  };
  const claim: ReviewAnswerItem['question'] = {
    id: 'u1',
    source: 'unsupported',
    question: '절반으로 줄었다.',
    anchor: { paragraph: 3, line: 7 },
  };
  const originsOf = async (runId: string) =>
    Object.fromEntries(
      (await prisma.runStep.findMany({ where: { runId } })).map((s) => [s.name, s.origin]),
    );

  test('채움이 있으면: 이 Run은 revised, 새 Run은 본문·링크드인·Zenn·발행정보 고침 + 검증 다시 + 나머지 유지, 질문·답을 남긴다', async () => {
    const run = await finishedRun();
    const items: ReviewAnswerItem[] = [
      { question: comment, answer: { id: 'c1', kind: 'fill', text: ' 검토했고 넣지 않았다 ' } },
      { question: claim, answer: { id: 'u1', kind: 'keep' } },
    ];

    const result = await answerRun(deps(), { runId: run.id, items }, NOW);

    expect(result).toMatchObject({
      ok: true,
      previous: { id: run.id, status: RUN_STATUS.revised, finishedAt: NOW },
      run: { topicId, attempt: 2, status: RUN_STATUS.running, finishedAt: null },
      plan: {
        startStep: 'velog',
        fresh: ['verify'],
        patched: ['velog', 'linkedin', 'zenn', 'publishInfo'],
      },
    });
    if (!result.ok) return;

    const created = await prisma.run.findUniqueOrThrow({ where: { id: result.run.id } });
    expect(created).toMatchObject({ workerState: 'queued', instruction: null, startStep: 'velog' });
    expect(JSON.parse(created.reviewAnswers ?? '')).toEqual({
      version: 1,
      items: [
        { question: comment, answer: { id: 'c1', kind: 'fill', text: '검토했고 넣지 않았다' } },
        items[1],
      ],
    });
    expect(await originsOf(created.id)).toEqual({
      evidence: STEP_ORIGIN.carried,
      velog: STEP_ORIGIN.patched,
      verify: STEP_ORIGIN.fresh,
      linkedin: STEP_ORIGIN.patched,
      zenn: STEP_ORIGIN.patched,
      illustration: STEP_ORIGIN.carried,
      publishInfo: STEP_ORIGIN.patched,
    });
  });

  test('모름과 주석 질문의 삭제뿐이면 본문만 고침이고 나머지는 전부 유지다', async () => {
    const run = await finishedRun();

    const result = await answerRun(deps(), {
      runId: run.id,
      items: [
        { question: comment, answer: { id: 'c1', kind: 'delete' } },
        { question: claim, answer: { id: 'u1', kind: 'keep' } },
      ],
    });
    if (!result.ok) throw new Error(result.code);

    const origins = await originsOf(result.run.id);
    expect(origins.velog).toBe(STEP_ORIGIN.patched);
    expect(Object.values(origins).filter((o) => o === STEP_ORIGIN.carried)).toHaveLength(6);
  });

  test('삽화 다시 만들기만 답하면 삽화는 다시, 발행정보는 고침, 글 단계는 유지다', async () => {
    const run = await finishedRun();

    const result = await answerRun(deps(), {
      runId: run.id,
      items: [
        {
          question: {
            id: 'i1',
            source: 'illustration',
            question: 'illust1_feed',
            anchor: { paragraph: 5, line: 12 },
          },
          answer: { id: 'i1', kind: 'redo' },
        },
      ],
    });
    if (!result.ok) throw new Error(result.code);

    expect(await originsOf(result.run.id)).toEqual({
      evidence: STEP_ORIGIN.carried,
      velog: STEP_ORIGIN.patched,
      verify: STEP_ORIGIN.carried,
      linkedin: STEP_ORIGIN.carried,
      zenn: STEP_ORIGIN.carried,
      illustration: STEP_ORIGIN.fresh,
      publishInfo: STEP_ORIGIN.patched,
    });
  });

  test('근거 없음 문장을 빼는 삭제는 글 내용이 바뀌므로 검증을 다시 돈다', async () => {
    const run = await finishedRun();

    const result = await answerRun(deps(), {
      runId: run.id,
      items: [{ question: claim, answer: { id: 'u1', kind: 'delete' } }],
    });
    if (!result.ok) throw new Error(result.code);

    expect((await originsOf(result.run.id)).verify).toBe(STEP_ORIGIN.fresh);
  });

  test.each([RUN_STATUS.failed, RUN_STATUS.done, RUN_STATUS.revised])(
    '%s Run에는 답하지 못하고 아무것도 만들지 않는다',
    async (status) => {
      const run = await finishedRun(status);

      const result = await answerRun(deps(), {
        runId: run.id,
        items: [{ question: claim, answer: { id: 'u1', kind: 'keep' } }],
      });

      expect(result).toEqual({ ok: false, code: 'NOT_PENDING_APPROVAL' });
      expect(await prisma.run.count()).toBe(1);
    },
  );

  test('답이 없거나 형식이 어긋나면 DB를 보지 않고 거절한다', async () => {
    expect(await answerRun(deps(), { runId: 'nope', items: [] })).toEqual({
      ok: false,
      code: 'ANSWERS_EMPTY',
    });
    expect(
      await answerRun(deps(), {
        runId: 'nope',
        items: [{ question: comment, answer: { id: 'c1', kind: 'fill', text: ' ' } }],
      }),
    ).toEqual({ ok: false, code: 'ANSWER_INVALID' });
  });

  test('없는 Run이면 RUN_NOT_FOUND, 새 Run을 못 만들면 이 Run도 승인 대기로 남는다', async () => {
    const items: ReviewAnswerItem[] = [{ question: claim, answer: { id: 'u1', kind: 'keep' } }];
    expect(await answerRun(deps(), { runId: 'nope', items })).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });

    const run = await finishedRun();
    const result = await answerRun(deps(), { runId: run.id, items, modelId: 'mock:nope' });
    expect(result).toEqual({ ok: false, code: 'UNKNOWN_MODEL' });
    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.pendingApproval,
    );
    expect(await prisma.run.count()).toBe(1);
  });
});

describe('previewRerun', () => {
  test('다시 도는 단계와 carried 출처를 준다', async () => {
    const run = await finishedRun();

    const result = await previewRerun(prisma, { runId: run.id, instruction: '문장을 짧게' });

    expect(result).toEqual({
      ok: true,
      preview: {
        plan: { startStep: 'velog', fresh: STEP_ORDER.slice(1), carried: ['evidence'] },
        sources: { evidence: run.id },
      },
    });
  });

  test('같은 입력이면 미리보기와 실제 수정 지시의 fresh·carried·출처가 정확히 일치한다', async () => {
    // 두 번째 시도(verify부터)까지 만들어 두어 출처 승계가 걸리게 한다.
    const first = await finishedRun();
    const second = await reviseRun(deps(), {
      runId: first.id,
      startStep: 'verify',
      instruction: '',
    });
    if (!second.ok) throw new Error(second.code);
    await prisma.run.update({
      where: { id: second.run.id },
      data: { status: RUN_STATUS.pendingApproval },
    });
    await prisma.runStep.updateMany({
      where: { runId: second.run.id },
      data: { status: STEP_STATUS.succeeded },
    });

    const input = {
      runId: second.run.id,
      instruction: '링크드인 톤을 바꿔',
      startStep: 'linkedin' as const,
    };
    const preview = await previewRerun(prisma, input);
    const revised = await reviseRun(deps(), input);
    if (!preview.ok || !revised.ok) throw new Error('둘 다 성공해야 한다');

    expect(revised.plan).toEqual(preview.preview.plan);

    const steps = await prisma.runStep.findMany({
      where: { runId: revised.run.id },
      orderBy: { order: 'asc' },
    });
    const carried = steps.filter((s) => s.origin === STEP_ORIGIN.carried).map((s) => s.name);
    const fresh = steps.filter((s) => s.origin === STEP_ORIGIN.fresh).map((s) => s.name);
    expect(carried).toEqual([...preview.preview.plan.carried]);
    expect(fresh).toEqual([...preview.preview.plan.fresh]);
    expect(
      Object.fromEntries(
        steps.filter((s) => s.sourceRunId !== null).map((s) => [s.name, s.sourceRunId]),
      ),
    ).toEqual(preview.preview.sources);
    // 승계가 실제로 걸렸는지: evidence·velog는 첫 Run, verify는 두 번째 Run.
    expect(preview.preview.sources).toEqual({
      evidence: first.id,
      velog: first.id,
      verify: second.run.id,
    });
  });

  test('실패 Run의 미리보기는 실패한 단계가 기본값이고, 뒤 단계 지정은 거절한다(수정 지시와 같은 규칙)', async () => {
    const run = await failedRun('linkedin');

    expect(await previewRerun(prisma, { runId: run.id, instruction: '' })).toMatchObject({
      ok: true,
      preview: { plan: { startStep: 'linkedin', carried: ['evidence', 'velog', 'verify'] } },
    });
    // 지시에 근거 키워드가 있어도 실패에서는 자동 규칙을 쓰지 않는다 — 기본값은 실패한 단계
    expect(
      await previewRerun(prisma, { runId: run.id, instruction: '커밋을 다시 봐' }),
    ).toMatchObject({
      ok: true,
      preview: { plan: { startStep: 'linkedin' } },
    });
    expect(
      await previewRerun(prisma, { runId: run.id, startStep: 'publishInfo', instruction: '' }),
    ).toEqual({ ok: false, code: 'CARRIED_STEP_NOT_SUCCEEDED' });
    expect(
      await previewRerun(prisma, { runId: run.id, startStep: 'velog', instruction: '' }),
    ).toMatchObject({ ok: true, preview: { plan: { startStep: 'velog', carried: ['evidence'] } } });
  });

  test('없는 Run·너무 긴 지시는 거절한다', async () => {
    const run = await finishedRun();

    expect(await previewRerun(prisma, { runId: 'no-such-run', instruction: '' })).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });
    expect(
      await previewRerun(prisma, {
        runId: run.id,
        instruction: 'a'.repeat(INSTRUCTION_MAX_LENGTH + 1),
      }),
    ).toEqual({ ok: false, code: 'INSTRUCTION_TOO_LONG' });
  });
});
