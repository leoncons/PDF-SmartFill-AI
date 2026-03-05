import { PDFDocument, PDFCheckBox, PDFTextField, PDFDropdown, PDFRadioGroup } from 'pdf-lib';
import type { PdfField, PdfFieldType, DataRow, FieldGroup, ColumnMapping } from '../types';

export async function getPdfFields(file: File): Promise<PdfField[]> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  const form = pdfDoc.getForm();
  const fields = form.getFields();

  return fields.map((field): PdfField => {
    let type: PdfFieldType = 'unknown';
    let value: string | boolean | undefined;
    let options: string[] | undefined;

    if (field instanceof PDFTextField) {
      type = 'text';
      value = field.getText() ?? '';
    } else if (field instanceof PDFCheckBox) {
      type = 'checkbox';
      value = field.isChecked();
    } else if (field instanceof PDFRadioGroup) {
      type = 'radio';
      options = field.getOptions();
      value = field.getSelected() ?? '';
    } else if (field instanceof PDFDropdown) {
      type = 'dropdown';
      options = field.getOptions();
      value = field.getSelected()[0] ?? '';
    }

    return {
      name: field.getName(),
      type,
      value,
      options,
    };
  });
}

export async function fillPdf(
  file: File,
  row: DataRow,
  fieldGroups: FieldGroup[],
  columnMapping: ColumnMapping
): Promise<Blob> {
  const arrayBuffer = await file.arrayBuffer();
  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  const form = pdfDoc.getForm();

  // Build a map: pdfFieldName -> value from data row
  const fieldValues: Record<string, string> = {};

  for (const group of fieldGroups) {
    const columnName = columnMapping[group.id];
    if (!columnName) continue;

    const cellValue = row[columnName] ?? '';

    for (const pdfFieldName of group.pdfFields) {
      fieldValues[pdfFieldName] = cellValue;
    }
  }

  // Apply values to form fields
  for (const field of form.getFields()) {
    const name = field.getName();
    const val = fieldValues[name];
    if (val === undefined) continue;

    try {
      if (field instanceof PDFTextField) {
        field.setText(val);
      } else if (field instanceof PDFCheckBox) {
        const checked = val.toLowerCase() === 'true' || val === '1' || val.toLowerCase() === 'yes';
        if (checked) field.check();
        else field.uncheck();
      } else if (field instanceof PDFRadioGroup) {
        if (val) field.select(val);
      } else if (field instanceof PDFDropdown) {
        if (val) field.select(val);
      }
    } catch (e) {
      console.warn(`Could not set field "${name}":`, e);
    }
  }

  // Flatten to make fields non-editable
  try {
    form.flatten();
  } catch (e) {
    console.warn('Could not flatten form:', e);
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
