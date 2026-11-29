// Dialog 안의 Popover 실측(P7i): Esc·Dialog 안쪽 클릭은 안쪽 팝오버만 닫고, Dialog 밖(배경) 클릭은 둘 다 닫는다.
// 갤러리(/design) Popover 섹션의 "팝오버 든 Dialog 열기" 버튼, Dialog 제목 "팝오버 든 Dialog", 안쪽 트리거 "Dialog 안 팝오버"에
// 결합되어 있다 — 갤러리를 바꾸면 여기도 맞춘다. 실제 마우스·키 입력을 쓴다(바깥 클릭 판정은 pointer 이벤트에 달려 있다).
import { join } from 'node:path';
import { sleep } from './cdp.mjs';

const OPENER = '팝오버 든 Dialog 열기';
const INNER = 'Dialog 안 팝오버';

export async function verifyPopoverInDialog(page, { outDir }) {
  const name = 'Dialog 안 Popover: Esc·바깥 클릭';
  const checks = [];
  const add = (label, pass) => checks.push({ label, pass });

  const opener = await locate(page, OPENER);
  if (opener.error) return { name, checks: [{ label: opener.error, pass: false }] };
  await page.mouseClick(opener.x, opener.y);
  await sleep(400);
  let m = await measure(page);
  add('Dialog가 열린다', m.dialog);
  if (!m.dialog) return { name, checks };

  const openInner = async () => {
    const at = await locate(page, INNER);
    await page.mouseClick(at.x, at.y);
    await sleep(400);
    return measure(page);
  };

  // 1. 안쪽 팝오버 열기 — Dialog 위에 뜬다.
  m = await openInner();
  add('Dialog 안에서 팝오버가 열린다', m.dialog && m.popover);
  add('팝오버가 Dialog 위에 그려진다(팝오버 가운데 점의 맨 위 요소가 팝오버)', m.popoverOnTop);
  add('포커스가 팝오버 안으로 들어간다', m.focusInPopover);
  await page.screenshot(join(outDir, 'popover-in-dialog-1.png'));

  // 2. Esc 한 번 → 팝오버만 닫힌다. 포커스는 안쪽 트리거로.
  await page.pressKey('Escape');
  await sleep(400);
  m = await measure(page);
  add('Esc 한 번에 팝오버만 닫힌다(Dialog는 남는다)', m.dialog && !m.popover);
  add('닫힌 뒤 포커스가 안쪽 트리거로 돌아온다', m.innerTriggerFocused);

  // 3. Dialog 안의 빈 곳(제목)을 누른다 → 팝오버만 닫힌다.
  m = await openInner();
  if (m.popover && m.titlePoint) {
    await page.mouseClick(m.titlePoint.x, m.titlePoint.y);
    await sleep(400);
    m = await measure(page);
    add('Dialog 안 빈 곳을 누르면 팝오버만 닫힌다', m.dialog && !m.popover);
  } else add('Dialog 안 빈 곳을 누를 준비(팝오버 다시 열림)', false);

  // 4. Dialog 밖(배경)을 누른다 → 팝오버와 Dialog가 같이 닫힌다. 배경 클릭은 Dialog를 나가려는 입력으로 본다
  //    (Base UI 기본 동작을 그대로 둔다 — 2026-11-29 사용자 결정).
  m = await openInner();
  if (m.popover) {
    await page.mouseClick(12, 12);
    await sleep(400);
    m = await measure(page);
    add(
      `Dialog 밖(배경)을 누르면 팝오버와 Dialog가 같이 닫힌다(Dialog ${m.dialog ? '남음' : '닫힘'} · 팝오버 ${m.popover ? '남음' : '닫힘'})`,
      !m.dialog && !m.popover,
    );
  } else add('Dialog 밖을 누를 준비(팝오버 다시 열림)', false);

  // 5. Esc 두 번 → 팝오버, 그다음 Dialog. 끝나면 포커스가 여는 버튼으로.
  if (!m.dialog) {
    const again = await locate(page, OPENER);
    await page.mouseClick(again.x, again.y);
    await sleep(400);
  }
  m = await openInner();
  await page.pressKey('Escape');
  await sleep(400);
  await page.pressKey('Escape');
  await sleep(400);
  m = await measure(page);
  add('Esc 두 번이면 팝오버 → Dialog 순서로 다 닫힌다', !m.dialog && !m.popover);
  add('다 닫힌 뒤 포커스가 Dialog를 연 버튼으로 돌아온다', m.openerFocused);

  return { name, checks };
}

const find = (text) =>
  `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;

async function locate(page, text) {
  return JSON.parse(
    await page.evaluate(`(async () => {
      const trigger = ${find(text)};
      if (!trigger) return JSON.stringify({ error: '버튼을 찾지 못함: ' + ${JSON.stringify(text)} });
      if (!trigger.closest('[role="dialog"]')) trigger.scrollIntoView({ block: 'center' });
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 200)));
      const r = trigger.getBoundingClientRect();
      return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) });
    })()`),
  );
}

async function measure(page) {
  return JSON.parse(
    await page.evaluate(`(() => {
      const named = (el) => {
        const id = el.getAttribute('aria-labelledby');
        return el.getAttribute('aria-label') ?? (id ? document.getElementById(id)?.textContent : '') ?? '';
      };
      const dialogs = [...document.querySelectorAll('[role="dialog"]')];
      const dialog = dialogs.find((d) => named(d).trim() === '팝오버 든 Dialog');
      const inner = ${find(INNER)};
      const popup = inner ? document.getElementById(inner.getAttribute('aria-controls') ?? '') : null;
      const out = {
        dialog: !!dialog,
        popover: !!popup,
        innerTriggerFocused: !!inner && document.activeElement === inner,
        openerFocused: document.activeElement === ${find(OPENER)},
      };
      if (dialog) {
        const title = document.getElementById(dialog.getAttribute('aria-labelledby') ?? '');
        if (title) {
          const t = title.getBoundingClientRect();
          out.titlePoint = { x: Math.round(t.left + 4), y: Math.round(t.top + t.height / 2) };
        }
      }
      if (popup) {
        const p = popup.getBoundingClientRect();
        const top = document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2);
        out.popoverOnTop = !!top && popup.contains(top);
        out.focusInPopover = popup === document.activeElement || popup.contains(document.activeElement);
      }
      return JSON.stringify(out);
    })()`),
  );
}
