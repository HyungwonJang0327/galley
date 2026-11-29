'use client';

import { useState } from 'react';
import {
  ActionBar,
  Badge,
  Button,
  Checkbox,
  Dialog,
  Form,
  FormField,
  Input,
  ListRow,
  ListRows,
  Menu,
  Pagination,
  Popover,
  RadioGroup,
  Select,
  SplitPane,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Tabs,
  Textarea,
  TimelineItem,
  TimelineItems,
  ToastProvider,
  Tooltip,
  useAlert,
  useAwaitDialog,
  useConfirm,
  useToast,
} from 'galley-ui';
import type {
  AwaitDialogRenderProps,
  MenuEntry,
  SelectItem,
  SortDirection,
  TabItem,
  ToastPosition,
} from 'galley-ui';
import styles from './page.module.css';

// 갤러리용 상태 있는 데모. 서버 컴포넌트(page.tsx)는 함수 prop을 넘길 수 없어 여기서 상태를 갖는다.

const ITEMS: SelectItem[] = [
  { value: 'a', label: '첫째 옵션', description: '보조 텍스트', meta: '1 / 5' },
  { value: 'b', label: '둘째 옵션', description: '보조 텍스트', meta: '2 / 10' },
  { value: 'c', label: '셋째 옵션', disabled: true, disabledReason: '사용할 수 없는 항목' },
];

// 아이템 레이아웃 4케이스 — 어떤 경우에도 글자가 세로로 떨어지지 않아야 한다.
const LABEL_ONLY: SelectItem[] = [
  { value: 'a', label: '첫째' },
  { value: 'b', label: '둘째' },
];
const WITH_DESCRIPTION: SelectItem[] = [
  { value: 'a', label: '첫째', description: '보조 텍스트 A' },
  { value: 'b', label: '둘째', description: '보조 텍스트 B' },
];
const WITH_DESCRIPTION_META: SelectItem[] = [
  { value: 'a', label: '첫째', description: '보조 텍스트 A', meta: '1.25 / 10' },
  { value: 'b', label: '둘째', description: '보조 텍스트 B', meta: '5 / 25' },
];
const LONG: SelectItem[] = [
  {
    value: 'a',
    label: '아주 긴 라벨 텍스트가 여기에 들어가면 두 줄까지만 보이고 그 이상은 잘린다 사십자',
    description: '보조 텍스트도 길어지면 한 줄에서 말줄임표로 잘린다 · 두 번째 조각 · 세 번째 조각',
    meta: '10 / 50',
  },
  { value: 'b', label: '둘째', description: '짧은 보조', meta: '1 / 5' },
];

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="제목 예시"
      description="한 줄 설명 텍스트."
      closeLabel="닫기"
      trigger={<Button variant="secondary">Dialog 열기</Button>}
      footer={
        <>
          <Button variant="secondary" onClick={() => setOpen(false)}>
            취소
          </Button>
          <Button onClick={() => setOpen(false)}>확인</Button>
        </>
      }
    >
      본문 내용. Esc·바깥 클릭·닫기 버튼으로 닫힌다.
    </Dialog>
  );
}

// useConfirm · useAwaitDialog: await 한 줄로 결과를 받는다. 결과 글자는 실측(await-dialog.mjs)이 읽는다.
function ConfirmDeleteButton() {
  const { confirm, element } = useConfirm();
  const [result, setResult] = useState('아직 없음');
  return (
    <>
      <Button
        variant="danger"
        onClick={async () => {
          const ok = await confirm({
            title: '삭제할까요?',
            description: '되돌릴 수 없습니다.',
            confirmLabel: '삭제',
            cancelLabel: '취소',
            closeLabel: '닫기',
            tone: 'danger',
          });
          setResult(ok ? '삭제함' : '취소');
        }}
      >
        삭제 확인
      </Button>
      <span data-demo="await-dialog-confirm-result">{result}</span>
      {element}
    </>
  );
}

