import { describe, expect, test } from 'vitest';
import {
  APPROVAL_KIND,
  APPROVAL_NOTE_MAX_CHARS,
  isApprovalKind,
  resolveApproval,
} from './approvalKind.ts';

describe('승인 등급', () => {
  test('어휘는 publishable·closed 둘뿐', () => {
    expect(Object.values(APPROVAL_KIND)).toEqual(['publishable', 'closed']);
    expect(isApprovalKind('publishable')).toBe(true);
    expect(isApprovalKind('closed')).toBe(true);
    expect(isApprovalKind('done')).toBe(false);
    expect(isApprovalKind(undefined)).toBe(false);
  });

  test('publishable — 메모는 선택이고 비면 null', () => {
    expect(resolveApproval({ kind: 'publishable' })).toEqual({
      ok: true,
      kind: 'publishable',
      note: null,
    });
    expect(resolveApproval({ kind: 'publishable', note: '  그대로 올림\r\n둘째 줄 ' })).toEqual({
      ok: true,
      kind: 'publishable',
      note: '그대로 올림\n둘째 줄',
    });
  });

  test('closed — 메모가 필수다(공백뿐이어도 거절)', () => {
    expect(resolveApproval({ kind: 'closed' })).toEqual({
      ok: false,
      code: 'APPROVAL_NOTE_REQUIRED',
    });
    expect(resolveApproval({ kind: 'closed', note: ' \n ' })).toEqual({
      ok: false,
      code: 'APPROVAL_NOTE_REQUIRED',
    });
    expect(resolveApproval({ kind: 'closed', note: '문장 결이 달라 발행하지 않음' })).toEqual({
      ok: true,
      kind: 'closed',
      note: '문장 결이 달라 발행하지 않음',
    });
  });

  test('메모가 상한을 넘으면 등급과 무관하게 거절', () => {
    const long = '가'.repeat(APPROVAL_NOTE_MAX_CHARS + 1);
    expect(resolveApproval({ kind: 'publishable', note: long })).toEqual({
      ok: false,
      code: 'APPROVAL_NOTE_TOO_LONG',
    });
    expect(resolveApproval({ kind: 'closed', note: long.slice(1) })).toMatchObject({ ok: true });
  });
});
