import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { RunActionBar } from './RunActionBar';

const { refresh, push, approveRun, planRerun, reviseRun } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  approveRun: vi.fn(),
  planRerun: vi.fn(),
  reviseRun: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }));
vi.mock('../../../lib/run-api-client', () => ({ approveRun, planRerun, reviseRun }));

const STEPS = [
  { name: 'evidence', label: '근거 수집' },
  { name: 'velog', label: '벨로그 본문' },
  { name: 'verify', label: '근거 검증' },
];

const PLAN = {
  startStep: 'velog',
  fresh: ['velog', 'verify'],
  carried: ['evidence'],
  sources: {},
};

const model = (value: string, disabled = false) => ({
  value,
  label: `${value} 이름`,
  description: 'Anthropic',
  meta: '$5 / $25',
  disabled,
  disabledReason: disabled ? 'API 키 없음 (.env ANTHROPIC_API_KEY)' : undefined,
});
const MODELS = [model('anthropic:a'), model('anthropic:b'), model('openai:c', true)];

function renderBar(
  enabled = true,
  runModelId: string | undefined = 'anthropic:a',
  extra: { approveEnabled?: boolean; failedStep?: string } = {},
) {
  return render(
    <RunActionBar
      runId="r1"
      enabled={enabled}
      approveEnabled={extra.approveEnabled ?? enabled}
      failedStep={extra.failedStep}
      steps={STEPS}
      maxLength={2000}
      approvalNoteMaxLength={500}
      modelOptions={MODELS}
      runModelId={runModelId}
    />,
  );
}

/** Select 트리거·항목은 pointer 이벤트로 연다(Base UI). */
function press(element: HTMLElement) {
  fireEvent.pointerDown(element, { pointerType: 'mouse', button: 0 });
  fireEvent.mouseDown(element, { button: 0 });
  fireEvent.click(element);
}

/** Dialog 안 버튼을 이름으로 찾아 누른다. */
async function clickDialogButton(name: string): Promise<void> {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name }));
}

const isDisabled = (name: string) =>
  (screen.getByRole('button', { name }) as HTMLButtonElement).disabled;

const type = (text: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: '수정 지시 입력' }), {
    target: { value: text },
  });

beforeEach(() => {
  refresh.mockReset();
  push.mockReset();
  approveRun.mockReset();
  planRerun.mockReset();
  reviseRun.mockReset();
});