function RenameDialog({
  initial,
  open,
  onOpenChange,
  resolve,
  cancel,
}: { initial: string } & AwaitDialogRenderProps<string | null>) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="새 이름"
      closeLabel="닫기"
      footer={
        <>
          <Button variant="secondary" onClick={cancel}>
            취소
          </Button>
          <Button onClick={() => resolve(value.trim())} disabled={value.trim() === ''}>
            저장
          </Button>
        </>
      }
    >
      <Input aria-label="이름" value={value} onChange={(e) => setValue(e.target.value)} />
    </Dialog>
  );
}

function RenameButton() {
  const { open, element } = useAwaitDialog<string | null>(null);
  const [name, setName] = useState('초안');
  return (
    <>
      <Button
        variant="secondary"
        onClick={async () => {
          const next = await open((dialog) => <RenameDialog initial={name} {...dialog} />);
          if (next !== null) setName(next);
        }}
      >
        이름 바꾸기
      </Button>
      <span data-demo="await-dialog-name-result">{name}</span>
      {element}
    </>
  );
}

function SavedAlertButton() {
  const { alert, element } = useAlert();
  const [count, setCount] = useState(0);
  return (
    <>
      <Button
        variant="secondary"
        onClick={async () => {
          await alert({
            title: '저장했습니다',
            description: '큐로 돌아갑니다.',
            confirmLabel: '확인',
            closeLabel: '닫기',
          });
          setCount((n) => n + 1);
        }}
      >
        저장 안내
      </Button>
      <span data-demo="await-dialog-alert-result">
        {count === 0 ? '아직 없음' : `닫음 ${count}회`}
      </span>
      {element}
    </>
  );
}

export function AwaitDialogDemo() {
  return (
    <>
      <ConfirmDeleteButton />
      <RenameButton />
      <SavedAlertButton />
    </>
  );
}

function StatefulSelect({ items, label }: { items: SelectItem[]; label: string }) {
  const [value, setValue] = useState<string | null>(items[0]?.value ?? null);
  return <Select value={value} onValueChange={setValue} items={items} aria-label={label} />;
}

export function SelectDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Select
      value={value}
      onValueChange={setValue}
      items={ITEMS}
      placeholder="선택"
      aria-label="옵션 선택"
    />
  );
}

export function SelectDisabledDemo() {
  return (
    <Select value="a" onValueChange={() => {}} items={ITEMS} aria-label="비활성 옵션" disabled />
  );
}

export function SelectLabelOnlyDemo() {
  return <StatefulSelect items={LABEL_ONLY} label="라벨만" />;
}
export function SelectWithDescriptionDemo() {
  return <StatefulSelect items={WITH_DESCRIPTION} label="라벨과 보조" />;
}
export function SelectWithDescriptionMetaDemo() {
  return <StatefulSelect items={WITH_DESCRIPTION_META} label="라벨과 보조와 메타" />;
}
export function SelectLongDemo() {
  return <StatefulSelect items={LONG} label="긴 라벨" />;
}
const PATH_LABEL: SelectItem[] = [
  {
    value: 'a',
    label: 'packages/pipeline/src/evidence/collectors/repository-index/incremental-reindex-job.ts',
    description: '공백이 없는 긴 경로',
  },
  { value: 'b', label: '짧은 라벨' },
];
const FORTY: SelectItem[] = Array.from({ length: 40 }, (_, i) => ({
  value: `item-${i + 1}`,
  label: `항목 ${i + 1}`,
  description: `보조 ${i + 1}`,
}));
const LONG_VALUE: SelectItem[] = [
  { value: 'a', label: '선택된 값이 아주 길어서 트리거 폭을 넘어가면 말줄임표로 잘린다' },
  { value: 'b', label: '짧은 값' },
];

