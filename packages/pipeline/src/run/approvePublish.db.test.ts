// 승인 = posts 복사 + 큐 완료 이동 + Run done — 실제 임시 SQLite·임시 DATA_DIR·임시 blog 폴더로 끝까지 본다.
import { describe, test, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { LocalFsArtifactStore } from '../artifacts/ArtifactStore.ts';
import { LocalFsReplacedStore } from '../artifacts/ReplacedStore.ts';
import type { EvidenceBundle } from '../evidence/bundle.ts';
import { LocalFsEvidenceStore } from '../evidence/EvidenceStore.ts';
import { LocalFsPostsWriter } from '../publish/PostsWriter.ts';
import { importQueueFromFile } from '../queue/importQueue.ts';
import { LocalFsStorage } from '../storage/LocalFsStorage.ts';
import { ILLUSTRATIONS_MANIFEST, illustrationArtifact } from '../steps/illustration.ts';
import { LINKEDIN_ARTIFACT } from '../steps/linkedinStep.ts';
import { createMockStepRunner } from '../steps/MockStepRunner.ts';
import { PUBLISH_ARTIFACT, THUMBNAIL_ARTIFACT } from '../steps/publishInfoStep.ts';
import { VELOG_ARTIFACT } from '../steps/velogStep.ts';
import { VERIFICATION_ARTIFACT } from '../steps/verifyStep.ts';
import { ZENN_ARTIFACT } from '../steps/zennStep.ts';
import { approveAndPublishRun, localDate, type ApprovePublishDeps } from './approvePublish.ts';
import { APPROVAL_NOTE_MAX_CHARS, type ApprovalInput } from './approvalKind.ts';
import {
  RUN_STATUS,
  STEP_ORDER,
  STEP_ORIGIN,
  STEP_STATUS,
  type RunStatus,
} from './stateMachine.ts';

const PUBLISHABLE: ApprovalInput = { kind: 'publishable' };

const packageRoot = fileURLToPath(new URL('../../', import.meta.url));

let root: string;
let prisma: PrismaClient;
let deps: ApprovePublishDeps;
let blogDir: string;
let artifacts: LocalFsArtifactStore;
let evidence: LocalFsEvidenceStore;
let dataDir: string;

const NOW = new Date('2026-09-26T05:00:00Z');
const TODAY = localDate(NOW);
const SLUG = 'infinite-scroll';
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]);
const QUEUE = `# 큐

## 대기

- 무한 스크롤 (spacehome)
- 다른 주제

## 후보

## 보류

## 완료

- 2026-09-01 옛 글 (posts/old)
`;

const BUNDLE: EvidenceBundle = {
  version: 1,
  runId: 'run',
  topicId: 't',
  topicSlug: SLUG,
  collectedAt: NOW.toISOString(),
  items: [
    {
      commit: 'abcdef1234567',
      path: 'src/scroll.ts',
      lineRange: { start: 1, end: 2 },
      date: '2024-03-05T10:00:00+09:00',
      source: 'linked',
      redacted: true,
      truncated: false,
      snippet: 'const SECRET_SNIPPET = 1;',
    },
  ],
  analyses: [{ id: 'a1', kind: 'area', title: 'src 영역', summary: 'SUMMARY_TEXT' }],
  unreadable: 0,
  filtered: true,
};

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'galley-approve-publish-'));
  const url = `file:${join(root, 'test.db')}`;
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: packageRoot,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'ignore',
  });
  prisma = new PrismaClient({ datasources: { db: { url } } });
});

afterAll(async () => {
  await prisma.$disconnect();
  await rm(root, { recursive: true, force: true });
});

let topicId: string;
let storage: LocalFsStorage;

beforeEach(async () => {
  await prisma.run.deleteMany();
  await prisma.queueItem.deleteMany();
  blogDir = await mkdtemp(join(root, 'blog-'));
  dataDir = await mkdtemp(join(root, 'data-'));
  await writeFile(join(blogDir, '주제_큐.md'), QUEUE, 'utf8');
  storage = new LocalFsStorage(blogDir);
  await importQueueFromFile({ storage, prisma });
  topicId = (await prisma.queueItem.findFirstOrThrow({ where: { status: 'waiting', order: 0 } }))
    .id;
  artifacts = new LocalFsArtifactStore(dataDir);
  evidence = new LocalFsEvidenceStore(dataDir);
  deps = {
    prisma,
    artifacts,
    evidence,
    replaced: new LocalFsReplacedStore(dataDir),
    posts: new LocalFsPostsWriter(blogDir),
    storage,
    clock: { now: () => NOW },
  };
});

/** 7단계를 끝낸 Run(기본 승인 대기) + 그 Run의 DATA_DIR 산출물. */
async function finishedRun(
  options: { status?: RunStatus; carriedFrom?: string; withArtifacts?: boolean } = {},
) {
  const status = options.status ?? RUN_STATUS.pendingApproval;
  const attempts = await prisma.run.count({ where: { topicId } });
  const run = await prisma.run.create({
    data: {
      topicId,
      attempt: attempts + 1,
      topicSlug: SLUG,
      topicTitle: '무한 스크롤 (spacehome)',
      modelId: 'mock:default',
      status,
      finishedAt: status === RUN_STATUS.pendingApproval ? null : NOW,
      steps: {
        createMany: {
          data: STEP_ORDER.map((name, order) => ({
            name,
            order,
            status: STEP_STATUS.succeeded,
            // carriedFrom이 있으면 근거·본문은 그 Run이 만든 것(carried), 나머지는 이 Run.
            ...(options.carriedFrom !== undefined && (name === 'evidence' || name === 'velog')
              ? { origin: STEP_ORIGIN.carried, sourceRunId: options.carriedFrom }
              : {}),
          })),
        },
      },
    },
  });
  if (options.withArtifacts !== false) await writeArtifacts(run.id, '무한 스크롤 미리 불러오기');
  return run;
}

