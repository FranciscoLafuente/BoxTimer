import { formatSeconds } from '../domain/time';
import type { IssueCode, ValidationIssue } from '../domain/validation';
import type { MessageKey, Translate } from '../i18n';

const MESSAGE_KEYS: Record<IssueCode, MessageKey> = {
  invalidShape: 'error.invalidShape',
  invalidKind: 'error.invalidShape',
  notInteger: 'error.notInteger',
  outOfRange: 'error.outOfRange',
  invalidName: 'error.invalidName',
  invalidId: 'error.invalidShape',
  invalidDate: 'error.invalidShape',
  tooManyIntervals: 'error.tooManyIntervals',
  tooManyBlocks: 'error.tooManyBlocks',
  tooLong: 'error.tooLong',
};

/** Texto localizado de un error de validación. Los límites de duraciones se muestran como m:ss. */
export function describeIssue(issue: ValidationIssue, t: Translate, isDuration: boolean): string {
  const show = (value: number | undefined): string =>
    value === undefined ? '' : isDuration ? formatSeconds(value) : String(value);
  return t(MESSAGE_KEYS[issue.code], { min: show(issue.min), max: show(issue.max) });
}