/** 공백 없는 80자 경로 라벨. */
export function SelectPathLabelDemo() {
  return <StatefulSelect items={PATH_LABEL} label="경로 라벨" />;
}
/** 항목 40개, 35번째 선택 — 열릴 때 선택 항목이 보여야 한다. */
export function SelectFortyDemo() {
  const [value, setValue] = useState<string | null>('item-35');
  return <Select value={value} onValueChange={setValue} items={FORTY} aria-label="항목 40개" />;
}
/** 트리거에 긴 선택값 — 폭은 부모가 정한다. */
export function SelectLongValueDemo() {
  return <StatefulSelect items={LONG_VALUE} label="긴 선택값" />;
}
/** 화면 하단: 아래 공간이 모자라면 팝업이 위로 뒤집힌다. */
export function SelectAtBottomDemo() {
  return <StatefulSelect items={WITH_DESCRIPTION_META} label="화면 하단" />;
}

// Menu 데모 — 트리거 aria-label은 verify:layout(menu.mjs)이 찾는 이름이다.
const MENU_BASIC: MenuEntry[] = [
  { id: 'first', label: '첫째' },
  { id: 'second', label: '둘째' },
  { id: 'third', label: '셋째', disabled: true, disabledReason: '사용할 수 없는 항목' },
  { type: 'separator' },
  { id: 'fourth', label: '넷째' },
];
const MENU_DESCRIPTION_META: MenuEntry[] = [
  { id: 'first', label: '첫째', description: '보조 텍스트 A', meta: '⌘1' },
  { id: 'second', label: '둘째', description: '보조 텍스트 B', meta: '⌘2' },
];
const MENU_LONG: MenuEntry[] = [
  {
    id: 'long',
    label: '아주 긴 라벨 텍스트가 여기에 들어가면 두 줄까지만 보이고 그 이상은 잘린다 사십자',
    description: '보조 텍스트도 길어지면 한 줄에서 말줄임표로 잘린다 · 두 번째 조각 · 세 번째 조각',
  },
  {
    id: 'path',
    label: 'packages/pipeline/src/evidence/collectors/repository-index/incremental-reindex-job.ts',
  },
];

function labelOf(items: MenuEntry[], id: string): string {
  const item = items.find((entry) => !('type' in entry) && entry.id === id);
  return item && !('type' in item) ? item.label : id;
}

// 요소를 직접 넘긴다 — Menu가 트리거 props·ref를 병합하므로 props를 버리는 래퍼 컴포넌트는 안 된다.
function menuTrigger(label: string) {
  return (
    <Button variant="ghost" size="sm" aria-label={label}>
      ⋮
    </Button>
  );
}

