import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const { approveAndPublishRun, reviseRun, answerRun, previewRerun, createModelRegistryFromEnv } =
  vi.hoisted(() => ({
    approveAndPublishRun: vi.fn(),
    answerRun: vi.fn(),
    reviseRun: vi.fn(),
    previewRerun: vi.fn(),
    createModelRegistryFromEnv: vi.fn(() => ({ registry: true })),
  }));

// 실제 SQLite·파일은 pipeline 테스트가 본다. 여기서는 코드→문구, 날짜 직렬화, 예외 봉투, 스토어 조립만.
vi.mock('@galley/pipeline', () => ({
  prisma: {},
  approveAndPublishRun,
  reviseRun,
  answerRun,
  previewRerun,
  createModelRegistryFromEnv,
  resolveDataDir: (env: { DATA_DIR?: string }) =>
    env.DATA_DIR ? { ok: true, dir: env.DATA_DIR } : { ok: false, code: 'DATA_DIR_MISSING' },
  LocalFsArtifactStore: class {
    constructor(public dir: string) {}
  },
  LocalFsEvidenceStore: class {
    constructor(public dir: string) {}
  },
  LocalFsPostsWriter: class {
    constructor(public dir: string) {}
  },
  LocalFsReplacedStore: class {
    constructor(public dir: string) {}
  },
  LocalFsStorage: class {
    constructor(public dir: string) {}
  },
}));

// 재적재 자체(파일 → DB)는 queue-data·pipeline 테스트가 본다. 여기서는 순서와 실패 처리만.
const { getQueueSections } = vi.hoisted(() => ({ getQueueSections: vi.fn() }));
vi.mock('./queue-data', () => ({ getQueueSections }));

// 질문 목록 읽기는 run-review 테스트가 본다. 여기서는 순서·코드→문구만.
const { resolveReviewAnswers } = vi.hoisted(() => ({ resolveReviewAnswers: vi.fn() }));
vi.mock('./run-review', () => ({ resolveReviewAnswers }));

import { answerRunById, approveRunById, planRerunById, reviseRunById } from './run-commands';

const RUN = {
  id: 'run_2',
  topicId: 'topic_1',
  attempt: 2,
  topicSlug: '무한-스크롤',
  topicTitle: '무한 스크롤',
  status: 'running',
  modelId: 'mock',
  startedAt: new Date('2026-09-13T03:00:00.000Z'),
  finishedAt: null,
};
const PREVIOUS = {
  ...RUN,
  id: 'run_1',
  attempt: 1,
  status: 'revised',
  finishedAt: new Date('2026-09-13T03:00:00.000Z'),
};
const PLAN = { startStep: 'velog', fresh: ['velog', 'verify'], carried: ['evidence'] };

beforeEach(() => {
  getQueueSections.mockResolvedValue({
    ok: true,
    data: { waiting: [], candidate: [], hold: [], done: [] },
  });
});

afterEach(() => {
  getQueueSections.mockReset();
  approveAndPublishRun.mockReset();
  reviseRun.mockReset();
  previewRerun.mockReset();
  vi.unstubAllEnvs();
});

