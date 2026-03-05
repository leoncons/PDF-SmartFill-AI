import type { PdfFieldType } from '../types';

export const FIELD_TYPE_COLORS: Record<PdfFieldType, string> = {
  text: 'bg-blue-100 text-blue-700',
  checkbox: 'bg-green-100 text-green-700',
  radio: 'bg-purple-100 text-purple-700',
  dropdown: 'bg-orange-100 text-orange-700',
  unknown: 'bg-slate-100 text-slate-600',
};