/** 행 끝 ⋮ 메뉴. 고른 항목을 행 보조 텍스트에 보여준다. */
function MenuRow({ title, label, items }: { title: string; label: string; items: MenuEntry[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <ListRow
      title={title}
      meta={selected ? `선택: ${selected}` : '⋮를 눌러 메뉴 열기'}
      actions={
        <Menu
          trigger={menuTrigger(label)}
          items={items}
          onSelect={(id) => setSelected(labelOf(items, id))}
        />
      }
    />
  );
}

export function MenuRowsDemo() {
  return (
    <ListRows>
      <MenuRow title="라벨만 · disabled · 구분선" label="메뉴 기본" items={MENU_BASIC} />
      <MenuRow title="라벨 + 보조 + 메타" label="메뉴 보조와 메타" items={MENU_DESCRIPTION_META} />
      <MenuRow
        title="긴 라벨(40자) · 긴 보조 · 공백 없는 경로"
        label="메뉴 긴 라벨"
        items={MENU_LONG}
      />
    </ListRows>
  );
}

/** 화면 하단: 아래 공간이 모자라면 팝업이 위로 뒤집힌다. */
export function MenuAtBottomDemo() {
  return <Menu trigger={menuTrigger('메뉴 화면 하단')} items={MENU_BASIC} onSelect={() => {}} />;
}

/**
 * 2분할 상세형(B) 골격 데모. TimelineItem 펼침이 클라이언트 상태라 여기에 둔다.
 * verify:layout이 aria-label과 data-demo에 결합해 실측한다 — 바꾸면 split-pane.mjs도 맞춘다.
 */
export function SplitPaneDemo() {
  return (
    <div className={styles.splitPaneBox}>
      <SplitPane
        listLabel="목록 영역"
        detailLabel="상세 영역"
        header={
          <div className={styles.pad}>
            <strong>항목 제목</strong> <Badge tone="warning">상태</Badge>
          </div>
        }
        footer={
          <ActionBar
            aria-label="하단 액션 바"
            actions={
              <>
                <Button variant="secondary" size="sm">
                  보조
                </Button>
                <Button size="sm">주요</Button>
              </>
            }
          >
            <Input aria-label="지시 입력" placeholder="지시 입력" />
          </ActionBar>
        }
        list={
          <ListRows>
            {Array.from({ length: 10 }, (_, i) => (
              <ListRow
                key={i}
                title={`항목 ${i + 1}`}
                meta="보조 · 텍스트"
                trailing={<Badge tone={i === 0 ? 'info' : 'neutral'}>상태</Badge>}
                isActive={i === 0}
              />
            ))}
          </ListRows>
        }
      >
        <TimelineItems data-demo="상세 본문">
          <TimelineItem
            status="done"
            statusLabel="완료"
            title="첫째 줄(펼침 있음)"
            meta="12초 · 1.2k 토큰"
            trailing={
              <Button variant="ghost" size="sm">
                보기
              </Button>
            }
          >
            펼침 영역. 내용은 앱이 넣는다.
          </TimelineItem>
          <TimelineItem
            status="done"
            statusLabel="완료"
            title="둘째 줄"
            meta="8초 · 900 토큰"
            trailing={<Badge tone="success">완료</Badge>}
          />
          <TimelineItem
            status="active"
            statusLabel="진행 중"
            title="셋째 줄"
            meta="진행 중"
            trailing={
              <Badge tone="info" pulse>
                진행
              </Badge>
            }
          />
          <TimelineItem
            status="failed"
            statusLabel="실패"
            title="넷째 줄"
            meta="3초 · 오류"
            trailing={<Badge tone="danger">실패</Badge>}
          />
          <TimelineItem status="pending" statusLabel="대기" title="다섯째 줄" meta="대기" />
          <TimelineItem status="pending" statusLabel="대기" title="여섯째 줄" meta="대기" />
          <TimelineItem status="pending" statusLabel="대기" title="일곱째 줄" meta="대기" />
          <TimelineItem
            status="pending"
            statusLabel="대기"
            title="여덟째 줄(마지막 — 세로선 끊김)"
            meta="대기"
            isLast
          />
        </TimelineItems>
      </SplitPane>
    </div>
  );
}

export function CheckboxDemo() {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox checked={checked} onCheckedChange={setChecked}>
      체크 항목
    </Checkbox>
  );
}

export function CheckboxIndeterminateDemo() {
  const [checked, setChecked] = useState(false);
  return (
    <Checkbox checked={checked} onCheckedChange={setChecked} indeterminate={!checked}>
      일부 선택
    </Checkbox>
  );
}

// 서버 컴포넌트(page.tsx)는 onCheckedChange 같은 함수 prop을 넘길 수 없어 정적 데모도 여기.
export function CheckboxDisabledDemo() {
  return (
    <Checkbox checked onCheckedChange={() => {}} disabled>
      비활성
    </Checkbox>
  );
}

export function CheckboxUnlabeledDemo() {
  const [checked, setChecked] = useState(false);
  return <Checkbox checked={checked} onCheckedChange={setChecked} aria-label="라벨 없는 체크" />;
}

// 토글 횟수를 같이 보여준다 — label 감싸기에서 클릭 한 번이 두 번 토글되지 않는지 확인.
// verify:layout(switch.mjs)이 라벨 문구와 data-demo="switch-count"에 결합한다 — 바꾸면 스크립트도 맞춘다.
export function SwitchDemo() {
  const [checked, setChecked] = useState(false);
  const [count, setCount] = useState(0);
  return (
    <>
      <Switch
        checked={checked}
        onCheckedChange={(next) => {
          setChecked(next);
          setCount((n) => n + 1);
        }}
      >
        스위치 항목
      </Switch>
      <span data-demo="switch-count">토글 {count}회</span>
    </>
  );
}