describe('approveRunById', () => {
  beforeEach(() => {
    vi.stubEnv('BLOG_DIR', '/blog');
    vi.stubEnv('DATA_DIR', '/data');
  });

  it('BLOG_DIR·DATA_DIR로 스토어를 조립해 넘기고, 종결 시각·posts 폴더를 돌려준다', async () => {
    approveAndPublishRun.mockResolvedValue({
      ok: true,
      run: { ...PREVIOUS, status: 'done' },
      postsDir: '/blog/posts/무한-스크롤',
      files: ['a.md'],
      replaced: ['옛_제목.md'],
      replacedDir: '/data/replaced/무한-스크롤/run_1',
      leftover: ['옛_제목_zenn.md'],
    });

    const result = await approveRunById('run_1', { kind: 'publishable' });

    expect(result).toEqual({
      ok: true,
      data: expect.objectContaining({
        id: 'run_1',
        status: 'done',
        startedAt: '2026-09-13T03:00:00.000Z',
        finishedAt: '2026-09-13T03:00:00.000Z',
        approvalKind: 'publishable',
        postsDir: '/blog/posts/무한-스크롤',
        // 옮긴 것·못 옮긴 것을 그대로 전한다 — 화면이 "폴더에 옛 파일이 남았다"를 안내할 근거.
        replaced: ['옛_제목.md'],
        replacedDir: '/data/replaced/무한-스크롤/run_1',
        leftover: ['옛_제목_zenn.md'],
      }),
    });
    expect(approveAndPublishRun).toHaveBeenCalledWith(
      expect.objectContaining({
        prisma: {},
        artifacts: expect.objectContaining({ dir: '/data' }),
        evidence: expect.objectContaining({ dir: '/data' }),
        replaced: expect.objectContaining({ dir: '/data' }),
        posts: expect.objectContaining({ dir: '/blog' }),
        storage: expect.objectContaining({ dir: '/blog' }),
      }),
      'run_1',
      { kind: 'publishable' },
    );
  });

  it('닫는 승인(closed)은 등급·메모를 그대로 넘기고, 결과에 posts 폴더가 없다', async () => {
    approveAndPublishRun.mockResolvedValue({
      ok: true,
      run: { ...PREVIOUS, status: 'done' },
      files: [],
      replaced: [],
      leftover: [],
    });

    const result = await approveRunById('run_1', { kind: 'closed', note: '발행하지 않음' });

    expect(result).toMatchObject({ ok: true, data: { approvalKind: 'closed', replaced: [] } });
    expect(result.ok && 'postsDir' in result.data).toBe(false);
    expect(approveAndPublishRun).toHaveBeenCalledWith(expect.anything(), 'run_1', {
      kind: 'closed',
      note: '발행하지 않음',
    });
  });

  it('닫는 승인에 메모가 없으면 APPROVAL_NOTE_REQUIRED와 한국어 문구', async () => {
    approveAndPublishRun.mockResolvedValue({ ok: false, code: 'APPROVAL_NOTE_REQUIRED' });

    expect(await approveRunById('run_1', { kind: 'closed' })).toEqual({
      ok: false,
      error: {
        code: 'APPROVAL_NOTE_REQUIRED',
        message: '발행하지 않고 닫을 때는 판정 메모가 필요합니다.',
      },
    });
  });

  it('BLOG_DIR이 없으면 부르지 않고 BLOG_DIR_MISSING, DATA_DIR이 규칙에 어긋나면 DATA_DIR_MISSING', async () => {
    vi.stubEnv('BLOG_DIR', '');
    expect(await approveRunById('run_1', { kind: 'publishable' })).toMatchObject({
      ok: false,
      error: { code: 'BLOG_DIR_MISSING' },
    });
    vi.stubEnv('BLOG_DIR', '/blog');
    vi.stubEnv('DATA_DIR', '');
    expect(await approveRunById('run_1', { kind: 'publishable' })).toMatchObject({
      ok: false,
      error: { code: 'DATA_DIR_MISSING', message: expect.stringContaining('DATA_DIR_MISSING') },
    });
    expect(approveAndPublishRun).not.toHaveBeenCalled();
  });

  it('승인 대기가 아니면 한국어 문구를 붙인다', async () => {
    approveAndPublishRun.mockResolvedValue({ ok: false, code: 'NOT_PENDING_APPROVAL' });

    expect(await approveRunById('run_1', { kind: 'publishable' })).toEqual({
      ok: false,
      error: { code: 'NOT_PENDING_APPROVAL', message: expect.stringContaining('승인 대기') },
    });
  });

  it('발행 준비 실패 코드는 detail을 문구에 끼운다', async () => {
    approveAndPublishRun.mockResolvedValue({
      ok: false,
      code: 'ARTIFACT_MISSING',
      detail: 'zenn.md',
    });
    expect(await approveRunById('run_1', { kind: 'publishable' })).toEqual({
      ok: false,
      error: { code: 'ARTIFACT_MISSING', message: expect.stringContaining('zenn.md') },
    });

    approveAndPublishRun.mockResolvedValue({
      ok: false,
      code: 'POSTS_DIR_EXISTS',
      detail: '/blog/posts/x',
    });
    expect(await approveRunById('run_1', { kind: 'publishable' })).toMatchObject({
      error: { code: 'POSTS_DIR_EXISTS', message: expect.stringContaining('/blog/posts/x') },
    });

    approveAndPublishRun.mockResolvedValue({
      ok: false,
      code: 'TOPIC_NOT_IN_QUEUE',
      detail: 'done',
    });
    expect(await approveRunById('run_1', { kind: 'publishable' })).toMatchObject({
      error: { message: expect.stringContaining('이미 완료') },
    });
  });

  it('던져지면 RUN_APPROVE_FAILED로 감싼다', async () => {
    approveAndPublishRun.mockRejectedValue(new Error('SQLITE_BUSY'));

    expect(await approveRunById('run_1', { kind: 'publishable' })).toEqual({
      ok: false,
      error: { code: 'RUN_APPROVE_FAILED', message: expect.stringContaining('SQLITE_BUSY') },
    });
  });
});