const ILLUST_FILES = (name: string) => [`${name}.png`, `${name}_ja.png`, `${name}_ja.svg`];

/** 삽화 단계 산출물 — 번호 고정 이름의 그림 넷과 목록(번호 → posts 이름). 기본은 삽화 0장. */
async function writeIllustrations(runId: string, names: readonly string[]) {
  for (const [index] of names.entries()) {
    const n = index + 1;
    await artifacts.write(SLUG, runId, illustrationArtifact(n, 'ko', 'svg'), `<svg>ko${n}</svg>\n`);
    await artifacts.write(SLUG, runId, illustrationArtifact(n, 'ja', 'svg'), `<svg>ja${n}</svg>\n`);
    await artifacts.writeBytes(SLUG, runId, illustrationArtifact(n, 'ko', 'png'), PNG);
    await artifacts.writeBytes(
      SLUG,
      runId,
      illustrationArtifact(n, 'ja', 'png'),
      new Uint8Array([...PNG, n]),
    );
  }
  await artifacts.write(
    SLUG,
    runId,
    ILLUSTRATIONS_MANIFEST,
    JSON.stringify({ version: 1, items: names.map((name, index) => ({ n: index + 1, name })) }),
  );
}

async function writeArtifacts(runId: string, title: string) {
  await artifacts.write(SLUG, runId, VELOG_ARTIFACT, `# ${title}\n\n본문 ${runId}\n`);
  await artifacts.write(SLUG, runId, LINKEDIN_ARTIFACT, `링크드인 ${runId}\n`);
  await artifacts.write(SLUG, runId, ZENN_ARTIFACT, `---\ntitle: "x"\n---\n\n本文\n`);
  await artifacts.write(SLUG, runId, VERIFICATION_ARTIFACT, `{"runId":"${runId}"}\n`);
  await artifacts.write(SLUG, runId, PUBLISH_ARTIFACT, `# 발행 정보 — ${title}\n\n## 근거\n`);
  await artifacts.writeBytes(SLUG, runId, THUMBNAIL_ARTIFACT, PNG);
  await writeIllustrations(runId, []);
  await evidence.write({ ...BUNDLE, runId, topicId });
}