export function SwitchDisabledDemo() {
  return (
    <>
      <Switch checked={false} onCheckedChange={() => {}} disabled>
        비활성(꺼짐)
      </Switch>
      <Switch checked onCheckedChange={() => {}} disabled>
        비활성(켜짐)
      </Switch>
    </>
  );
}

export function SwitchUnlabeledDemo() {
  const [checked, setChecked] = useState(true);
  return <Switch checked={checked} onCheckedChange={setChecked} aria-label="라벨 없는 스위치" />;
}

// verify:layout(radio.mjs)이 그룹 aria-label("세로 라디오"·"가로 라디오")과 아래 구성에 결합한다 —
// 세로: 처음에 선택된 항목·긴 보조·disabled 항목이 있어야 하고, 가로: 미선택에서 시작해야 한다.
const RADIO_ITEMS = [
  { value: 'first', label: '첫째 선택지', description: '라벨 아래 한 줄 보조 설명' },
  {
    value: 'second',
    label: '둘째 선택지',
    description:
      '보조 설명은 이름이 아니라 설명으로 읽힌다. 한 줄을 넘기면 말줄임으로 잘린다 — 그룹 폭을 넘겨 부모를 밀어내지 않는지 보려고 일부러 길게 쓴 문장이다.',
  },
  {
    value: 'third',
    label: '고를 수 없는 선택지',
    description: '항목 단위 disabled',
    disabled: true,
  },
];

const RADIO_SHORT_ITEMS = [
  { value: 'a', label: '가' },
  { value: 'b', label: '나' },
  { value: 'c', label: '다' },
];

export function RadioGroupDemo() {
  const [value, setValue] = useState<string | null>('first');
  return (
    <RadioGroup
      value={value}
      onValueChange={setValue}
      items={RADIO_ITEMS}
      aria-label="세로 라디오"
    />
  );
}

export function RadioGroupHorizontalDemo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <RadioGroup
      value={value}
      onValueChange={setValue}
      items={RADIO_SHORT_ITEMS}
      aria-label="가로 라디오"
      orientation="horizontal"
    />
  );
}

export function RadioGroupDisabledDemo() {
  return (
    <RadioGroup
      value="b"
      onValueChange={() => {}}
      items={RADIO_SHORT_ITEMS}
      aria-label="비활성 라디오"
      orientation="horizontal"
      disabled
    />
  );
}

// 서버가 돌려준 오류 흉내. 객체가 매 렌더 새로 만들어지지 않게 모듈 상수로 둔다.
const FORM_SERVER_ERRORS = { email: '이미 쓰고 있는 주소' };

const FORM_SELECT_ITEMS = [
  { value: 'a', label: '첫째' },
  { value: 'b', label: '둘째' },
];

