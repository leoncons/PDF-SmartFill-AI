import { useState, useMemo } from 'react';
import {
  Sparkles, Plus, Trash2, GripVertical, AlertCircle, Loader2,
  ChevronDown, ChevronUp, Edit2, Check, X, Info
} from 'lucide-react';
import { suggestFieldGroups } from '../../services/aiService';
import { FIELD_TYPE_COLORS } from '../../constants/fieldTypes';
import type { PdfField, FieldGroup } from '../../types';

interface FieldMappingStepProps {
  pdfFields: PdfField[];
  fieldGroups: FieldGroup[];
  onGroupsChange: (groups: FieldGroup[]) => void;
  geminiApiKey: string;
}

interface GroupCardProps {
  group: FieldGroup;
  fieldMap: Map<string, PdfField>;
  assignedFields: Set<string>;
  onUpdate: (group: FieldGroup) => void;
  onDelete: () => void;
}

function GroupCard({ group, fieldMap, assignedFields, onUpdate, onDelete }: GroupCardProps) {
  const [expanded, setExpanded] = useState(true);
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelValue, setLabelValue] = useState(group.label);

  // Fields available to be added: unassigned OR already in this group
  const availableFields = useMemo(
    () => [...fieldMap.values()].filter(
      (f) => !assignedFields.has(f.name) || group.pdfFields.includes(f.name)
    ),
    [fieldMap, assignedFields, group.pdfFields]
  );

  function saveLabel() {
    if (labelValue.trim()) {
      onUpdate({ ...group, label: labelValue.trim() });
    }
    setEditingLabel(false);
  }

  function addField(fieldName: string) {
    onUpdate({ ...group, pdfFields: [...group.pdfFields, fieldName] });
  }

  function removeField(fieldName: string) {
    onUpdate({ ...group, pdfFields: group.pdfFields.filter((f) => f !== fieldName) });
  }

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
        <GripVertical className="w-4 h-4 text-slate-300 flex-shrink-0" />

        {editingLabel ? (
          <div className="flex items-center gap-2 flex-1">
            <input
              autoFocus
              value={labelValue}
              onChange={(e) => setLabelValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') saveLabel(); if (e.key === 'Escape') setEditingLabel(false); }}
              className="flex-1 px-2 py-1 text-sm border border-brand-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button onClick={saveLabel} className="text-green-600 hover:text-green-700"><Check className="w-4 h-4" /></button>
            <button onClick={() => setEditingLabel(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-sm font-semibold text-slate-800 truncate">{group.label}</span>
            {group.aiSuggested && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 bg-purple-100 text-purple-600 rounded text-xs flex-shrink-0">
                <Sparkles className="w-3 h-3" /> AI
              </span>
            )}
            <button
              onClick={() => { setLabelValue(group.label); setEditingLabel(true); }}
              className="text-slate-400 hover:text-slate-600 flex-shrink-0"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-1 flex-shrink-0">
          <span className="text-xs text-slate-400">{group.pdfFields.length} fields</span>
          <button onClick={() => setExpanded((e) => !e)} className="p-1 text-slate-400 hover:text-slate-600">
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button onClick={onDelete} className="p-1 text-red-400 hover:text-red-600">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3 space-y-2">
          {group.pdfFields.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-2">No fields assigned. Add fields below.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {group.pdfFields.map((fieldName) => {
                const field = fieldMap.get(fieldName); // O(1) lookup
                return (
                  <div
                    key={fieldName}
                    className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                  >
                    {field && (
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${FIELD_TYPE_COLORS[field.type]}`}>
                        {field.type}
                      </span>
                    )}
                    <span className="font-mono text-slate-700 max-w-32 truncate" title={fieldName}>{fieldName}</span>
                    <button
                      onClick={() => removeField(fieldName)}
                      className="text-slate-300 hover:text-red-500 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {availableFields.length > group.pdfFields.length && (
            <select
              onChange={(e) => { if (e.target.value) { addField(e.target.value); e.target.value = ''; } }}
              defaultValue=""
              className="w-full text-xs border border-dashed border-slate-300 rounded-lg px-2 py-1.5 text-slate-500 focus:outline-none focus:border-brand-400 bg-transparent cursor-pointer"
            >
              <option value="" disabled>+ Add a field to this group…</option>
              {availableFields
                .filter((f) => !group.pdfFields.includes(f.name))
                .map((f) => (
                  <option key={f.name} value={f.name}>{f.name} ({f.type})</option>
                ))}
            </select>
          )}
        </div>
      )}
    </div>
  );
}

export default function FieldMappingStep({
  pdfFields,
  fieldGroups,
  onGroupsChange,
  geminiApiKey,
}: FieldMappingStepProps) {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  // O(1) field lookups — built once per pdfFields change
  const fieldMap = useMemo(
    () => new Map(pdfFields.map((f) => [f.name, f])),
    [pdfFields]
  );

  const assignedFields = useMemo(
    () => new Set(fieldGroups.flatMap((g) => g.pdfFields)),
    [fieldGroups]
  );

  const unassignedFields = useMemo(
    () => pdfFields.filter((f) => !assignedFields.has(f.name)),
    [pdfFields, assignedFields]
  );

  async function runAiSuggestion() {
    setAiError('');
    setAiLoading(true);
    try {
      const suggested = await suggestFieldGroups(pdfFields, geminiApiKey);
      onGroupsChange(suggested);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI suggestion failed.');
    } finally {
      setAiLoading(false);
    }
  }

  function addGroup() {
    const newGroup: FieldGroup = {
      id: crypto.randomUUID(),
      label: `Group ${fieldGroups.length + 1}`,
      pdfFields: [],
    };
    onGroupsChange([...fieldGroups, newGroup]);
  }

  function updateGroup(index: number, updated: FieldGroup) {
    const next = [...fieldGroups];
    next[index] = updated;
    onGroupsChange(next);
  }

  function deleteGroup(index: number) {
    onGroupsChange(fieldGroups.filter((_, i) => i !== index));
  }

  function autoGroup() {
    const groups: FieldGroup[] = pdfFields.map((f) => ({
      id: crypto.randomUUID(),
      label: f.name.replace(/[_-]/g, ' ').replace(/([A-Z])/g, ' $1').trim(),
      pdfFields: [f.name],
    }));
    onGroupsChange(groups);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Map PDF fields to data columns</h2>
        <p className="text-slate-500 mt-1">
          Group PDF fields into logical columns. Each group becomes a column in your data source.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={runAiSuggestion}
          disabled={aiLoading || !geminiApiKey}
          title={!geminiApiKey ? 'Add a Gemini API key in Settings to use AI suggestions' : undefined}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-brand-600 text-white rounded-xl text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
        >
          {aiLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          {aiLoading ? 'AI analyzing…' : 'AI Auto-Map'}
        </button>

        <button
          onClick={autoGroup}
          className="flex items-center gap-2 px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors"
        >
          <Plus className="w-4 h-4" />
          One field per group
        </button>

        <button
          onClick={addGroup}
          className="flex items-center gap-2 px-4 py-2 border border-brand-200 text-brand-700 rounded-xl text-sm font-medium hover:bg-brand-50 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add group
        </button>

        {!geminiApiKey && (
          <div className="flex items-center gap-1.5 text-xs text-amber-600">
            <Info className="w-3.5 h-3.5" />
            Add Gemini API key in Settings to enable AI mapping
          </div>
        )}
      </div>

      {aiError && (
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{aiError}</p>
          <button onClick={() => setAiError('')} className="ml-auto text-red-400"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid gap-3">
        {fieldGroups.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-3">
              <Sparkles className="w-6 h-6 text-slate-400" />
            </div>
            <p className="text-slate-500 font-medium">No field groups yet</p>
            <p className="text-sm text-slate-400 mt-1">Use AI auto-map or add groups manually</p>
          </div>
        ) : (
          fieldGroups.map((group, i) => (
            <GroupCard
              key={group.id}
              group={group}
              fieldMap={fieldMap}
              assignedFields={assignedFields}
              onUpdate={(updated) => updateGroup(i, updated)}
              onDelete={() => deleteGroup(i)}
            />
          ))
        )}
      </div>

      {unassignedFields.length > 0 && fieldGroups.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">
                {unassignedFields.length} field{unassignedFields.length !== 1 ? 's' : ''} not assigned to any group
              </p>
              <div className="flex flex-wrap gap-1 mt-2">
                {unassignedFields.map((f) => (
                  <span key={f.name} className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded text-xs font-mono">
                    {f.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