describe('reviseRunById', () => {
  it('직전·새 실행과 계획을 직렬화해 돌려준다', async () => {
    reviseRun.mockResolvedValue({ ok: true, previous: PREVIOUS, run: RUN, plan: PLAN });

    const result = await reviseRunById({ runId: 'run_1', instruction: '짧게', startStep: 'velog' });

    expect(result).toEqual({
      ok: true,
      data: {
        previous: expect.objectContaining({ id: 'run_1', status: 'revised' }),
        run: expect.objectContaining({ id: 'run_2', attempt: 2, finishedAt: null }),
        plan: PLAN,
      },
    });
    expect(reviseRun).toHaveBeenCalledWith(
      { prisma: {}, registry: { registry: true } },
      { runId: 'run_1', instruction: '짧게', startStep: 'velog' },
    );
  });

  it.each([
    ['NOT_LATEST_ATTEMPT', '최신 시도'],
    ['CARRIED_STEP_NOT_SUCCEEDED', '앞 단계'],
    ['INSTRUCTION_TOO_LONG', '너무 깁니다'],
    ['MODEL_UNAVAILABLE', 'API 키'],
    ['TOPIC_ALREADY_DONE', '완료 섹션'],
    ['TOPIC_MISSING_FROM_FILE', '줄이 사라졌습니다'],
  ])('%s → 문구에 "%s"', async (code, phrase) => {
    reviseRun.mockResolvedValue({ ok: false, code });

    expect(await reviseRunById({ runId: 'run_1', instruction: '' })).toEqual({
      ok: false,
      error: { code, message: expect.stringContaining(phrase) },
    });
  });

  it('보내기 직전에 큐 파일을 다시 적재한다(주제 가드가 최신 상태를 보게)', async () => {
    reviseRun.mockResolvedValue({ ok: true, previous: PREVIOUS, run: RUN, plan: PLAN });

    await reviseRunById({ runId: 'run_1', instruction: '' });

    expect(getQueueSections).toHaveBeenCalledTimes(1);
    expect(getQueueSections.mock.invocationCallOrder[0]).toBeLessThan(
      reviseRun.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('다시 읽지 못하면 보내지 않는다', async () => {
    getQueueSections.mockResolvedValue({
      ok: false,
      error: { code: 'BLOG_DIR_MISSING', message: '루트 .env에 BLOG_DIR이 없습니다.' },
    });

    expect(await reviseRunById({ runId: 'run_1', instruction: '' })).toEqual({
      ok: false,
      error: {
        code: 'QUEUE_RELOAD_FAILED',
        message: '재실행 전에 큐 파일을 다시 읽지 못했습니다. 루트 .env에 BLOG_DIR이 없습니다.',
      },
    });
    expect(reviseRun).not.toHaveBeenCalled();
  });

  it('던져지면 RUN_REVISE_FAILED로 감싼다', async () => {
    reviseRun.mockRejectedValue(new Error('disk full'));

    expect(await reviseRunById({ runId: 'run_1', instruction: '' })).toMatchObject({
      ok: false,
      error: { code: 'RUN_REVISE_FAILED' },
    });
  });
});

describe('planRerunById', () => {
  it('계획과 출처를 평평한 형태로 돌려준다', async () => {
    previewRerun.mockResolvedValue({
      ok: true,
      preview: { plan: PLAN, sources: { evidence: 'run_1' } },
    });

    expect(await planRerunById({ runId: 'run_1', instruction: '짧게' })).toEqual({
      ok: true,
      data: { ...PLAN, sources: { evidence: 'run_1' } },
    });
    expect(previewRerun).toHaveBeenCalledWith({}, { runId: 'run_1', instruction: '짧게' });
  });

  it('없는 실행이면 문구를 붙인다', async () => {
    previewRerun.mockResolvedValue({ ok: false, code: 'RUN_NOT_FOUND' });

    expect(await planRerunById({ runId: 'x', instruction: '' })).toEqual({
      ok: false,
      error: { code: 'RUN_NOT_FOUND', message: '실행을 찾을 수 없습니다.' },
    });
  });

  it('던져지면 RUN_RERUN_PLAN_FAILED로 감싼다', async () => {
    previewRerun.mockRejectedValue(new Error('boom'));

    expect(await planRerunById({ runId: 'x', instruction: '' })).toMatchObject({
      ok: false,
      error: { code: 'RUN_RERUN_PLAN_FAILED' },
    });
  });
});

describe('answerRunById', () => {
  const ITEMS = [{ question: { id: 'c1' }, answer: { id: 'c1', kind: 'keep' } }];
  const ANSWERS = [{ id: 'c1', kind: 'keep' as const }];

  beforeEach(() => {
    resolveReviewAnswers.mockResolvedValue({ ok: true, items: ITEMS });
  });
  afterEach(() => {
    resolveReviewAnswers.mockReset();
    answerRun.mockReset();
  });

  it('서버가 질문을 붙인 답을 보내고, 직전·새 실행을 직렬화해 돌려준다', async () => {
    answerRun.mockResolvedValue({ ok: true, previous: PREVIOUS, run: RUN, plan: PLAN });

    const result = await answerRunById({ runId: 'run_1', answers: ANSWERS });

    expect(result).toEqual({
      ok: true,
      data: {
        previous: expect.objectContaining({ id: 'run_1', status: 'revised' }),
        run: expect.objectContaining({ id: 'run_2', finishedAt: null }),
        plan: PLAN,
      },
    });
    expect(resolveReviewAnswers).toHaveBeenCalledWith('run_1', ANSWERS);
    expect(answerRun).toHaveBeenCalledWith(
      { prisma: {}, registry: { registry: true } },
      { runId: 'run_1', items: ITEMS },
    );
  });

  it.each([
    ['NOT_PENDING_APPROVAL', '승인 대기'],
    ['ANSWERS_EMPTY', '하나 이상'],
    ['ANSWER_INVALID', '내용을 입력'],
    ['ANSWER_TOO_LONG', '너무 깁니다'],
    ['TOPIC_ALREADY_DONE', '완료 섹션'],
  ])('pipeline의 %s → 문구에 "%s"', async (code, phrase) => {
    answerRun.mockResolvedValue({ ok: false, code });

    expect(await answerRunById({ runId: 'run_1', answers: ANSWERS })).toEqual({
      ok: false,
      error: { code, message: expect.stringContaining(phrase) },
    });
  });

  it('질문을 붙이지 못하면(목록이 바뀜) 보내지 않는다', async () => {
    resolveReviewAnswers.mockResolvedValue({ ok: false, code: 'REVIEW_QUESTION_UNKNOWN' });

    expect(await answerRunById({ runId: 'run_1', answers: ANSWERS })).toEqual({
      ok: false,
      error: { code: 'REVIEW_QUESTION_UNKNOWN', message: expect.stringContaining('새로 고친') },
    });
    expect(answerRun).not.toHaveBeenCalled();
  });

  it('큐 파일을 다시 읽지 못하면 보내지 않는다', async () => {
    getQueueSections.mockResolvedValue({
      ok: false,
      error: { code: 'QUEUE_READ_FAILED', message: '파일 없음' },
    });

    const result = await answerRunById({ runId: 'run_1', answers: ANSWERS });

    expect(result).toMatchObject({ ok: false, error: { code: 'QUEUE_RELOAD_FAILED' } });
    expect(resolveReviewAnswers).not.toHaveBeenCalled();
  });

  it('예외는 RUN_ANSWER_FAILED로 감싼다', async () => {
    answerRun.mockRejectedValue(new Error('SQLITE_BUSY'));

    expect(await answerRunById({ runId: 'run_1', answers: ANSWERS })).toEqual({
      ok: false,
      error: { code: 'RUN_ANSWER_FAILED', message: expect.stringContaining('SQLITE_BUSY') },
    });
  });
});