// verify:layout(form-field.mjs)이 form aria-label·컨트롤 name·data-demo="form-submit-count"에 결합한다 —
// 이름 칸은 필수·빈 값으로 시작, 메모(Textarea)는 비어 있는 동안 앱 오류, 선택(Select)은 고르기 전까지 앱 오류,
// 이메일은 Form errors(서버 오류 흉내)가 있는 필드여야 한다.
// 라벨·설명·오류가 컨트롤에 연결되는 모습. required는 필드에만 적는다 — 안쪽 컨트롤이 물려받아
// 제출 검증에 참여한다. Form 안이라 말풍선 대신 오류가 필드 아래에 뜨고 첫 오류 칸으로 포커스가 간다.
export function FormFieldDemo() {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [mode, setMode] = useState<string | null>('a');
  const [submitted, setSubmitted] = useState(0);
  return (
    <Form
      className={styles.formGrid}
      aria-label="폼 필드 데모"
      errors={FORM_SERVER_ERRORS}
      onFormSubmit={() => setSubmitted((n) => n + 1)}
    >
      <FormField label="이름" description="필수 — 비운 채 제출하면 오류가 여기 뜬다" required>
        <Input name="name" value={name} onChange={(event) => setName(event.target.value)} />
      </FormField>
      <FormField label="이메일" description="Form errors로 온 오류 — 값을 바꾸면 지워진다">
        <Input name="email" type="email" defaultValue="taken@example.com" />
      </FormField>
      {/* 앱이 넘기는 error: 오류가 있는 동안 제출을 막으므로 값이 생기면 앱이 지운다. */}
      <FormField
        label="메모"
        error={note === '' ? '앱이 넘긴 오류 — 메모를 입력하세요' : undefined}
      >
        <Textarea name="note" value={note} onChange={(event) => setNote(event.target.value)} />
      </FormField>
      <FormField
        label="선택"
        description="Select도 라벨로 이름이 잡힌다"
        error={choice === null ? '하나를 고르세요' : undefined}
      >
        <Select name="choice" value={choice} onValueChange={setChoice} items={FORM_SELECT_ITEMS} />
      </FormField>
      <FormField label="켜기" description="Switch는 내용 폭만큼만">
        <Switch name="enabled" checked={enabled} onCheckedChange={setEnabled} />
      </FormField>
      <FormField label="방식" description="그룹 이름은 필드 라벨이 우선한다">
        <RadioGroup
          name="mode"
          value={mode}
          onValueChange={setMode}
          items={FORM_SELECT_ITEMS}
          // Field 안에서는 필드 라벨(aria-labelledby)이 그룹 이름으로 우선한다 — 타입이 필수라 같은 문구를 넘긴다.
          aria-label="방식"
          orientation="horizontal"
        />
      </FormField>
      <div>
        <Button type="submit" size="sm">
          제출
        </Button>{' '}
        <span data-demo="form-submit-count">제출 {submitted}회</span>
      </div>
    </Form>
  );
}

// verify:layout(popover.mjs)이 트리거 글자("팝오버 기본"·"팝오버 오른쪽"·"팝오버 화면 하단")에 결합한다 —
// "팝오버 기본"의 본문에는 포커스 가능 요소가 없어야 한다(팝업 자체의 포커스 링을 잰다).
// Popover: 비제어(열림 상태를 앱이 들지 않는다)가 기본. 마지막 것만 제어형 — 본문 버튼이 밖에서 닫는다.
export function PopoverDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Popover
        title="팝오버 제목"
        trigger={
          <Button variant="secondary" size="sm">
            팝오버 기본
          </Button>
        }
      >
        트리거를 누르면 열리고 Esc·바깥 클릭으로 닫힌다. 본문이 길면 상한 폭에서 줄바꿈된다.
      </Popover>
      <Popover
        aria-label="오른쪽 팝오버"
        side="right"
        align="start"
        trigger={
          <Button variant="secondary" size="sm">
            팝오버 오른쪽
          </Button>
        }
      >
        제목 없이 본문만(이름은 aria-label)
      </Popover>
      <Popover
        title="제어형"
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button variant="secondary" size="sm">
            팝오버 제어형
          </Button>
        }
      >
        <p>본문에 버튼을 넣을 수 있다.</p>
        <Button size="sm" onClick={() => setOpen(false)}>
          확인하고 닫기
        </Button>
      </Popover>
    </>
  );
}

// Dialog 안의 Popover(P7i): Esc·Dialog 안쪽 클릭은 팝오버만, Dialog 밖(배경) 클릭은 둘 다 닫는다. verify:layout(popover-in-dialog.mjs)이
// 트리거 글자("팝오버 든 Dialog 열기"·"Dialog 안 팝오버")와 Dialog 제목("팝오버 든 Dialog")에 결합한다.
export function PopoverInDialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="팝오버 든 Dialog"
      description="안쪽 팝오버가 열린 동안 Esc와 이 안쪽 클릭은 팝오버만 닫는다."
      closeLabel="닫기"
      trigger={
        <Button variant="secondary" size="sm">
          팝오버 든 Dialog 열기
        </Button>
      }
      footer={<Button onClick={() => setOpen(false)}>확인</Button>}
    >
      <Popover
        title="Dialog 안 팝오버"
        trigger={
          <Button variant="secondary" size="sm">
            Dialog 안 팝오버
          </Button>
        }
      >
        Dialog 위에 뜬다.
      </Popover>
    </Dialog>
  );
}

