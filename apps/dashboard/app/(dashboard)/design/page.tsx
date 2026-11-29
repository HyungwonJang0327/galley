import {
  Avatar,
  Breadcrumb,
  Badge,
  Button,
  Card,
  EmptyState,
  InlineAlert,
  Input,
  ListRow,
  ListRows,
  ListToolbar,
  ListToolbarTab,
  PageHeader,
  Separator,
  Skeleton,
  StatTile,
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
} from 'galley-ui';
import styles from './page.module.css';

// Table 데모 행(서버에서 그리는 정적 표 — 정렬 데모는 PrimitiveDemos).
const GALLERY_TABLE_ROWS = [
  { name: '첫째 항목', owner: '김', count: 12, updated: '2026-01-04' },
  { name: '둘째 항목', owner: '이', count: 3, updated: '2026-02-11' },
  { name: '셋째 항목', owner: '박', count: 48, updated: '2026-03-20' },
  { name: '넷째 항목', owner: '최', count: 7, updated: '2026-04-02' },
];
import {
  AwaitDialogDemo,
  CheckboxDemo,
  CheckboxDisabledDemo,
  CheckboxIndeterminateDemo,
  CheckboxUnlabeledDemo,
  DialogDemo,
  FormFieldDemo,
  MenuAtBottomDemo,
  MenuRowsDemo,
  PaginationDemo,
  PaginationDisabledDemo,
  PaginationFirstLastDemo,
  PaginationShortDemo,
  PopoverAtBottomDemo,
  PopoverDemo,
  PopoverInDialogDemo,
  RadioGroupDemo,
  RadioGroupDisabledDemo,
  RadioGroupHorizontalDemo,
  SelectAtBottomDemo,
  SelectDemo,
  SelectDisabledDemo,
  SelectFortyDemo,
  SelectLabelOnlyDemo,
  SelectLongValueDemo,
  SelectPathLabelDemo,
  TableSortableDemo,
  SelectLongDemo,
  SelectWithDescriptionDemo,
  SelectWithDescriptionMetaDemo,
  SplitPaneDemo,
  SwitchDemo,
  SwitchDisabledDemo,
  SwitchUnlabeledDemo,
  TabsDemo,
  ToastDemo,
  ToolbarFiltersDemo,
  TooltipDemo,
} from './PrimitiveDemos';
import { ThemeToggle } from './ThemeToggle';