describe('RunActionBar', () => {
  it('승인 대기가 아니면 컨트롤 전부 비활성이고 안내 placeholder를 보여준다', () => {
    renderBar(false);

    const textarea = screen.getByRole('textbox', { name: '수정 지시 입력' }) as HTMLTextAreaElement;
    expect(textarea.disabled).toBe(true);
    expect(textarea.getAttribute('placeholder')).toContain(
      '승인 대기(지시·승인) 또는 실패(재실행)',
    );
    expect((screen.getByRole('button', { name: '재실행' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(
      (screen.getByRole('button', { name: '승인 · 발행 가능' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('combobox', { name: '시작 단계' }) as HTMLElement).getAttribute(
        'data-disabled',
      ),
    ).not.toBeNull();
  });

  it('모델 Select 초기값은 이 실행의 모델이고, 바꾸지 않으면 요청에 modelId를 싣지 않는다', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockResolvedValue({
      ok: true,
      data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN },
    });
    renderBar();
    expect(screen.getByRole('combobox', { name: '모델' }).textContent).toContain(
      'anthropic:a 이름',
    );

    type('어투를 부드럽게');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await clickDialogButton('재실행');

    await waitFor(() =>
      expect(reviseRun).toHaveBeenCalledWith('r1', { instruction: '어투를 부드럽게' }),
    );
    expect(planRerun).toHaveBeenCalledWith('r1', { instruction: '어투를 부드럽게' });
  });

  it('다른 모델을 고르면 Dialog에 모델을 보여주고 revise에만 modelId를 싣는다(계획에는 없다)', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockResolvedValue({
      ok: true,
      data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN },
    });
    renderBar();

    press(screen.getByRole('combobox', { name: '모델' }));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
    press(screen.getByRole('option', { name: /anthropic:b 이름/ }));
    type('본문만 상위 모델로');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));

    const dialog = await screen.findByRole('dialog', { name: '다시 실행할까요?' });
    expect(dialog.textContent).toContain('모델');
    expect(dialog.textContent).toContain('anthropic:b 이름');
    expect(planRerun).toHaveBeenCalledWith('r1', { instruction: '본문만 상위 모델로' });

    await clickDialogButton('재실행');

    await waitFor(() =>
      expect(reviseRun).toHaveBeenCalledWith('r1', {
        instruction: '본문만 상위 모델로',
        modelId: 'anthropic:b',
      }),
    );
  });

  it('이 실행의 모델에 키가 없으면(비활성 항목이 초기값) 재실행 전에 사유를 보이고 API를 부르지 않는다', () => {
    renderBar(true, 'openai:c');
    type('다시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));

    expect(screen.getByRole('status').textContent).toContain('API 키 없음');
    expect(planRerun).not.toHaveBeenCalled();
  });

  it('이 실행의 모델이 목록에 없으면(미등록) 그 id를 비활성 항목으로 보이고 재실행을 막는다', async () => {
    renderBar(true, 'legacy:gone');
    expect(screen.getByRole('combobox', { name: '모델' }).textContent).toContain('legacy:gone');

    type('다시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    expect(screen.getByRole('status').textContent).toContain('등록되지 않은 모델');
    expect(planRerun).not.toHaveBeenCalled();

    // 다른 모델을 고르면 그 모델로 간다
    press(screen.getByRole('combobox', { name: '모델' }));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(4));
    press(screen.getByRole('option', { name: /anthropic:a 이름/ }));
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await screen.findByRole('dialog');
    expect(planRerun).toHaveBeenCalledWith('r1', { instruction: '다시' });
  });

  it('실패 실행: 시작 단계 기본값 = 실패한 단계, 그 뒤는 비활성, "단계 자동" 없음, 승인은 비활성 + 사유', async () => {
    renderBar(true, 'anthropic:a', { approveEnabled: false, failedStep: 'velog' });

    expect(screen.getByRole('combobox', { name: '시작 단계' }).textContent).toContain(
      '벨로그 본문',
    );
    const approve = screen.getByRole('button', { name: '승인 · 발행 가능' }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect(approve.title).toBe('승인 대기 상태에서만 승인할 수 있습니다.');
    expect(isDisabled('재실행')).toBe(false);
    expect(
      (screen.getByRole('textbox', { name: '수정 지시 입력' }) as HTMLTextAreaElement).getAttribute(
        'placeholder',
      ),
    ).toContain('비우면');

    press(screen.getByRole('combobox', { name: '시작 단계' }));
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3));
    expect(screen.queryByRole('option', { name: /단계 자동/ })).toBeNull();
    expect(screen.getByRole('option', { name: /근거 검증/ }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(
      screen.getByRole('option', { name: /근거 수집/ }).getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('실패 실행: 빈 지시로도 재실행 — 계획·revise에 실패한 단계를 startStep으로 싣는다', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockResolvedValue({
      ok: true,
      data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN },
    });
    renderBar(true, 'anthropic:a', { approveEnabled: false, failedStep: 'velog' });

    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await screen.findByRole('dialog', { name: '다시 실행할까요?' });
    expect(planRerun).toHaveBeenCalledWith('r1', { instruction: '', startStep: 'velog' });
    await clickDialogButton('재실행');
    await waitFor(() =>
      expect(reviseRun).toHaveBeenCalledWith('r1', { instruction: '', startStep: 'velog' }),
    );
  });

  it('승인 대기 실행에서 실패 실행으로 넘어오면(같은 화면, 상태 유지) 시작 단계는 실패한 단계 — 내부 값이 보이지 않는다', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    const props = {
      enabled: true,
      steps: STEPS,
      maxLength: 2000,
      approvalNoteMaxLength: 500,
      modelOptions: MODELS,
      runModelId: 'anthropic:a',
    };
    const { rerender } = render(<RunActionBar runId="r1" approveEnabled {...props} />);
    expect(screen.getByRole('combobox', { name: '시작 단계' }).textContent).toContain('단계 자동');

    rerender(<RunActionBar runId="r2" approveEnabled={false} failedStep="velog" {...props} />);

    const trigger = screen.getByRole('combobox', { name: '시작 단계' });
    expect(trigger.textContent).toContain('벨로그 본문');
    expect(trigger.textContent).not.toContain('__auto__');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await screen.findByRole('dialog', { name: '다시 실행할까요?' });
    expect(planRerun).toHaveBeenCalledWith('r2', { instruction: '', startStep: 'velog' });
  });

  it('빈 지시로 재실행을 누르면 API를 부르지 않고 안내만', () => {
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '재실행' }));

    expect(planRerun).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe('수정 지시를 입력해 주세요.');
  });

  it('재실행: 계획을 받아 Dialog에 다시 도는 단계·이전 결과 유지를 보여주고, 확인해야 revise를 보낸다', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockResolvedValue({
      ok: true,
      data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN },
    });
    renderBar();

    type('  어투를 부드럽게  ');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));

    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: '다시 실행할까요?' })).toBeTruthy(),
    );
    expect(planRerun).toHaveBeenCalledWith('r1', { instruction: '어투를 부드럽게' });
    expect(reviseRun).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('벨로그 본문 → 근거 검증');
    expect(dialog.textContent).toContain('근거 수집');

    await clickDialogButton('재실행');

    await waitFor(() =>
      expect(reviseRun).toHaveBeenCalledWith('r1', { instruction: '어투를 부드럽게' }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/runs?tab=active&id=r2'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Dialog에서 취소하면 revise를 보내지 않는다', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    renderBar();

    type('지시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());

    await clickDialogButton('취소');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(reviseRun).not.toHaveBeenCalled();
  });

  it('계획 API가 실패하면 메시지를 보여주고 Dialog는 열지 않는다', async () => {
    planRerun.mockResolvedValue({
      ok: false,
      error: { code: 'INSTRUCTION_TOO_LONG', message: '수정 지시가 너무 깁니다.' },
    });
    renderBar();

    type('지시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe('수정 지시가 너무 깁니다.'),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isDisabled('재실행')).toBe(false);
  });

  it('revise가 실패하면 Dialog를 닫고 메시지를 보여준다(이동하지 않는다)', async () => {
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockResolvedValue({
      ok: false,
      error: { code: 'NOT_LATEST_ATTEMPT', message: '최신 시도에서만' },
    });
    renderBar();

    type('지시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await clickDialogButton('재실행');

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('최신 시도에서만'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(isDisabled('재실행')).toBe(false);
  });

  it('승인: 확인 Dialog를 거쳐야 API를 부르고, 성공이면 화면을 다시 그린다', async () => {
    approveRun.mockResolvedValue({
      ok: true,
      data: {
        id: 'r1',
        approvalKind: 'publishable',
        postsDir: '/blog/posts/my-post',
        replaced: [],
        leftover: [],
      },
    });
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));

    const dialog = await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    expect(dialog.textContent).toContain('posts/<슬러그>/');
    expect(dialog.textContent).toContain('공개 발행은 일어나지 않습니다');
    expect(approveRun).not.toHaveBeenCalled();

    await clickDialogButton('승인');

    await waitFor(() => expect(approveRun).toHaveBeenCalledWith('r1', { kind: 'publishable' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByText('승인했습니다(발행 가능). 공개 발행은 일어나지 않았습니다.'),
    ).toBeTruthy();
    expect(screen.getByText('산출물을 썼습니다 → /blog/posts/my-post')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('사이클 종료: 판정 메모를 적어야 API를 부르고, 등급 closed와 메모를 보낸다', async () => {
    approveRun.mockResolvedValue({
      ok: true,
      data: { id: 'r1', approvalKind: 'closed', replaced: [], leftover: [] },
    });
    renderBar();

    // 메모 없이 확인하면 보내지 않고 안내만.
    fireEvent.click(screen.getByRole('button', { name: '승인 · 사이클 종료' }));
    const first = await screen.findByRole('dialog', { name: '발행하지 않고 닫을까요?' });
    expect(first.textContent).toContain('blog 폴더에는 아무것도 쓰지 않고');
    await clickDialogButton('사이클 종료');
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        '발행하지 않고 닫으려면 판정 메모를 입력해 주세요.',
      ),
    );
    expect(approveRun).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 사이클 종료' }));
    await screen.findByRole('dialog', { name: '발행하지 않고 닫을까요?' });
    fireEvent.change(screen.getByRole('textbox', { name: '판정 메모(필수)' }), {
      target: { value: ' 문장 결이 달라 발행하지 않음 ' },
    });
    await clickDialogButton('사이클 종료');

    await waitFor(() =>
      expect(approveRun).toHaveBeenCalledWith('r1', {
        kind: 'closed',
        note: '문장 결이 달라 발행하지 않음',
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByText('발행하지 않고 닫았습니다(승인 · 사이클 종료).')).toBeTruthy();
  });

  it('발행 가능 승인의 메모는 선택 — 적으면 같이 보낸다', async () => {
    approveRun.mockResolvedValue({
      ok: true,
      data: { id: 'r1', approvalKind: 'publishable', postsDir: '/p', replaced: [], leftover: [] },
    });
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    fireEvent.change(screen.getByRole('textbox', { name: '판정 메모(선택)' }), {
      target: { value: '그대로 올림' },
    });
    await clickDialogButton('승인');

    await waitFor(() =>
      expect(approveRun).toHaveBeenCalledWith('r1', { kind: 'publishable', note: '그대로 올림' }),
    );
  });

  it('승인 성공에 옮기지 못한 옛 파일이 있으면 경고(alert)로 알린다', async () => {
    approveRun.mockResolvedValue({
      ok: true,
      data: {
        id: 'r1',
        approvalKind: 'publishable',
        postsDir: '/blog/posts/my-post',
        replaced: [],
        leftover: ['old.md'],
      },
    });
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    await clickDialogButton('승인');

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('posts 폴더에 옛 파일이 남았습니다(옮기지 못함): old.md');
  });

  it('승인 Dialog에서 취소하면 API를 부르지 않는다', async () => {
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    await clickDialogButton('취소');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(approveRun).not.toHaveBeenCalled();
  });

  it('승인 실패는 Dialog를 닫고 메시지만', async () => {
    approveRun.mockResolvedValue({
      ok: false,
      error: { code: 'NOT_PENDING_APPROVAL', message: '승인 대기만' },
    });
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    await clickDialogButton('승인');

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('승인 대기만'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
    expect(isDisabled('승인 · 발행 가능')).toBe(false);
  });

  it('API가 도는 동안 컨트롤이 비활성이고 status에 진행 문구가 뜬다(Dialog는 확인 즉시 닫힘)', async () => {
    let finish: (value: unknown) => void = () => {};
    approveRun.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderBar();

    fireEvent.click(screen.getByRole('button', { name: '승인 · 발행 가능' }));
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    await clickDialogButton('승인');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('요청하는 중'));
    expect(
      (screen.getByRole('button', { name: '승인 · 발행 가능' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByRole('button', { name: '재실행' }) as HTMLButtonElement).disabled).toBe(
      true,
    );

    finish({
      ok: true,
      data: {
        id: 'r1',
        approvalKind: 'publishable',
        postsDir: '/blog/posts/my-post',
        replaced: [],
        leftover: [],
      },
    });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    // 성공 안내 상자도 role=status라 바 안의 진행 문구 영역만 본다.
    const bar = screen.getByRole('group', { name: '수정 지시' });
    expect(within(bar).getByRole('status').textContent).toBe('');
    expect(
      (screen.getByRole('button', { name: '승인 · 발행 가능' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  // happy-dom은 disabled 버튼에도 focus()가 먹어 "Dialog 복귀가 disabled에 막혀 body로 떨어지는" 회귀 자체는
  // 재현되지 않는다(Chrome에서만). 이 테스트는 busy 해제 뒤 복귀 effect가 눌렀던 버튼을 잡는 경로를 고정한다.
  it('요청이 끝나면 포커스가 눌렀던 버튼으로 돌아온다(실패 경로)', async () => {
    approveRun.mockResolvedValue({
      ok: false,
      error: { code: 'NOT_PENDING_APPROVAL', message: '승인 대기만' },
    });
    renderBar();

    const approve = screen.getByRole('button', { name: '승인 · 발행 가능' });
    approve.focus();
    fireEvent.click(approve);
    await screen.findByRole('dialog', { name: '발행 가능으로 승인할까요?' });
    await clickDialogButton('승인');

    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('승인 대기만'));
    await waitFor(() => expect(document.activeElement).toBe(approve));
  });

  it('요청 중 언마운트되면(다른 실행 선택) 응답이 와도 이동·새로 그리기를 하지 않는다', async () => {
    let finishRevise: (value: unknown) => void = () => {};
    planRerun.mockResolvedValue({ ok: true, data: PLAN });
    reviseRun.mockReturnValue(new Promise((resolve) => (finishRevise = resolve)));
    const { unmount } = renderBar();

    type('지시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await clickDialogButton('재실행');
    await waitFor(() => expect(reviseRun).toHaveBeenCalled());

    unmount();
    finishRevise({ ok: true, data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(push).not.toHaveBeenCalled();
  });

  it('재실행 경로: 계획 확인 중·요청 중 두 문구가 차례로 뜨고 그동안 컨트롤이 비활성이다', async () => {
    let finishPlan: (value: unknown) => void = () => {};
    let finishRevise: (value: unknown) => void = () => {};
    planRerun.mockReturnValue(new Promise((resolve) => (finishPlan = resolve)));
    reviseRun.mockReturnValue(new Promise((resolve) => (finishRevise = resolve)));
    renderBar();

    type('지시');
    fireEvent.click(screen.getByRole('button', { name: '재실행' }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('계획을 확인하는 중'),
    );
    expect(isDisabled('재실행')).toBe(true);
    expect(isDisabled('승인 · 발행 가능')).toBe(true);

    finishPlan({ ok: true, data: PLAN });
    await screen.findByRole('dialog', { name: '다시 실행할까요?' });
    // 모달이 열린 동안 바깥 live 영역은 aria-hidden — 조회만 hidden으로
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
    await clickDialogButton('재실행');

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('요청하는 중'));
    expect(isDisabled('재실행')).toBe(true);

    finishRevise({ ok: true, data: { run: { id: 'r2' }, previous: { id: 'r1' }, plan: PLAN } });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/runs?tab=active&id=r2'));
  });
});