describe('approveAndPublishRun', () => {
  test('Mock 러너가 DATA_DIR에 쓴 산출물로 승인까지 된다(development 조합, B3a M4) — 완료 줄·파일명에 힌트 없음', async () => {
    const run = await finishedRun({ withArtifacts: false });
    const runner = createMockStepRunner({
      stores: { artifacts, evidence },
      clock: { now: () => NOW },
    });
    for (const step of STEP_ORDER)
      await runner.run({
        runId: run.id,
        step,
        topic: { id: topicId, title: '무한 스크롤 (spacehome)', slug: SLUG },
        modelId: 'mock:default',
        sources: {},
        signal: new AbortController().signal,
      });

    const result = await approveAndPublishRun(deps, run.id, PUBLISHABLE);

    expect(result).toMatchObject({ ok: true, run: { status: RUN_STATUS.done } });
    const files = (await readdir(join(blogDir, 'posts', SLUG))).sort();
    expect(files).toEqual(
      [
        '무한_스크롤.md',
        '무한_스크롤_링크드인.md',
        '무한_스크롤_zenn.md',
        '무한_스크롤_발행정보.md',
        '무한_스크롤_썸네일.png',
        'evidence.json',
        'verification.json',
        // Mock 삽화 한 장 — 한국어 PNG + 일본어 캡션판 PNG·SVG.
        ...ILLUST_FILES('illust1_mock'),
      ].sort(),
    );
    const queue = await readFile(join(blogDir, '주제_큐.md'), 'utf8');
    expect(queue).toContain(`- ${TODAY} 무한 스크롤 (posts/${SLUG})`);
    expect(queue).not.toContain('spacehome (posts');
    // posts의 evidence.json은 포인터만 — Mock 조각도 나가지 않는다.
    expect(await readFile(join(blogDir, 'posts', SLUG, 'evidence.json'), 'utf8')).not.toContain(
      'snippet',
    );
  });

  test('posts에 7개 파일, 큐 파일 완료 줄, QueueItem 완료(같은 행), Run done', async () => {
    const run = await finishedRun();

    const result = await approveAndPublishRun(deps, run.id, PUBLISHABLE);

    const dir = join(blogDir, 'posts', SLUG);
    expect(result).toMatchObject({
      ok: true,
      run: { id: run.id, status: RUN_STATUS.done },
      postsDir: dir,
    });
    expect((await readdir(dir)).sort()).toEqual(
      [
        '무한_스크롤_미리_불러오기.md',
        '무한_스크롤_미리_불러오기_링크드인.md',
        '무한_스크롤_미리_불러오기_zenn.md',
        '무한_스크롤_미리_불러오기_발행정보.md',
        '무한_스크롤_미리_불러오기_썸네일.png',
        'evidence.json',
        'verification.json',
      ].sort(),
    );
    expect(await readFile(join(dir, '무한_스크롤_미리_불러오기.md'), 'utf8')).toBe(
      `# 무한 스크롤 미리 불러오기\n\n본문 ${run.id}\n`,
    );
    expect(
      new Uint8Array(await readFile(join(dir, '무한_스크롤_미리_불러오기_썸네일.png'))),
    ).toEqual(PNG);
    // posts의 evidence.json은 포인터뿐 — 조각이 새지 않는다.
    const pointers = await readFile(join(dir, 'evidence.json'), 'utf8');
    expect(pointers).not.toContain('SECRET_SNIPPET');
    expect(JSON.parse(pointers).items[0]).toMatchObject({
      commit: 'abcdef1234567',
      path: 'src/scroll.ts',
    });
    // 분석 글 요약도 포인터가 아니다 — posts 사본에는 없다(리뷰 M2).
    expect(JSON.parse(pointers)).not.toHaveProperty('analyses');
    expect(pointers).not.toContain('SUMMARY_TEXT');

    // 큐 파일: 대기에서 빠지고 완료 맨 끝에 `날짜 글제목 (posts/슬러그)`.
    const queue = await readFile(join(blogDir, '주제_큐.md'), 'utf8');
    expect(queue).not.toContain('- 무한 스크롤 (spacehome)');
    expect(queue).toContain(
      `- 2026-09-01 옛 글 (posts/old)\n- ${TODAY} 무한 스크롤 미리 불러오기 (posts/${SLUG})\n`,
    );
    expect(queue).toContain('## 대기\n\n- 다른 주제\n');

    // DB: 같은 QueueItem 행이 완료가 됐고(재적재로 갈라지지 않음), Run은 done.
    const item = await prisma.queueItem.findUniqueOrThrow({ where: { id: topicId } });
    expect(item).toMatchObject({ status: 'done', completedOn: TODAY, missingSince: null });
    expect(await prisma.queueItem.count()).toBe(3);
    const after = await prisma.run.findUniqueOrThrow({ where: { id: run.id } });
    expect(after).toMatchObject({ status: RUN_STATUS.done, finishedAt: NOW, workerId: null });
  });

  test('carried 단계는 그 결과를 만든 Run의 산출물을 복사한다', async () => {
    const first = await finishedRun({ status: RUN_STATUS.revised });
    const second = await finishedRun({ carriedFrom: first.id, withArtifacts: false });
    // 두 번째 Run은 근거·본문을 이어받았으므로 자기 것은 나머지만.
    await artifacts.write(SLUG, second.id, LINKEDIN_ARTIFACT, `링크드인 ${second.id}\n`);
    await artifacts.write(SLUG, second.id, ZENN_ARTIFACT, `---\ntitle: "x"\n---\n\n本文\n`);
    await artifacts.write(SLUG, second.id, VERIFICATION_ARTIFACT, `{}\n`);
    await artifacts.write(
      SLUG,
      second.id,
      PUBLISH_ARTIFACT,
      `# 발행 정보 — 무한 스크롤 미리 불러오기\n`,
    );
    await artifacts.writeBytes(SLUG, second.id, THUMBNAIL_ARTIFACT, PNG);
    await writeIllustrations(second.id, []);

    const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

    expect(result.ok).toBe(true);
    const dir = join(blogDir, 'posts', SLUG);
    expect(await readFile(join(dir, '무한_스크롤_미리_불러오기.md'), 'utf8')).toContain(
      `본문 ${first.id}`,
    );
    expect(await readFile(join(dir, '무한_스크롤_미리_불러오기_링크드인.md'), 'utf8')).toContain(
      second.id,
    );
  });

  test('같은 슬러그 폴더가 있고 이 주제의 승인된 Run이 없으면 POSTS_DIR_EXISTS — 아무것도 바꾸지 않는다', async () => {
    const run = await finishedRun();
    const dir = join(blogDir, 'posts', SLUG);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '손으로.md'), 'x');

    const result = await approveAndPublishRun(deps, run.id, PUBLISHABLE);

    expect(result).toEqual({ ok: false, code: 'POSTS_DIR_EXISTS', detail: dir });
    expect(await readdir(dir)).toEqual(['손으로.md']);
    expect(await readFile(join(blogDir, '주제_큐.md'), 'utf8')).toBe(QUEUE);
    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.pendingApproval,
    );
  });

  describe('재승인에서 글 제목이 바뀐 경우 — 직전 승인 파일을 DATA_DIR로 옮긴다(TS4)', () => {
    const OLD = [
      '무한_스크롤_미리_불러오기.md',
      '무한_스크롤_미리_불러오기_링크드인.md',
      '무한_스크롤_미리_불러오기_zenn.md',
      '무한_스크롤_미리_불러오기_발행정보.md',
      '무한_스크롤_미리_불러오기_썸네일.png',
    ];
    const NEW = [
      '무한_스크롤을_다시_쓰다.md',
      '무한_스크롤을_다시_쓰다_링크드인.md',
      '무한_스크롤을_다시_쓰다_zenn.md',
      '무한_스크롤을_다시_쓰다_발행정보.md',
      '무한_스크롤을_다시_쓰다_썸네일.png',
      'evidence.json',
      'verification.json',
    ];

    /** 승인 뒤 주제를 대기로 되돌린다(파일·DB) — 재실행·재승인 시나리오. */
    async function revertTopic() {
      await writeFile(join(blogDir, '주제_큐.md'), QUEUE, 'utf8');
      await prisma.queueItem.update({
        where: { id: topicId },
        data: { title: '무한 스크롤 (spacehome)', status: 'waiting', completedOn: null, order: 0 },
      });
    }

    async function approvedThenReverted() {
      const first = await finishedRun();
      expect((await approveAndPublishRun(deps, first.id, PUBLISHABLE)).ok).toBe(true);
      await revertTopic();
      return first;
    }

    test('옛 5개는 DATA_DIR/replaced/<슬러그>/<이번 Run>으로, posts에는 새 7개와 사람 파일만', async () => {
      await approvedThenReverted();
      const dir = join(blogDir, 'posts', SLUG);
      await writeFile(join(dir, '메모.md'), '사람이 쓴 메모', 'utf8');
      const second = await finishedRun({ withArtifacts: false });
      await writeArtifacts(second.id, '무한 스크롤을 다시 쓰다');

      const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

      const into = join(dataDir, 'replaced', SLUG, second.id);
      expect(result).toMatchObject({ ok: true, leftover: [], replacedDir: into });
      if (!result.ok) return;
      expect([...result.replaced].sort()).toEqual([...OLD].sort());
      expect((await readdir(dir)).sort()).toEqual([...NEW, '메모.md'].sort());
      expect((await readdir(into)).sort()).toEqual([...OLD].sort());
    });

    test('글 제목이 같으면 옮기지 않는다(replacedDir 없음)', async () => {
      await approvedThenReverted();
      const second = await finishedRun();

      const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

      expect(result).toMatchObject({ ok: true, replaced: [], leftover: [] });
      if (!result.ok) return;
      expect(result.replacedDir).toBeUndefined();
      expect(await readdir(join(blogDir, 'posts', SLUG))).toHaveLength(7);
    });

    test('직전 승인 Run의 발행정보가 DATA_DIR에 없으면 옛 이름 파일은 posts에 남는다', async () => {
      const first = await approvedThenReverted();
      await artifacts.remove(SLUG, first.id, PUBLISH_ARTIFACT);
      const second = await finishedRun({ withArtifacts: false });
      await writeArtifacts(second.id, '무한 스크롤을 다시 쓰다');

      const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

      expect(result).toMatchObject({ ok: true, replaced: [], leftover: [] });
      expect(await readdir(join(blogDir, 'posts', SLUG))).toHaveLength(12);
    });

    test('직전 승인 하나만 본다 — 그보다 앞선 승인의 이름은 건드리지 않는다', async () => {
      await approvedThenReverted();
      const second = await finishedRun({ withArtifacts: false });
      await writeArtifacts(second.id, '둘째 제목');
      expect((await approveAndPublishRun(deps, second.id, PUBLISHABLE)).ok).toBe(true);
      // 첫 제목 이름의 파일이 폴더에 (다시) 있다 — 사람이 넣었거나 정리 전의 잔여.
      const dir = join(blogDir, 'posts', SLUG);
      await writeFile(join(dir, '무한_스크롤_미리_불러오기.md'), '남은 옛 본문', 'utf8');
      await revertTopic();
      const third = await finishedRun({ withArtifacts: false });
      await writeArtifacts(third.id, '셋째 제목');

      const result = await approveAndPublishRun(deps, third.id, PUBLISHABLE);

      if (!result.ok) throw new Error(result.code);
      expect(result.replaced).toContain('둘째_제목.md');
      expect(result.replaced).not.toContain('무한_스크롤_미리_불러오기.md');
      expect(await readFile(join(dir, '무한_스크롤_미리_불러오기.md'), 'utf8')).toBe(
        '남은 옛 본문',
      );
    });

    test('직전 승인의 발행정보가 carried면 출처 Run의 발행정보에서 제목을 읽는다', async () => {
      const source = await finishedRun({ status: RUN_STATUS.revised });
      const carried = await finishedRun({ withArtifacts: false });
      // 직전 승인 Run의 발행정보 단계만 carried(출처 = source)로 바꾸고, 나머지 산출물은 이 Run이 쓴다.
      await writeArtifacts(carried.id, '무한 스크롤 미리 불러오기');
      await artifacts.remove(SLUG, carried.id, PUBLISH_ARTIFACT);
      await prisma.runStep.updateMany({
        where: { runId: carried.id, name: 'publishInfo' },
        data: { origin: STEP_ORIGIN.carried, sourceRunId: source.id },
      });
      expect((await approveAndPublishRun(deps, carried.id, PUBLISHABLE)).ok).toBe(true);
      await revertTopic();
      const next = await finishedRun({ withArtifacts: false });
      await writeArtifacts(next.id, '무한 스크롤을 다시 쓰다');

      const result = await approveAndPublishRun(deps, next.id, PUBLISHABLE);

      if (!result.ok) throw new Error(result.code);
      expect([...result.replaced].sort()).toEqual([...OLD].sort());
    });

    test('승인이 확정되지 못하면(큐 파일 쓰기 실패) 옛 승인본을 옮기지 않는다', async () => {
      await approvedThenReverted();
      const second = await finishedRun({ withArtifacts: false });
      await writeArtifacts(second.id, '무한 스크롤을 다시 쓰다');
      const failing: ApprovePublishDeps = {
        ...deps,
        storage: {
          readQueueFile: () => storage.readQueueFile(),
          writeQueueFile: () => Promise.reject(new Error('EACCES: blog 폴더 쓰기 거부')),
        },
      };

      await expect(approveAndPublishRun(failing, second.id, PUBLISHABLE)).rejects.toThrow('EACCES');

      const names = await readdir(join(blogDir, 'posts', SLUG));
      for (const name of OLD) expect(names, name).toContain(name);
      await expect(readdir(join(dataDir, 'replaced'))).rejects.toThrow();
    });

    test('옮기기가 던져도 승인은 성공이다(옛 파일은 posts에 남는다)', async () => {
      await approvedThenReverted();
      const second = await finishedRun({ withArtifacts: false });
      await writeArtifacts(second.id, '무한 스크롤을 다시 쓰다');
      const throwing: ApprovePublishDeps = {
        ...deps,
        posts: {
          write: (input) => deps.posts.write(input),
          retire: () => Promise.reject(new Error('boom')),
        },
      };

      const result = await approveAndPublishRun(throwing, second.id, PUBLISHABLE);

      expect(result).toMatchObject({ ok: true, replaced: [], leftover: [] });
      expect(await readdir(join(blogDir, 'posts', SLUG))).toHaveLength(12);
    });
  });

  test('이 주제의 승인된 Run이 같은 슬러그에 있으면 덮어쓴다(재승인)', async () => {
    const first = await finishedRun();
    expect((await approveAndPublishRun(deps, first.id, PUBLISHABLE)).ok).toBe(true);
    // 승인 뒤 주제는 완료 — 재실행·재승인 시나리오를 흉내내려면 큐를 대기로 되돌린다.
    await writeFile(join(blogDir, '주제_큐.md'), QUEUE, 'utf8');
    await prisma.queueItem.update({
      where: { id: topicId },
      data: { title: '무한 스크롤 (spacehome)', status: 'waiting', completedOn: null, order: 0 },
    });
    const second = await finishedRun();
    await artifacts.write(
      SLUG,
      second.id,
      VELOG_ARTIFACT,
      '# 무한 스크롤 미리 불러오기\n\n고친 본문\n',
    );

    const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

    expect(result.ok).toBe(true);
    expect(
      await readFile(join(blogDir, 'posts', SLUG, '무한_스크롤_미리_불러오기.md'), 'utf8'),
    ).toContain('고친 본문');
  });

  describe('삽화(decisions/illustrations.md)', () => {
    const BASE = [
      '무한_스크롤_미리_불러오기.md',
      '무한_스크롤_미리_불러오기_링크드인.md',
      '무한_스크롤_미리_불러오기_zenn.md',
      '무한_스크롤_미리_불러오기_발행정보.md',
      '무한_스크롤_미리_불러오기_썸네일.png',
      'evidence.json',
      'verification.json',
    ];
    const postsDir = () => join(blogDir, 'posts', SLUG);

    async function revert() {
      await writeFile(join(blogDir, '주제_큐.md'), QUEUE, 'utf8');
      await prisma.queueItem.update({
        where: { id: topicId },
        data: { title: '무한 스크롤 (spacehome)', status: 'waiting', completedOn: null, order: 0 },
      });
    }

    test('삽화 목록의 이름으로 PNG·_ja.png·_ja.svg를 posts에 복사한다(한국어 SVG는 DATA_DIR에만)', async () => {
      const run = await finishedRun();
      await writeIllustrations(run.id, ['illust1_표_분리', 'illust2_cursor']);

      const result = await approveAndPublishRun(deps, run.id, PUBLISHABLE);

      expect(result.ok).toBe(true);
      const names = [...ILLUST_FILES('illust1_표_분리'), ...ILLUST_FILES('illust2_cursor')];
      expect((await readdir(postsDir())).sort()).toEqual([...BASE, ...names].sort());
      expect(new Uint8Array(await readFile(join(postsDir(), 'illust2_cursor.png')))).toEqual(PNG);
      expect(new Uint8Array(await readFile(join(postsDir(), 'illust2_cursor_ja.png')))).toEqual(
        new Uint8Array([...PNG, 2]),
      );
      expect(await readFile(join(postsDir(), 'illust2_cursor_ja.svg'), 'utf8')).toBe(
        '<svg>ja2</svg>\n',
      );
    });

    test('삽화 단계가 carried면 그 결과를 만든 Run의 삽화를 복사한다', async () => {
      const source = await finishedRun({ status: RUN_STATUS.failed });
      await writeIllustrations(source.id, ['illust1_출처']);
      const run = await finishedRun();
      await prisma.runStep.updateMany({
        where: { runId: run.id, name: 'illustration' },
        data: { origin: STEP_ORIGIN.carried, sourceRunId: source.id },
      });
      await writeIllustrations(run.id, ['illust1_이_Run_것이_아님']);

      expect((await approveAndPublishRun(deps, run.id, PUBLISHABLE)).ok).toBe(true);
      expect((await readdir(postsDir())).sort()).toEqual(
        [...BASE, ...ILLUST_FILES('illust1_출처')].sort(),
      );
    });

    test('삽화 단계가 없는 옛 6단계 Run은 삽화 없이 승인된다', async () => {
      const run = await finishedRun();
      await prisma.runStep.deleteMany({ where: { runId: run.id, name: 'illustration' } });
      await artifacts.remove(SLUG, run.id, ILLUSTRATIONS_MANIFEST);

      expect((await approveAndPublishRun(deps, run.id, PUBLISHABLE)).ok).toBe(true);
      expect((await readdir(postsDir())).sort()).toEqual([...BASE].sort());
    });

    test('목록이 없거나 깨졌거나 그림이 하나라도 없으면 ARTIFACT_MISSING(파일명) — 부작용 없음', async () => {
      const run = await finishedRun();
      await artifacts.remove(SLUG, run.id, ILLUSTRATIONS_MANIFEST);
      expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
        ok: false,
        code: 'ARTIFACT_MISSING',
        detail: ILLUSTRATIONS_MANIFEST,
      });
      await artifacts.write(SLUG, run.id, ILLUSTRATIONS_MANIFEST, '{ nope');
      expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toMatchObject({
        code: 'ARTIFACT_MISSING',
        detail: ILLUSTRATIONS_MANIFEST,
      });
      await writeIllustrations(run.id, ['illust1_a']);
      await artifacts.remove(SLUG, run.id, 'illust1_ja.png');
      expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
        ok: false,
        code: 'ARTIFACT_MISSING',
        detail: 'illust1_ja.png',
      });
      await expect(readdir(join(blogDir, 'posts'))).rejects.toThrow();
    });

    test('재승인에서 이름이 바뀐 옛 삽화만 DATA_DIR/replaced로 옮긴다 — 글 제목이 같아도, 같은 이름은 덮어쓴다', async () => {
      const first = await finishedRun();
      await writeIllustrations(first.id, ['illust1_같은', 'illust2_옛']);
      expect((await approveAndPublishRun(deps, first.id, PUBLISHABLE)).ok).toBe(true);
      await revert();
      await writeFile(join(postsDir(), 'illust9_사람.png'), '사람이 넣은 그림', 'utf8');
      const second = await finishedRun();
      await writeIllustrations(second.id, ['illust1_같은', 'illust2_새']);

      const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

      const into = join(dataDir, 'replaced', SLUG, second.id);
      expect(result).toMatchObject({ ok: true, leftover: [], replacedDir: into });
      if (!result.ok) return;
      expect([...result.replaced].sort()).toEqual(ILLUST_FILES('illust2_옛').sort());
      expect((await readdir(into)).sort()).toEqual(ILLUST_FILES('illust2_옛').sort());
      expect((await readdir(postsDir())).sort()).toEqual(
        [
          ...BASE,
          ...ILLUST_FILES('illust1_같은'),
          ...ILLUST_FILES('illust2_새'),
          'illust9_사람.png',
        ].sort(),
      );
    });

    test('직전 승인이 삽화 단계 없는 옛 Run이면 삽화는 아무것도 옮기지 않는다', async () => {
      const first = await finishedRun();
      await prisma.runStep.deleteMany({ where: { runId: first.id, name: 'illustration' } });
      expect((await approveAndPublishRun(deps, first.id, PUBLISHABLE)).ok).toBe(true);
      await revert();
      await writeFile(join(postsDir(), 'illust1_사람.png'), '사람이 넣은 그림', 'utf8');
      const second = await finishedRun();
      await writeIllustrations(second.id, ['illust1_새']);

      const result = await approveAndPublishRun(deps, second.id, PUBLISHABLE);

      expect(result).toMatchObject({ ok: true, replaced: [], leftover: [] });
      expect((await readdir(postsDir())).sort()).toEqual(
        [...BASE, ...ILLUST_FILES('illust1_새'), 'illust1_사람.png'].sort(),
      );
    });
  });

  test('산출물이 하나라도 없으면 ARTIFACT_MISSING(파일명) — 부작용 없음', async () => {
    const run = await finishedRun();
    await artifacts.remove(SLUG, run.id, ZENN_ARTIFACT);

    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'ARTIFACT_MISSING',
      detail: ZENN_ARTIFACT,
    });
    await expect(readdir(join(blogDir, 'posts'))).rejects.toThrow();
  });

  test('근거 번들이 없으면 ARTIFACT_MISSING(evidence)', async () => {
    const run = await finishedRun();
    await evidence.remove(SLUG, run.id);
    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toMatchObject({
      code: 'ARTIFACT_MISSING',
      detail: 'evidence',
    });
  });

  test('썸네일이 없으면(B3b 전 Run) ARTIFACT_MISSING(thumbnail.png)', async () => {
    const run = await finishedRun();
    await artifacts.remove(SLUG, run.id, THUMBNAIL_ARTIFACT);
    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'ARTIFACT_MISSING',
      detail: THUMBNAIL_ARTIFACT,
    });
  });

  test('발행정보 첫 줄이 형식에 맞지 않으면(옛 Mock 산출물) PUBLISH_TITLE_MISSING', async () => {
    const run = await finishedRun();
    await artifacts.write(SLUG, run.id, PUBLISH_ARTIFACT, '# 무한 스크롤\n단계: publishInfo');
    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'PUBLISH_TITLE_MISSING',
    });
  });

  test('주제가 큐 파일에서 사라졌으면 TOPIC_NOT_IN_QUEUE — posts를 쓰지 않는다', async () => {
    const run = await finishedRun();
    await writeFile(join(blogDir, '주제_큐.md'), QUEUE.replace('- 무한 스크롤 (spacehome)\n', ''));

    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'TOPIC_NOT_IN_QUEUE',
      detail: 'waiting',
    });
    await expect(readdir(join(blogDir, 'posts'))).rejects.toThrow();
  });

  test('주제가 이미 완료면 TOPIC_NOT_IN_QUEUE(완료)', async () => {
    const run = await finishedRun();
    await prisma.queueItem.update({ where: { id: topicId }, data: { status: 'done' } });
    expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toMatchObject({
      code: 'TOPIC_NOT_IN_QUEUE',
      detail: 'done',
    });
  });

  test('큐 파일 쓰기가 실패하면 DB(QueueItem·Run)는 되돌아간다 — 파일 쓰기는 트랜잭션 안 마지막', async () => {
    const run = await finishedRun();
    const failing: ApprovePublishDeps = {
      ...deps,
      storage: {
        readQueueFile: () => storage.readQueueFile(),
        writeQueueFile: () => Promise.reject(new Error('EACCES: blog 폴더 쓰기 거부')),
      },
    };

    await expect(approveAndPublishRun(failing, run.id, PUBLISHABLE)).rejects.toThrow('EACCES');

    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.pendingApproval,
    );
    expect(await prisma.queueItem.findUniqueOrThrow({ where: { id: topicId } })).toMatchObject({
      status: 'waiting',
      title: '무한 스크롤 (spacehome)',
    });
    expect(await readFile(join(blogDir, '주제_큐.md'), 'utf8')).toBe(QUEUE);
  });

  test('그새 상태가 바뀌었으면(Run 갱신 0건) 롤백 — 큐 파일·QueueItem 그대로, NOT_PENDING_APPROVAL', async () => {
    const run = await finishedRun();
    const racing: ApprovePublishDeps = {
      ...deps,
      posts: {
        async write(input) {
          // posts를 쓰는 사이 수정 지시가 끼어들어 Run이 revised가 됐다.
          await prisma.run.update({ where: { id: run.id }, data: { status: RUN_STATUS.revised } });
          return deps.posts.write(input);
        },
        retire: (input) => deps.posts.retire(input),
      },
    };

    expect(await approveAndPublishRun(racing, run.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'NOT_PENDING_APPROVAL',
    });
    expect(await prisma.queueItem.findUniqueOrThrow({ where: { id: topicId } })).toMatchObject({
      status: 'waiting',
    });
    expect(await readFile(join(blogDir, '주제_큐.md'), 'utf8')).toBe(QUEUE);
  });

  test('재적재가 던져도 승인은 성공이다(다음 요청이 다시 적재한다)', async () => {
    const run = await finishedRun();
    let reads = 0;
    const flaky: ApprovePublishDeps = {
      ...deps,
      storage: {
        readQueueFile: () => {
          reads += 1;
          // 첫 읽기는 승인 절차, 두 번째 읽기는 재적재.
          return reads === 2 ? Promise.reject(new Error('EBUSY')) : storage.readQueueFile();
        },
        writeQueueFile: (content) => storage.writeQueueFile(content),
      },
    };

    const result = await approveAndPublishRun(flaky, run.id, PUBLISHABLE);

    expect(result.ok).toBe(true);
    expect((await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).status).toBe(
      RUN_STATUS.done,
    );
  });

  test('시리즈 편은 완료 줄이 태그를 유지하고 재적재 뒤에도 같은 행에 seriesKey·episodeNo가 남는다', async () => {
    const seriesQueue = QUEUE.replace(
      '- 무한 스크롤 (spacehome)',
      '- [A-2] 무한 스크롤 (spacehome)',
    );
    await writeFile(join(blogDir, '주제_큐.md'), seriesQueue, 'utf8');
    await importQueueFromFile({ storage, prisma });
    const run = await finishedRun();

    expect((await approveAndPublishRun(deps, run.id, PUBLISHABLE)).ok).toBe(true);

    const queue = await readFile(join(blogDir, '주제_큐.md'), 'utf8');
    expect(queue).toContain(`- ${TODAY} [A-2] 무한 스크롤 미리 불러오기 (posts/${SLUG})\n`);
    expect(await prisma.queueItem.findUniqueOrThrow({ where: { id: topicId } })).toMatchObject({
      status: 'done',
      seriesKey: 'A',
      episodeNo: 2,
    });
    expect(await prisma.queueItem.count()).toBe(3);
  });

  test.each([RUN_STATUS.running, RUN_STATUS.done, RUN_STATUS.failed, RUN_STATUS.revised])(
    '%s Run은 승인하지 못한다',
    async (status) => {
      const run = await finishedRun({ status });
      expect(await approveAndPublishRun(deps, run.id, PUBLISHABLE)).toEqual({
        ok: false,
        code: 'NOT_PENDING_APPROVAL',
      });
    },
  );

  test('없는 Run이면 RUN_NOT_FOUND', async () => {
    expect(await approveAndPublishRun(deps, 'no-such-run', PUBLISHABLE)).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });
  });
});

