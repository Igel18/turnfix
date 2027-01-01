import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, ChevronUpIcon, TrashIcon } from '@heroicons/react/24/outline';
import { ExerciseElementTable, type ExerciseElement, type ExerciseFault, type ExercisePart } from '@turnfix/shared';
import { useExerciseElementLabels } from './scoreCapture/useApparatusMetadataLabels';

type Props = { elements: ExerciseElement[]; disabled: boolean; onChange: (elements: ExerciseElement[]) => void };

const input = 'block w-full rounded-md border border-gray-300 px-2 py-1 disabled:bg-gray-100';
const textButton = 'rounded border border-gray-300 px-2 py-1 text-sm hover:bg-gray-50 disabled:opacity-50';
const iconButton = 'rounded p-1 text-gray-600 hover:bg-gray-100 disabled:text-gray-300';

const newFault = (): ExerciseFault => ({ text: '', small: false, medium: false, large: false });
const newPart = (): ExercisePart => ({ value: null, faults: [newFault()] });
const replace = <T,>(list: T[], index: number, value: T) => list.map((item, i) => i === index ? value : item);
const without = <T,>(list: T[], index: number) => list.filter((_, i) => i !== index);

export default function ExerciseElementsEditor({ elements, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const labels = useExerciseElementLabels();
  const [preview, setPreview] = useState(false);
  const contents = useRef<(HTMLTextAreaElement | null)[]>([]);
  const name = (key: string, position: string | number) => `${t(`exerciseElements.${key}`)} ${position}`;

  const move = (index: number, offset: number) => {
    const next = [...elements];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange(next);
  };

  const bold = (index: number) => {
    const area = contents.current[index];
    if (!area || area.selectionStart === area.selectionEnd) return;
    const { selectionStart: start, selectionEnd: end, value } = area;
    onChange(replace(elements, index, {
      ...elements[index], content: `${value.slice(0, start)}**${value.slice(start, end)}**${value.slice(end)}`,
    }));
  };

  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2">
      <h4 className="font-semibold">{t('exerciseElements.heading')}</h4>
      {elements.length > 0 && <button type="button" className={textButton} aria-pressed={preview} onClick={() => setPreview(value => !value)}>
        {t('exerciseElements.preview')}
      </button>}
    </div>
    {preview && elements.length > 0 && <ExerciseElementTable elements={elements} labels={labels} />}
    {elements.map((element, elementIndex) => {
      const number = elementIndex + 1;
      const change = (next: ExerciseElement) => onChange(replace(elements, elementIndex, next));
      return <fieldset key={elementIndex} className="space-y-2 rounded-lg border border-gray-200 p-3" disabled={disabled}>
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold">{labels.elementNumber} {number}</span>
          <div className="flex gap-1">
            <button type="button" className={`${textButton} font-bold`} aria-label={name('bold', number)} title={t('exerciseElements.boldHint')} onClick={() => bold(elementIndex)}>
              {t('exerciseElements.bold')}
            </button>
            <button type="button" className={iconButton} aria-label={name('moveUp', number)} title={t('exerciseElements.moveUp')} disabled={elementIndex === 0} onClick={() => move(elementIndex, -1)}>
              <ChevronUpIcon className="h-4 w-4" />
            </button>
            <button type="button" className={iconButton} aria-label={name('moveDown', number)} title={t('exerciseElements.moveDown')} disabled={number === elements.length} onClick={() => move(elementIndex, 1)}>
              <ChevronDownIcon className="h-4 w-4" />
            </button>
            <button type="button" className={`${iconButton} text-red-600`} aria-label={name('removeElement', number)} title={t('exerciseElements.removeElement')} onClick={() => onChange(without(elements, elementIndex))}>
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
        <textarea ref={area => { contents.current[elementIndex] = area; }} className={input} rows={4} maxLength={5000}
          aria-label={name('content', number)} placeholder={t('exerciseElements.content')} value={element.content}
          onChange={event => change({ ...element, content: event.target.value })} />
        {element.parts.map((part, partIndex) => {
          const position = `${number}.${partIndex + 1}`;
          const changePart = (next: ExercisePart) => change({ ...element, parts: replace(element.parts, partIndex, next) });
          return <div key={partIndex} className="space-y-2 rounded-md bg-gray-50 p-2">
            <div className="flex items-center gap-2">
              <label className="text-sm">{t('exerciseElements.value')}</label>
              <input type="number" min="0" max="99.999" step="0.1" className="w-24 rounded-md border border-gray-300 px-2 py-1 disabled:bg-gray-100" aria-label={name('value', position)}
                value={part.value ?? ''}
                onChange={event => changePart({ ...part, value: event.target.value === '' ? null : Number(event.target.value) })} />
              <button type="button" className={`${iconButton} ml-auto text-red-600`} aria-label={name('removePart', position)} title={t('exerciseElements.removePart')}
                onClick={() => change({ ...element, parts: without(element.parts, partIndex) })}>
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
            {part.faults.map((fault, faultIndex) => {
              const faultPosition = `${position}.${faultIndex + 1}`;
              const changeFault = (next: ExerciseFault) => changePart({ ...part, faults: replace(part.faults, faultIndex, next) });
              return <div key={faultIndex} className="flex flex-wrap items-center gap-2">
                <input className={`${input} min-w-48 flex-1`} maxLength={1000} aria-label={name('faults', faultPosition)}
                  placeholder={t('exerciseElements.faults')} value={fault.text} onChange={event => changeFault({ ...fault, text: event.target.value })} />
                {(['small', 'medium', 'large'] as const).map(size => <label key={size} className="flex items-center gap-1 text-sm">
                  <input type="checkbox" checked={fault[size]} aria-label={name(`${size}Long`, faultPosition)}
                    onChange={event => changeFault({ ...fault, [size]: event.target.checked })} />
                  {t(`exerciseElements.${size}`)}
                </label>)}
                <button type="button" className={`${iconButton} text-red-600`} aria-label={name('removeFault', faultPosition)} title={t('exerciseElements.removeFault')}
                  onClick={() => changePart({ ...part, faults: without(part.faults, faultIndex) })}>
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>;
            })}
            <button type="button" className={textButton} disabled={part.faults.length >= 20} aria-label={name('addFault', position)}
              onClick={() => changePart({ ...part, faults: [...part.faults, newFault()] })}>{t('exerciseElements.addFault')}</button>
          </div>;
        })}
        <button type="button" className={textButton} disabled={element.parts.length >= 20} aria-label={name('addPart', number)}
          onClick={() => change({ ...element, parts: [...element.parts, newPart()] })}>{t('exerciseElements.addPart')}</button>
      </fieldset>;
    })}
    <button type="button" className={textButton} disabled={disabled || elements.length >= 50}
      onClick={() => onChange([...elements, { content: '', parts: [newPart()] }])}>{t('exerciseElements.addElement')}</button>
  </div>;
}