// 개발 보조 갤러리(decisions/component-gallery.md). 셸 안에서 galley-ui 공개 배럴만
// 소비해 컴포넌트를 상태별로 렌더한다. 도메인 무지 — 컴포넌트 추가 시 여기에 얹는다.
export default function DesignPage() {
  return (
    <>
      <PageHeader
        title="컴포넌트 갤러리"
        actions={
          <>
            <ThemeToggle />
            <Button>액션 예시</Button>
          </>
        }
      />
      <div className={styles.sections}>
        <Card>
          <h2 className={styles.sectionTitle}>타이포 토큰</h2>
          <div className={styles.group}>
            <p className={styles.groupLabel}>--ui-font-sans · --ui-font-mono</p>
            <p className={styles.typeSample}>
              본문 글꼴 — 시스템 산세리프 스택(한글 Apple SD Gothic Neo · Noto Sans KR).
            </p>
            <p className={styles.typeSample}>
              고정폭 토큰은 코드·경로·해시에 —{' '}
              <code className={styles.mono}>packages/ui/src/tokens/tokens.css:52</code>{' '}
              <code className={styles.mono}>a49d5b6</code>
            </p>
          </div>
        </Card>
        <Card>
          <h2 className={styles.sectionTitle}>Button</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>variant</span>
            <div className={styles.row}>
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>size</span>
            <div className={styles.row}>
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>disabled</span>
            <div className={styles.row}>
              <Button disabled>Primary</Button>
              <Button variant="secondary" disabled>
                Secondary
              </Button>
              <Button variant="danger" disabled>
                Danger
              </Button>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              render(버튼 모양 링크 — 앱은 Next Link를 넘긴다)
            </span>
            <div className={styles.row}>
              <Button render={<a href="/queue" />}>링크 버튼</Button>
              <Button variant="secondary" render={<a href="/queue?tab=candidates" />}>
                보조 링크 버튼
              </Button>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Avatar</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>size sm · md · lg (머리글자)</span>
            <div className={styles.row} data-demo="avatar-sizes">
              <Avatar name="홍길동" size="sm" />
              <Avatar name="Ada Lovelace" />
              <Avatar name="Ada Lovelace" size="lg" />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>이미지 · 깨진 이미지(머리글자로)</span>
            <div className={styles.row} data-demo="avatar-images">
              <Avatar
                name="Ada Lovelace"
                size="lg"
                src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='80' height='40'><rect width='80' height='40' fill='%2360a5fa'/></svg>"
              />
              <Avatar name="Ada Lovelace" size="lg" src="/__galley-missing-avatar__.png" />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Breadcrumb</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              그룹(링크 없음) › 현재 — 링크 항목은 render로(앱은 Next Link를 넘긴다)
            </span>
            <div data-demo="breadcrumb">
              <Breadcrumb
                aria-label="현재 위치"
                items={[
                  { label: '홈', render: <a href="/" /> },
                  { label: '설정' },
                  { label: '모델·비용' },
                ]}
              />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>PageHeader eyebrow 슬롯에 둔 모양</span>
            <div data-demo="breadcrumb-header">
              <PageHeader
                title="모델·비용"
                eyebrow={
                  <Breadcrumb
                    aria-label="현재 위치(예시)"
                    items={[{ label: '설정' }, { label: '모델·비용' }]}
                  />
                }
                actions={<Button size="sm">액션</Button>}
              />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Table</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              기본(md) — 숫자 열은 numeric(오른쪽·tabular), 둘째 행 selected. 정렬·필터는 앱이 한다.
            </span>
            <div data-demo="table">
              <Table aria-label="기본 표">
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>이름</TableHeaderCell>
                    <TableHeaderCell>담당</TableHeaderCell>
                    <TableHeaderCell numeric>수</TableHeaderCell>
                    <TableHeaderCell>갱신</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {GALLERY_TABLE_ROWS.map((r, i) => (
                    <TableRow key={r.name} selected={i === 1}>
                      <TableCell>{r.name}</TableCell>
                      <TableCell>{r.owner}</TableCell>
                      <TableCell numeric>{r.count}</TableCell>
                      <TableCell>{r.updated}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              정렬 가능 머리글(이름·수) — aria-sort는 한 열만, 머리글은 버튼. 행 interactive.
            </span>
            <div data-demo="table-sortable">
              <TableSortableDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>밀도 sm</span>
            <div data-demo="table-compact">
              <Table aria-label="촘촘한 표" density="sm">
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>이름</TableHeaderCell>
                    <TableHeaderCell numeric>수</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {GALLERY_TABLE_ROWS.map((r) => (
                    <TableRow key={r.name}>
                      <TableCell>{r.name}</TableCell>
                      <TableCell numeric>{r.count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              stickyHeader — 래퍼(className)에 max-height를 주면 머리글이 위에 남는다
            </span>
            <div data-demo="table-sticky">
              <Table aria-label="고정 머리글 표" stickyHeader className={styles.tableScroll}>
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>번호</TableHeaderCell>
                    <TableHeaderCell>이름</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {Array.from({ length: 12 }, (_, i) => (
                    <TableRow key={i}>
                      <TableCell numeric>{i + 1}</TableCell>
                      <TableCell>{`항목 ${i + 1}`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>빈 표 — 머리글은 남고 TableEmptyRow 한 칸</span>
            <div data-demo="table-empty">
              <Table aria-label="빈 표">
                <TableHead>
                  <TableRow>
                    <TableHeaderCell>이름</TableHeaderCell>
                    <TableHeaderCell>담당</TableHeaderCell>
                    <TableHeaderCell numeric>수</TableHeaderCell>
                    <TableHeaderCell>갱신</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  <TableEmptyRow colSpan={4}>아직 항목이 없습니다.</TableEmptyRow>
                </TableBody>
              </Table>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Pagination</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              24쪽 중 12쪽(생략 양쪽) — 클릭하면 이동, 현재만 aria-current. 한국어 라벨은 앱이
              넘긴다.
            </span>
            <div data-demo="pagination">
              <PaginationDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>5쪽(생략 없음, 첫 쪽이라 이전 비활성)</span>
            <div data-demo="pagination-short">
              <PaginationShortDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>처음·끝 버튼(showFirstLast)</span>
            <div data-demo="pagination-first-last">
              <PaginationFirstLastDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>disabled(로딩 중)</span>
            <div data-demo="pagination-disabled">
              <PaginationDisabledDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Badge</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>tone</span>
            <div className={styles.row}>
              <Badge tone="neutral">neutral</Badge>
              <Badge tone="info">info</Badge>
              <Badge tone="warning">warning</Badge>
              <Badge tone="success">success</Badge>
              <Badge tone="danger">danger</Badge>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>pulse</span>
            <div className={styles.row}>
              <Badge tone="info" pulse>
                실행 중
              </Badge>
              <Badge tone="success" pulse>
                진행
              </Badge>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Card</h2>
          <div className={styles.row}>
            <Card className={styles.innerCard}>surface·라운드·그림자로 본문을 감싸는 카드.</Card>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>InlineAlert</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              tone — info·success는 role=&quot;status&quot;, warning·danger는 role=&quot;alert&quot;
            </span>
            <div className={styles.stack} data-demo="alert-tones">
              <InlineAlert tone="info">참고할 내용이 있습니다.</InlineAlert>
              <InlineAlert tone="success">저장했습니다.</InlineAlert>
              <InlineAlert tone="warning">일부 항목이 비어 있습니다.</InlineAlert>
              <InlineAlert tone="danger">불러오지 못했습니다.</InlineAlert>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              제목 + 여러 줄 본문 + action 슬롯 — 아이콘은 첫 줄에, 액션은 오른쪽 끝에
            </span>
            <div className={styles.alertBox} data-demo="alert-multiline">
              <InlineAlert
                tone="danger"
                title="불러오지 못했습니다"
                action={
                  <Button variant="secondary" size="sm">
                    다시 시도
                  </Button>
                }
              >
                좁은 상자 안에서는 본문이 여러 줄로 접힌다. 접혀도 아이콘은 첫 줄 옆에 남고 액션
                버튼은 줄어들지 않는다.
              </InlineAlert>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              variant=&quot;plain&quot; — 상자 없이 아이콘과 글자만. 목록 행 안처럼 상자를 또 두기
              어색한 자리
            </span>
            <div className={styles.stack} data-demo="alert-plain">
              <InlineAlert tone="danger" variant="plain">
                저장하지 못했습니다.
              </InlineAlert>
              <InlineAlert tone="success" variant="plain">
                저장했습니다.
              </InlineAlert>
              <ListRows>
                <ListRow
                  title="행 안에 놓인 plain 알림"
                  meta="보조 텍스트"
                  trailing={
                    <InlineAlert tone="danger" variant="plain">
                      옮기지 못했습니다
                    </InlineAlert>
                  }
                />
              </ListRows>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Separator</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>수평(기본) — role=&quot;separator&quot;</span>
            <Separator />
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              수직 — flex 행 안에서 부모 높이를 채운다(선 높이 = 가장 큰 자식인 버튼 높이)
            </span>
            <div className={styles.row}>
              <span>글자</span>
              <Separator orientation="vertical" />
              <Button variant="secondary">버튼</Button>
              <Separator orientation="vertical" />
              <span>글자</span>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              decorative — 모양은 같고 role=&quot;none&quot;(보조 기술이 읽지 않음)
            </span>
            <Separator decorative />
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Skeleton</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              radius sm(기본)·md·lg·pill — width·height는 CSS 값(토큰 우선), 숫자(px)는 토큰에 없는
              치수일 때만. 전부 aria-hidden
            </span>
            <div className={styles.row} data-demo="skeleton-shapes">
              <Skeleton width={120} height={16} />
              <Skeleton radius="md" width={120} height={40} />
              <Skeleton radius="pill" width={40} height={40} />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              flex 행 안 — 폭 없는 Skeleton은 형제와 폭을 나누고(넘치지 않음), 폭을 준 것은 눌리지
              않는다
            </span>
            <div className={styles.loadingRow} data-demo="skeleton-flex">
              <Skeleton radius="pill" width="var(--ui-space-5)" height="var(--ui-space-5)" />
              <Skeleton />
              <Button variant="secondary" size="sm" className={styles.noShrink}>
                버튼
              </Button>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              lines=3 — 줄 수만큼 쌓고 마지막 줄은 짧게. 높이 기본은 글자 높이(1em)
            </span>
            <div className={styles.alertBox} data-demo="skeleton-lines">
              <Skeleton lines={3} />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              불러오는 카드 — Skeleton은 자리만 잡는다. 부모의 aria-busy=&quot;true&quot;는 낭독
              보류 힌트일 뿐이라, &quot;불러오는 중&quot; 안내는 그 밖의 시각 숨김
              role=&quot;status&quot; 텍스트가 한다
            </span>
            <div className={styles.loadingWrap}>
              <span role="status" className={styles.srOnly}>
                불러오는 중
              </span>
              <div className={styles.loadingCard} aria-busy="true" data-demo="skeleton-card">
                <Skeleton radius="pill" width={40} height={40} />
                <div className={styles.loadingBody}>
                  <Skeleton width="40%" height="var(--ui-text-h2)" />
                  <Skeleton lines={2} />
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>PageHeader</h2>
          <PageHeader
            title="제목 예시"
            actions={
              <Button variant="secondary" size="sm">
                액션
              </Button>
            }
          />
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>ListToolbar · ListRow</h2>
          <ListToolbar
            tabs={
              <>
                <ListToolbarTab label="첫째" count={3} isActive />
                <ListToolbarTab label="둘째" count={12} />
                <ListToolbarTab label="셋째" />
              </>
            }
            search={
              <div className={styles.filterBox}>
                <Input type="search" placeholder="검색" aria-label="검색" />
              </div>
            }
            filters={<ToolbarFiltersDemo />}
          />
          <ListRows>
            <ListRow
              title="제목 · 보조 · 배지가 있는 행"
              meta="보조 텍스트 · 항목 · 3건"
              trailing={<Badge tone="info">상태</Badge>}
            />
            <ListRow
              leading={<span aria-hidden="true">⋮⋮</span>}
              title="leading·trailing 시간·actions가 있는 행"
              meta="보조 텍스트"
              trailing={
                <>
                  <Badge tone="warning">상태</Badge>
                  <span>3분 전</span>
                </>
              }
              actions={
                <Button variant="ghost" size="sm" aria-label="메뉴">
                  ⋮
                </Button>
              }
            />
            <ListRow title="선택된 행(isActive)" meta="보조 텍스트" isActive />
          </ListRows>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Checkbox</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              토글 / indeterminate / checked disabled / 라벨 없음
            </span>
            <div className={styles.row}>
              <CheckboxDemo />
              <CheckboxIndeterminateDemo />
              <CheckboxDisabledDemo />
              <CheckboxUnlabeledDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Switch</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              토글(클릭 한 번 = 1회) / disabled 꺼짐·켜짐 / 라벨 없음
            </span>
            <div className={styles.row}>
              <SwitchDemo />
              <SwitchDisabledDemo />
              <SwitchUnlabeledDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>RadioGroup</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              세로(기본) — 라벨 + 보조, 항목 disabled. 좁은 flex 행 상자 안에서 긴 보조는 말줄임
            </span>
            <div className={styles.radioBox}>
              <RadioGroupDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>가로 — 미선택(value=null)에서 시작</span>
            <RadioGroupHorizontalDemo />
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>그룹 disabled — 잠긴 채 선택된 항목이 보인다</span>
            <RadioGroupDisabledDemo />
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Form · FormField</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              라벨 · 컨트롤 · 설명 · 오류 — Input(필수: 비운 채 제출하면 인라인 오류) / Input(Form
              errors) / Textarea(앱 오류) / Select(앱 오류) / Switch / RadioGroup
            </span>
            <FormFieldDemo />
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Dialog</h2>
          <div className={styles.row}>
            <DialogDemo />
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>useConfirm · useAwaitDialog · useAlert</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              await 한 줄로 결과를 받는다. 취소·Esc·바깥 클릭·닫기 버튼은 cancel 값(useConfirm은
              false, 이름 입력은 null, useAlert는 값 없음). 열린 채 다시 열면 이전 것은 취소로
              끝난다.
            </span>
            <div className={styles.row} data-demo="await-dialog">
              <AwaitDialogDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Input</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>placeholder / 값 / disabled / invalid</span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <Input aria-label="입력 placeholder" placeholder="입력하세요" />
              </div>
              <div className={styles.selectBox}>
                <Input aria-label="입력 값" defaultValue="입력된 값" />
              </div>
              <div className={styles.selectBox}>
                <Input aria-label="입력 disabled" placeholder="입력하세요" disabled />
              </div>
              <div className={styles.selectBox}>
                <Input aria-label="입력 invalid" defaultValue="잘못된 값" invalid />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Textarea</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>placeholder / 값(rows 4) / disabled / invalid</span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <Textarea aria-label="여러 줄 placeholder" placeholder="여러 줄을 입력하세요" />
              </div>
              <div className={styles.selectBox}>
                <Textarea aria-label="여러 줄 값" rows={4} defaultValue={'첫 줄\n둘째 줄'} />
              </div>
              <div className={styles.selectBox}>
                <Textarea aria-label="여러 줄 disabled" placeholder="입력하세요" disabled />
              </div>
              <div className={styles.selectBox}>
                <Textarea aria-label="여러 줄 invalid" defaultValue="잘못된 값" invalid />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Select</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>placeholder → 선택</span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <SelectDemo />
              </div>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>disabled</span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <SelectDisabledDemo />
              </div>
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              아이템 레이아웃: 라벨만 / 라벨+보조 / 라벨+보조+메타 / 긴 라벨(40자)+긴 보조
            </span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <SelectLabelOnlyDemo />
              </div>
              <div className={styles.selectBox}>
                <SelectWithDescriptionDemo />
              </div>
              <div className={styles.selectBox}>
                <SelectWithDescriptionMetaDemo />
              </div>
              <div className={styles.selectBox}>
                <SelectLongDemo />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Select · 긴 내용</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              공백 없는 80자 경로 라벨 / 항목 40개(35번째 선택) / 트리거에 긴 선택값(부모 200px)
            </span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <SelectPathLabelDemo />
              </div>
              <div className={styles.selectBox}>
                <SelectFortyDemo />
              </div>
              <div className={styles.selectBox}>
                <SelectLongValueDemo />
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Menu</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              행 끝 ⋮ 메뉴(align end): 라벨만·disabled·구분선 / 라벨+보조+메타 / 긴 라벨·긴
              보조·공백 없는 경로
            </span>
            <MenuRowsDemo />
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Tabs</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              페이지 안 상태 탭(화살표 키 이동): count 있음·0·disabled. URL 이동 탭은
              ListToolbarTab.
            </span>
            <div data-demo="tabs">
              <TabsDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Popover</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              클릭으로 열림: 기본(아래·가운데, 제목) / 오른쪽·위 맞춤(제목 없음) / 제어형(본문
              버튼이 닫는다)
            </span>
            <div className={styles.row}>
              <PopoverDemo />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              Dialog 안에서: Esc 한 번과 Dialog 안쪽 클릭은 팝오버만 닫는다. Dialog 밖(배경)을
              누르면 팝오버와 Dialog가 같이 닫힌다
            </span>
            <div className={styles.row}>
              <PopoverInDialogDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Toast</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              tone 4종(duration 0) — 화면 우상단 뷰포트에 쌓인다(TopBar 아래, 앱이
              --ui-toast-inset-top으로 내림). limit 3을 넘으면 오래된 것이 숨는다. 닫기:
              버튼·Esc·마우스 올리면 타이머 멈춤·F6으로 뷰포트 포커스. &quot;위치 바꾸기&quot;로
              우하단(최신이 아래)
            </span>
            <div data-demo="toast">
              <ToastDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>Tooltip</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              hover·focus로 열림: 위 / 오른쪽 / 아이콘 버튼(이름은 aria-label, 툴팁은 보조 설명)
            </span>
            <div className={styles.row}>
              <TooltipDemo />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>StatTile</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              홈 요약 타일: 링크 / 값 0(muted) / 주의(warning) / 값 없음. 배치는 앱 grid.
            </span>
            <div className={styles.tiles}>
              <StatTile label="대기" value={3} href="/queue?tab=waiting" />
              <StatTile label="후보" value={0} tone="muted" href="/queue?tab=candidates" />
              <StatTile label="승인 대기" value={2} tone="warning" href="/runs" />
              <StatTile label="이번 달 비용" value="—" tone="muted" />
            </div>
          </div>
          <div className={styles.group}>
            <span className={styles.groupLabel}>아이콘 슬롯 / 긴 라벨(한 줄 말줄임)</span>
            <div className={styles.tiles}>
              <StatTile
                label="발행 대기"
                value={1}
                icon={<span aria-hidden="true">◆</span>}
                href="/publish"
              />
              <StatTile
                label="아주 긴 라벨은 한 줄에서 말줄임표로 잘린다"
                value={12}
                href="/queue"
              />
            </div>
          </div>
        </Card>

        <Card>
          <h2 className={styles.sectionTitle}>EmptyState</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>메시지만 / 액션 포함</span>
            <EmptyState message="검수할 초안이 없습니다." />
            <EmptyState
              message="대기 중인 주제가 없습니다. 후보에서 골라 주세요."
              action={<Button variant="secondary">후보 보기</Button>}
            />
          </div>
        </Card>

        {/*
          2분할 상세형(B) 골격. verify:layout이 이 섹션의 aria-label과 data-demo에 결합해
          좌 폭·좌우 독립 스크롤·하단 바 고정·펼침을 실측한다 — 바꾸면 split-pane.mjs도 맞춘다.
        */}
        <Card>
          <h2 className={styles.sectionTitle}>SplitPane · TimelineItem · ActionBar</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              좌 고정폭 목록 / 우 헤더·타임라인·하단 바. 좌우가 각각 따로 스크롤하고, 줄을 펼쳐도
              하단 바는 제자리.
            </span>
            <SplitPaneDemo />
          </div>
        </Card>

        {/* 페이지 맨 아래 카드여야 한다 — verify:layout이 main을 끝까지 스크롤해 뒤집힘을 잰다. */}
        <Card>
          <h2 className={styles.sectionTitle}>화면 하단 · Select · Menu · Popover</h2>
          <div className={styles.group}>
            <span className={styles.groupLabel}>
              페이지 맨 아래에서 열면 팝업이 위로 뒤집힌다(Base UI 충돌 회피)
            </span>
            <div className={styles.row}>
              <div className={styles.selectBox}>
                <SelectAtBottomDemo />
              </div>
              <MenuAtBottomDemo />
              <PopoverAtBottomDemo />
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