describe('approveAndPublishRun — 승인 등급(decisions/approval-kinds.md)', () => {
  const CLOSED: ApprovalInput = { kind: 'closed', note: '  문장 결이 달라 발행하지 않음 ' };

  test('publishable — posts·큐 완료 이동까지 하고 Run에 등급과 메모(선택)를 적는다', async () => {
    const run = await finishedRun();

    const result = await approveAndPublishRun(deps, run.id, {
      kind: 'publishable',
      note: '그대로 올림',
    });

    expect(result).toMatchObject({
      ok: true,
      run: { status: RUN_STATUS.done },
      postsDir: join(blogDir, 'posts', SLUG),
    });
    expect(await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({
      status: RUN_STATUS.done,
      approvalKind: 'publishable',
      approvalNote: '그대로 올림',
    });
    // 메모 없이도 된다 — null로 남는다.
    await prisma.run.deleteMany();
    await rm(join(blogDir, 'posts'), { recursive: true });
    await writeFile(join(blogDir, '주제_큐.md'), QUEUE, 'utf8');
    await prisma.queueItem.update({
      where: { id: topicId },
      data: { title: '무한 스크롤 (spacehome)', status: 'waiting', completedOn: null, order: 0 },
    });
    const bare = await finishedRun();
    expect((await approveAndPublishRun(deps, bare.id, PUBLISHABLE)).ok).toBe(true);
    expect(await prisma.run.findUniqueOrThrow({ where: { id: bare.id } })).toMatchObject({
      approvalKind: 'publishable',
      approvalNote: null,
    });
  });

  test('closed — Run만 done으로 닫는다: posts에 쓰지 않고 큐 파일·주제 행은 그대로', async () => {
    const run = await finishedRun();
    const queueBefore = await readFile(join(blogDir, '주제_큐.md'), 'utf8');

    const result = await approveAndPublishRun(deps, run.id, CLOSED);

    expect(result).toEqual({
      ok: true,
      run: expect.objectContaining({ id: run.id, status: RUN_STATUS.done }),
      files: [],
      replaced: [],
      leftover: [],
    });
    expect(await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({
      status: RUN_STATUS.done,
      finishedAt: NOW,
      approvalKind: 'closed',
      approvalNote: '문장 결이 달라 발행하지 않음',
    });
    await expect(readdir(join(blogDir, 'posts'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(blogDir, '주제_큐.md'), 'utf8')).toBe(queueBefore);
    expect(await prisma.queueItem.findUniqueOrThrow({ where: { id: topicId } })).toMatchObject({
      status: 'waiting',
      completedOn: null,
    });
  });

  test('closed는 산출물이 DATA_DIR에 없어도 닫힌다(읽지 않는다)', async () => {
    const run = await finishedRun({ withArtifacts: false });

    expect((await approveAndPublishRun(deps, run.id, CLOSED)).ok).toBe(true);
  });

  test.each([undefined, '', ' \n '])(
    'closed + 메모 없음(%j) → 거부, Run은 승인 대기로 남는다',
    async (note) => {
      const run = await finishedRun();

      expect(
        await approveAndPublishRun(deps, run.id, {
          kind: 'closed',
          ...(note === undefined ? {} : { note }),
        }),
      ).toEqual({ ok: false, code: 'APPROVAL_NOTE_REQUIRED' });
      expect(await prisma.run.findUniqueOrThrow({ where: { id: run.id } })).toMatchObject({
        status: RUN_STATUS.pendingApproval,
        approvalKind: null,
        approvalNote: null,
      });
    },
  );

  test('메모가 상한을 넘으면 거부 — 어느 등급이든 아무것도 쓰지 않는다', async () => {
    const run = await finishedRun();
    const note = '가'.repeat(APPROVAL_NOTE_MAX_CHARS + 1);

    expect(await approveAndPublishRun(deps, run.id, { kind: 'publishable', note })).toEqual({
      ok: false,
      code: 'APPROVAL_NOTE_TOO_LONG',
    });
    await expect(readdir(join(blogDir, 'posts'))).rejects.toMatchObject({ code: 'ENOENT' });
  });

  test('승인 대기가 아닌 Run은 closed로도 닫지 못한다', async () => {
    const run = await finishedRun({ status: RUN_STATUS.failed });

    expect(await approveAndPublishRun(deps, run.id, CLOSED)).toEqual({
      ok: false,
      code: 'NOT_PENDING_APPROVAL',
    });
    expect(await approveAndPublishRun(deps, 'no-such-run', CLOSED)).toEqual({
      ok: false,
      code: 'RUN_NOT_FOUND',
    });
  });

  test('closed 승인은 "Galley가 쓴 폴더"의 근거가 아니다 — 다음 publishable 승인이 남의 폴더를 덮어쓰지 않는다', async () => {
    const first = await finishedRun();
    expect((await approveAndPublishRun(deps, first.id, CLOSED)).ok).toBe(true);
    // 그 사이 다른 작업(사람·스케줄)이 같은 슬러그 폴더에 글을 썼다.
    const dir = join(blogDir, 'posts', SLUG);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, '손으로.md'), 'x');
    const second = await finishedRun();

    expect(await approveAndPublishRun(deps, second.id, PUBLISHABLE)).toEqual({
      ok: false,
      code: 'POSTS_DIR_EXISTS',
      detail: dir,
    });
    expect(await readdir(dir)).toEqual(['손으로.md']);
  });

  test('closed로 닫은 주제는 큐에 남아 있어 다음 시도를 publishable로 승인할 수 있다', async () => {
    const first = await finishedRun();
    expect((await approveAndPublishRun(deps, first.id, CLOSED)).ok).toBe(true);
    const second = await finishedRun();

    expect(await approveAndPublishRun(deps, second.id, PUBLISHABLE)).toMatchObject({
      ok: true,
      postsDir: join(blogDir, 'posts', SLUG),
    });
  });
});

describe('localDate', () => {
  test('로컬 시간대의 YYYY-MM-DD', () => {
    const d = new Date(2026, 8, 26, 23, 30);
    expect(localDate(d)).toBe('2026-09-26');
  });
});
