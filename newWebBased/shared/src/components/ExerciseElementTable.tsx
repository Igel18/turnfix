import React from 'react';
import type { ExerciseElement } from '../exerciseMaterial';

export interface ExerciseElementTableLabels {
  elementNumber: string;
  elementContent: string;
  elementValue: string;
  elementFaults: string;
  elementDeduction: string;
  elementSmall: string;
  elementMedium: string;
  elementLarge: string;
  elementSum: string;
}

const cell = 'border border-gray-300 px-2 py-1 align-top';
const head = 'border border-gray-300 bg-gray-100 px-2 py-1 font-semibold';
const format = (value: number) => value.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 3 });

const withBold = (text: string) => text.split(/(\*\*[^*]+\*\*)/).map((piece, index) =>
  /^\*\*[^*]+\*\*$/.test(piece) ? <strong key={index}>{piece.slice(2, -2)}</strong> : piece);

export function ExerciseElementTable({ elements, labels }: { elements: ExerciseElement[]; labels: ExerciseElementTableLabels }) {
  // Integer thousandths avoid floating point remainders in the sum
  const sum = elements.reduce((total, element) =>
    total + element.parts.reduce((partTotal, part) => partTotal + Math.round((part.value ?? 0) * 1000), 0), 0) / 1000;

  return <div className="overflow-x-auto">
    <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
      <thead>
        <tr>
          <th rowSpan={2} className={head}>{labels.elementNumber}</th>
          <th rowSpan={2} className={`${head} w-2/5`}>{labels.elementContent}</th>
          <th rowSpan={2} className={head}>{labels.elementValue}</th>
          <th rowSpan={2} className={head}>{labels.elementFaults}</th>
          <th colSpan={3} className={`${head} text-center`}>{labels.elementDeduction}</th>
        </tr>
        <tr>
          <th className={`${head} text-center`}>{labels.elementSmall}</th>
          <th className={`${head} text-center`}>{labels.elementMedium}</th>
          <th className={`${head} text-center`}>{labels.elementLarge}</th>
        </tr>
      </thead>
      {elements.map((element, elementIndex) => {
        const parts = element.parts.length ? element.parts : [{ value: null, faults: [] }];
        const rows = parts.flatMap(part => (part.faults.length ? part.faults : [null]).map((fault, faultIndex) => ({
          part, fault, first: faultIndex === 0,
        })));
        return <tbody key={elementIndex}>
          {rows.map(({ part, fault, first }, rowIndex) => <tr key={rowIndex}>
            {rowIndex === 0 && <>
              <td rowSpan={rows.length} className={`${cell} font-semibold`}>{elementIndex + 1}</td>
              <td rowSpan={rows.length} className={`${cell} whitespace-pre-wrap`}>{withBold(element.content)}</td>
            </>}
            {first && <td rowSpan={part.faults.length || 1} className={`${cell} text-center`}>
              {part.value === null ? '' : format(part.value)}
            </td>}
            <td className={cell}>{fault?.text}</td>
            <td className={`${cell} text-center`}>{fault?.small ? 'X' : ''}</td>
            <td className={`${cell} text-center`}>{fault?.medium ? 'X' : ''}</td>
            <td className={`${cell} text-center`}>{fault?.large ? 'X' : ''}</td>
          </tr>)}
        </tbody>;
      })}
    </table>
    <p className="mt-1 text-sm font-semibold">{`${labels.elementSum}: ${format(sum)}`}</p>
  </div>;
}
