import { GoogleGenAI } from '@google/genai';
import type { PdfField, FieldGroup } from '../types';

const GEMINI_MODEL = 'gemini-2.0-flash';

// Cache client instances by API key to avoid re-instantiating on every call
const clientCache = new Map<string, GoogleGenAI>();

function getClient(apiKey: string): GoogleGenAI {
  if (!clientCache.has(apiKey)) {
    clientCache.set(apiKey, new GoogleGenAI({ apiKey }));
  }
  return clientCache.get(apiKey)!;
}

/** Strip markdown code fences that some models wrap JSON responses in */
function extractJson(text: string): string {
  return text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
}

export async function suggestFieldGroups(
  fields: PdfField[],
  apiKey: string
): Promise<FieldGroup[]> {
  if (!apiKey) throw new Error('Gemini API key is required.');
  if (fields.length === 0) return [];

  const client = getClient(apiKey);

  const fieldList = fields
    .map((f) => `- "${f.name}" (type: ${f.type})`)
    .join('\n');

  const prompt = `You are an expert at understanding fillable PDF forms.

Given the following list of PDF form field names and types, group them into logical "data columns" that would make sense in a spreadsheet.

For example, fields like "FirstName", "first_name", "fname" should all map to a single group called "First Name".
Fields like "Signature", "sign_here" might map to a group "Signature".
Checkbox fields like "agree_terms" should map to a group "Agree to Terms".

PDF Fields:
${fieldList}

Respond ONLY with valid JSON in this exact format (no markdown, no explanation):
{
  "groups": [
    {
      "label": "Human readable column name",
      "pdfFields": ["exact_field_name_1", "exact_field_name_2"]
    }
  ]
}

Rules:
- Every field must appear in exactly one group
- Group labels should be short, clear, title-case strings
- Merge fields that represent the same data concept
- Do not create groups with empty pdfFields arrays`;

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
  });

  const cleaned = extractJson(response.text ?? '');

  let parsed: { groups: { label: string; pdfFields: string[] }[] };
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('AI returned invalid JSON. Please try again.');
  }

  if (!Array.isArray(parsed.groups)) {
    throw new Error('AI response did not contain a groups array.');
  }

  return parsed.groups.map((g) => ({
    id: crypto.randomUUID(),
    label: g.label,
    pdfFields: g.pdfFields,
    aiSuggested: true,
  }));
}

export async function suggestColumnMapping(
  fieldGroups: FieldGroup[],
  dataColumns: string[],
  apiKey: string
): Promise<Record<string, string>> {
  if (!apiKey || fieldGroups.length === 0 || dataColumns.length === 0) return {};

  const client = getClient(apiKey);

  const groupList = fieldGroups.map((g) => `- ID: "${g.id}", Label: "${g.label}"`).join('\n');
  const colList = dataColumns.map((c) => `- "${c}"`).join('\n');

  const prompt = `Match each field group to the best matching data column.

Field Groups:
${groupList}

Data Columns:
${colList}

Respond ONLY with valid JSON mapping group ID to column name:
{
  "mapping": {
    "group_id_1": "Column Name",
    "group_id_2": "Another Column"
  }
}

Rules:
- Only map groups that have a clear match
- Omit groups with no good match (don't guess poorly)
- Use exact column names from the list`;

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
  });

  const cleaned = extractJson(response.text ?? '');

  try {
    const parsed = JSON.parse(cleaned);
    return parsed.mapping ?? {};
  } catch {
    return {};
  }
}