export function PopoverAtBottomDemo() {
  return (
    <Popover
      title="화면 하단"
      trigger={
        <Button variant="secondary" size="sm">
          팝오버 화면 하단
        </Button>
      }
    >
      아래 공간이 없으면 트리거 위로 뒤집힌다.
    </Popover>
  );
}

// Toast: Provider는 앱 셸에 한 번 두는 것이지만 갤러리는 자기 Provider를 가진다(뷰포트가 화면 모서리에 뜬다).
// Provider를 둘 두면 F6 전역 리스너가 서로 싸우므로 position은 토글 하나로 바꾼다.
function ToastButtons({
  position,
  onTogglePosition,
}: {
  position: ToastPosition;
  onTogglePosition: () => void;
}) {
  const { toast, close } = useToast();
  const [count, setCount] = useState(0);
  const fire = (tone: 'info' | 'success' | 'warning' | 'danger') => {
    const n = count + 1;
    setCount(n);
    toast({
      title: `${tone} 토스트 ${n}`,
      description: tone === 'danger' ? '잠시 뒤 다시 시도하세요.' : undefined,
      tone,
      duration: 0,
    });
  };
  return (
    <div className={styles.row}>
      <Button variant="secondary" size="sm" onClick={() => fire('info')}>
        info
      </Button>
      <Button variant="secondary" size="sm" onClick={() => fire('success')}>
        success
      </Button>
      <Button variant="secondary" size="sm" onClick={() => fire('warning')}>
        warning
      </Button>
      <Button variant="secondary" size="sm" onClick={() => fire('danger')}>
        danger
      </Button>
      <Button variant="ghost" size="sm" onClick={() => close()}>
        모두 닫기
      </Button>
      <Button variant="ghost" size="sm" onClick={onTogglePosition}>
        위치 바꾸기
      </Button>
      <span className={styles.groupLabel}>
        띄운 수 {count} · 위치 {position}
      </span>
    </div>
  );
}

export function ToastDemo() {
  const [position, setPosition] = useState<ToastPosition>('top-right');
  return (
    <ToastProvider limit={3} position={position} aria-label="알림" closeLabel="닫기">
      <ToastButtons
        position={position}
        onTogglePosition={() =>
          setPosition((p) => (p === 'top-right' ? 'bottom-right' : 'top-right'))
        }
      />
    </ToastProvider>
  );
}

// Tooltip 트리거는 props·ref를 DOM까지 넘기는 요소여야 한다 — 클라이언트 파일에서 만든다.
export function TooltipDemo() {
  return (
    <>
      <Tooltip
        content="위에 뜨는 설명"
        trigger={
          <Button variant="secondary" size="sm">
            위
          </Button>
        }
      />
      <Tooltip
        content="오른쪽에 뜨는 설명"
        side="right"
        trigger={
          <Button variant="secondary" size="sm">
            오른쪽
          </Button>
        }
      />
      <Tooltip
        content="아이콘 버튼의 접근성 이름은 aria-label이 갖고, 툴팁은 보조 설명만 한다"
        trigger={
          <Button variant="ghost" size="sm" aria-label="설정">
            ⚙
          </Button>
        }
      />
    </>
  );
}

const TAB_ITEMS: TabItem[] = [
  { value: 'a', label: '첫째', count: 3, content: '첫째 탭 내용' },
  { value: 'b', label: '둘째', count: 0, content: '둘째 탭 내용' },
  { value: 'c', label: '셋째', disabled: true },
];

// Pagination: 제어형이라 상태를 여기서 든다(실제 자리는 아직 없다 — 라이브러리 채우기, decisions/component-gallery.md).
export function PaginationDemo({ initial = 12 }: { initial?: number }) {
  const [page, setPage] = useState(initial);
  return (
    <Pagination
      page={page}
      pageCount={24}
      onPageChange={setPage}
      aria-label="페이지 이동"
      labels={{ previous: '이전 페이지', next: '다음 페이지', page: (n) => `${n}페이지` }}
    />
  );
}

export function PaginationShortDemo() {
  const [page, setPage] = useState(1);
  return (
    <Pagination page={page} pageCount={5} onPageChange={setPage} aria-label="페이지 이동(짧음)" />
  );
}

export function PaginationFirstLastDemo() {
  const [page, setPage] = useState(7);
  return (
    <Pagination
      page={page}
      pageCount={24}
      onPageChange={setPage}
      showFirstLast
      aria-label="페이지 이동(처음·끝)"
    />
  );
}

// Table 정렬 데모: 정렬 상태·정렬 자체는 앱(여기)이 한다. ui는 aria-sort·버튼만(decisions/table-component.md).
const TABLE_ROWS = [
  { name: '첫째 항목', owner: '김', count: 12, updated: '2026-01-04' },
  { name: '둘째 항목', owner: '이', count: 3, updated: '2026-02-11' },
  { name: '셋째 항목', owner: '박', count: 48, updated: '2026-03-20' },
  { name: '넷째 항목', owner: '최', count: 7, updated: '2026-04-02' },
];
type TableSortKey = 'name' | 'count';

export function TableSortableDemo() {
  const [key, setKey] = useState<TableSortKey>('name');
  const [dir, setDir] = useState<SortDirection>('ascending');
  const toggle = (next: TableSortKey) => {
    if (next === key) setDir(dir === 'ascending' ? 'descending' : 'ascending');
    else {
      setKey(next);
      setDir('ascending');
    }
  };
  const rows = [...TABLE_ROWS].sort((a, b) => {
    const c = key === 'name' ? a.name.localeCompare(b.name, 'ko') : a.count - b.count;
    return dir === 'ascending' ? c : -c;
  });
  return (
    <Table aria-label="정렬 표">
      <TableHead>
        <TableRow>
          <TableHeaderCell
            sortDirection={key === 'name' ? dir : null}
            onSort={() => toggle('name')}
          >
            이름
          </TableHeaderCell>
          <TableHeaderCell>담당</TableHeaderCell>
          <TableHeaderCell
            numeric
            sortDirection={key === 'count' ? dir : null}
            onSort={() => toggle('count')}
          >
            수
          </TableHeaderCell>
          <TableHeaderCell>갱신</TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.name} interactive>
            <TableCell>{r.name}</TableCell>
            <TableCell>{r.owner}</TableCell>
            <TableCell numeric>{r.count}</TableCell>
            <TableCell>{r.updated}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function PaginationDisabledDemo() {
  return <Pagination page={3} pageCount={10} onPageChange={() => {}} disabled />;
}

export function TabsDemo() {
  const [value, setValue] = useState('a');
  return <Tabs value={value} onValueChange={setValue} items={TAB_ITEMS} aria-label="탭 데모" />;
}

// 툴바 filters 슬롯 데모: Select + Checkbox. 서버 컴포넌트는 onValueChange를 넘길 수 없어 여기.
const FILTER_ITEMS: SelectItem[] = [
  { value: 'all', label: '전체' },
  { value: 'x', label: '첫째 분류' },
  { value: 'y', label: '둘째 분류' },
];

export function ToolbarFiltersDemo() {
  const [value, setValue] = useState<string | null>('all');
  const [only, setOnly] = useState(false);
  return (
    <>
      <div className={styles.filterBox}>
        <Select value={value} onValueChange={setValue} items={FILTER_ITEMS} aria-label="필터" />
      </div>
      <Checkbox checked={only} onCheckedChange={setOnly}>
        표시된 것만
      </Checkbox>
    </>
  );
}
