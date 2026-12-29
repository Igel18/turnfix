import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiDelete, apiGet, apiPost, apiPut, invalidateCache } from '@/utils/api'
import { LABEL_FIELD_TYPES, type LabelDesign, type LabelDesignField, type LabelDesignLayout, type LabelFieldType } from './EventParticipants/labelDesign'

const samples: Record<LabelFieldType, string> = {
  nameAndNumber: 'Max Mustermann #123', name: 'Max Mustermann', startNumber: '#123',
  club: 'TV Musterstadt', competition: '1 Wettkampf', squad: 'Riege A', text: '',
}

function validLayout(layout: LabelDesignLayout) {
  return layout.fields.length > 0 && layout.fields.length <= 64 && layout.fields.every(field =>
    [field.x, field.y, field.width, field.height, field.fontSize].every(Number.isFinite) &&
    field.x >= 0 && field.y >= 0 && field.width >= 0.01 && field.height >= 0.01 &&
    field.x + field.width <= 1.000001 && field.y + field.height <= 1.000001 &&
    field.fontSize >= 4 && field.fontSize <= 40 && field.text.length <= 200)
}

export default function LabelDesignManager({ format, initialDesignId, onSaved, onDirtyChange, onSavingChange, onClose }: {
  format: { width: number; height: number }
  initialDesignId?: number | null
  onSaved?: () => void
  onDirtyChange?: (dirty: boolean) => void
  onSavingChange?: (saving: boolean) => void
  onClose?: () => void
}) {
  const { t } = useTranslation()
  const [designs, setDesigns] = useState<LabelDesign[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [layout, setLayout] = useState<LabelDesignLayout>({ format, mode: 'free', fields: [] })
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null)
  const nextId = useRef(0)
  const selectedField = layout.fields.find(field => field.id === selectedFieldId)
  const validFormat = Number.isFinite(format.width) && Number.isFinite(format.height) &&
    format.width >= 10 && format.width <= 200 && format.height >= 10 && format.height <= 100

  const selectDesign = (design: LabelDesign) => {
    setSelectedId(design.id)
    setName(design.name)
    setLayout(design.layout)
    setSelectedFieldId(null)
    setDirty(false)
    setError('')
    setMessage('')
  }

  const loadDesigns = async () => {
    setLoading(true)
    setError('')
    try {
      invalidateCache('/configuration/label-designs')
      const result: LabelDesign[] = await apiGet('/configuration/label-designs')
      if (!Array.isArray(result) || !result.length) throw new Error('No label designs available')
      setDesigns(result)
      if (initialDesignId === null) {
        setSelectedId(null)
        setName('')
        setLayout({ format, mode: 'free', fields: [] })
        setDirty(false)
      } else {
        const selected = initialDesignId === undefined ? result[0] : result.find(item => item.id === initialDesignId)
        if (!selected) throw new Error('Label design not found')
        selectDesign(selected)
      }
    } catch (error) {
      console.error('Failed to load label designs:', error)
      setDesigns([])
      setError(t('labelDesign.loadError'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadDesigns() }, [])
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  useEffect(() => { onSavingChange?.(saving) }, [saving, onSavingChange])

  const confirmDiscard = () => !dirty || window.confirm(t('labelDesign.discardConfirm'))

  const updateField = (id: string, change: Partial<LabelDesignField>) => {
    setLayout(previous => ({
      ...previous, mode: 'free',
      fields: previous.fields.map(field => field.id === id ? { ...field, ...change } : field),
    }))
    setDirty(true)
    setMessage('')
  }

  const addField = (type: LabelFieldType) => {
    if (layout.fields.length >= 64) return
    const field: LabelDesignField = {
      id: `field-${Date.now()}-${nextId.current++}`, type, x: 0.05, y: 0.05,
      width: 0.9, height: 0.2, fontSize: 8, bold: false, align: 'left', text: '',
    }
    setLayout(previous => ({ ...previous, mode: 'free', fields: [...previous.fields, field] }))
    setSelectedFieldId(field.id)
    setDirty(true)
    setMessage('')
  }

  const save = async (create: boolean) => {
    if (!name.trim() || !validFormat || !validLayout(layout) || saving || (!create && !selectedId)) return
    const payload = { name: name.trim(), layout: { ...layout, format } }
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const saved: LabelDesign = create
        ? await apiPost('/configuration/label-designs', payload)
        : await apiPut(`/configuration/label-designs/${selectedId}`, payload)
      setDesigns(previous => [...previous.filter(item => item.id !== saved.id), saved].sort((a, b) => a.id - b.id))
      selectDesign(saved)
      setMessage(t('labelDesign.saved'))
      invalidateCache('/configuration/label-designs')
      onSaved?.()
    } catch (error) {
      console.error('Failed to save label design:', error)
      setError(t('labelDesign.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!selectedId || saving || !window.confirm(t('labelDesign.deleteConfirm'))) return
    setSaving(true)
    setError('')
    try {
      await apiDelete(`/configuration/label-designs/${selectedId}`)
      await loadDesigns()
      invalidateCache('/configuration/label-designs')
    } catch (error) {
      console.error('Failed to delete label design:', error)
      setError(t('labelDesign.deleteError'))
    } finally {
      setSaving(false)
    }
  }

  const point = (event: React.PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !rect.width || !rect.height) return null
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height }
  }

  return (
    <section className="mt-6 rounded-lg border bg-white p-6 shadow">
      <h2 className="text-xl font-semibold">{t('labelDesign.title')}</h2>
      <p className="mt-1 text-sm text-gray-600">{t('labelDesign.description')}</p>
      {error && <p role="alert" className="mt-3 text-red-700">{error} {loading || designs.length === 0
        ? <button type="button" className="underline" onClick={() => void loadDesigns()}>{t('labelDesign.retry')}</button> : null}</p>}
      {message && <p role="status" className="mt-3 text-green-700">{message}</p>}
      {!loading && designs.length > 0 && (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {initialDesignId === undefined && <label>{t('labelDesign.select')}
              <select aria-label={t('labelDesign.select')} value={selectedId ?? ''} disabled={saving}
                onChange={event => {
                  const design = designs.find(item => item.id === Number(event.target.value))
                  if (design && confirmDiscard()) selectDesign(design)
                }} className="mt-1 w-full rounded border p-2">
                {selectedId === null && <option value="">{t('labelDesign.newDesign')}</option>}
                {designs.map(design => <option key={design.id} value={design.id}>{design.name}</option>)}
              </select>
            </label>}
            <label>{t('labelDesign.name')}
              <input aria-label={t('labelDesign.name')} value={name} maxLength={100} disabled={saving}
                onChange={event => { setName(event.target.value); setDirty(true); setMessage('') }}
                className="mt-1 w-full rounded border p-2" />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {initialDesignId === undefined && <button type="button" disabled={saving} className="rounded border px-3 py-1" onClick={() => {
              if (!confirmDiscard()) return
              setSelectedId(null); setName(''); setSelectedFieldId(null)
              setLayout({ format, mode: 'free', fields: [] }); setDirty(false); setMessage('')
            }}>{t('labelDesign.newDesign')}</button>}
            {initialDesignId === undefined && <button type="button" disabled={saving || !name.trim() || !validFormat || !validLayout(layout)}
              className="rounded border px-3 py-1 disabled:opacity-50" onClick={() => void save(true)}>{t('labelDesign.saveNew')}</button>}
            {initialDesignId === undefined && <button type="button" disabled={saving || !selectedId || !name.trim() || !validFormat || !validLayout(layout)}
              className="rounded border px-3 py-1 disabled:opacity-50" onClick={() => void save(false)}>{t('labelDesign.save')}</button>}
            {initialDesignId === undefined && <button type="button" disabled={saving || !selectedId} className="rounded border px-3 py-1 disabled:opacity-50"
              onClick={() => void remove()}>{t('labelDesign.delete')}</button>}
          </div>
          {validFormat && <p className="text-sm text-gray-700">{t('labelDesign.previewFormat', { width: format.width, height: format.height })}</p>}
          {(layout.format.width !== format.width || layout.format.height !== format.height) && validFormat &&
            <p className="text-sm text-amber-700">{t('labelDesign.formatWarning')}</p>}
          {!validFormat && <p role="alert" className="text-red-700">{t('labelDesign.invalidFormat')}</p>}
          {validFormat && (
            <svg ref={svgRef} viewBox={`0 0 ${format.width} ${format.height}`} role="group" aria-label={t('labelDesign.preview')}
              className="block w-full max-w-3xl border-2 border-gray-500 bg-white touch-none"
              style={{ aspectRatio: `${format.width} / ${format.height}` }}
              onPointerMove={event => {
                if (saving || !drag.current) return
                const p = point(event)
                const field = layout.fields.find(item => item.id === drag.current?.id)
                if (!p || !field) return
                const position = (value: number, max: number) => Math.min(max, Math.max(0, Math.round(value * 1000) / 1000))
                updateField(field.id, {
                  x: position(p.x - drag.current.dx, 1 - field.width),
                  y: position(p.y - drag.current.dy, 1 - field.height),
                })
              }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
              {layout.fields.map((field, index) => {
                if (![field.x, field.y, field.width, field.height, field.fontSize].every(Number.isFinite)) return null
                const x = field.x * format.width, y = field.y * format.height
                const width = field.width * format.width, height = field.height * format.height
                const text = field.type === 'text' ? field.text : samples[field.type]
                const textX = field.align === 'center' ? x + width / 2 : field.align === 'right' ? x + width : x
                return (
                  <g key={field.id} role="button" tabIndex={saving ? -1 : 0} aria-disabled={saving}
                    aria-label={`${t('labelDesign.selectField')}: ${t(`labelDesign.fields.${field.type}`)}`}
                    className="cursor-move" onKeyDown={event => {
                      if (!saving && (event.key === 'Enter' || event.key === ' ')) {
                        event.preventDefault()
                        setSelectedFieldId(field.id)
                      }
                    }} onPointerDown={event => {
                      if (saving) return
                    const p = point(event)
                    if (!p) return
                    setSelectedFieldId(field.id)
                    drag.current = { id: field.id, dx: p.x - field.x, dy: p.y - field.y }
                    svgRef.current?.setPointerCapture(event.pointerId)
                  }}>
                    <title>{t(`labelDesign.fields.${field.type}`)}</title>
                    <defs><clipPath id={`label-field-clip-${index}`}><rect x={x} y={y} width={width} height={height} /></clipPath></defs>
                    <rect x={x} y={y} width={width} height={height}
                      fill={field.type === 'squad' ? '#a7f3d0' : 'transparent'}
                      stroke={selectedFieldId === field.id ? '#2563eb' : '#9ca3af'} strokeWidth={format.width * 0.002} />
                    <text x={textX} y={y + height * 0.78} clipPath={`url(#label-field-clip-${index})`}
                      textAnchor={field.align === 'center' ? 'middle' : field.align === 'right' ? 'end' : 'start'}
                      fontSize={Math.min(field.fontSize * 25.4 / 72, height * 0.8)}
                      fontWeight={field.bold ? 'bold' : 'normal'}>{text}</text>
                  </g>
                )
              })}
            </svg>
          )}
          {initialDesignId !== undefined && <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-lg bg-gray-200 px-4 py-2 text-gray-700 hover:bg-gray-300">{t('common.cancel')}</button>
            <button type="button" onClick={() => void save(initialDesignId === null)}
              disabled={loading || saving || !designs.length || !name.trim() || !validFormat || !validLayout(layout) || (initialDesignId !== null && !selectedId)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50">{t('common.save')}</button>
          </div>}
          <div className="flex flex-wrap gap-2">
            {LABEL_FIELD_TYPES.map(type => <button key={type} type="button" disabled={saving || layout.fields.length >= 64}
              className="rounded border px-2 py-1 text-sm disabled:opacity-50" onClick={() => addField(type)}>
              + {t(`labelDesign.fields.${type}`)}
            </button>)}
          </div>
          {selectedField && (
            <div className="space-y-3 rounded border bg-gray-50 p-4">
              <h3 className="font-semibold">{t(`labelDesign.fields.${selectedField.type}`)}</h3>
              {selectedField.type === 'text' && <label className="block">{t('labelDesign.text')}
                <input value={selectedField.text} maxLength={200} disabled={saving} onChange={event => updateField(selectedField.id, { text: event.target.value })} className="ml-2 rounded border p-1" />
              </label>}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {(['x', 'y', 'width', 'height', 'fontSize'] as const).map(key => (
                  <label key={key} className="text-sm">{t(`labelDesign.properties.${key}`)}
                    <input type="number" step={key === 'fontSize' ? 1 : 0.01} disabled={saving}
                      value={Number.isFinite(selectedField[key]) ? selectedField[key] : ''}
                      onChange={event => updateField(selectedField.id, { [key]: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
                      className="mt-1 w-full rounded border p-1" />
                  </label>
                ))}
              </div>
              <label className="mr-4"><input type="checkbox" checked={selectedField.bold} disabled={saving}
                onChange={event => updateField(selectedField.id, { bold: event.target.checked })} /> {t('labelDesign.bold')}</label>
              <label>{t('labelDesign.align')} <select value={selectedField.align} disabled={saving}
                onChange={event => {
                  const align = event.target.value
                  if (align === 'left' || align === 'center' || align === 'right') updateField(selectedField.id, { align })
                }}
                className="rounded border p-1">
                {(['left', 'center', 'right'] as const).map(align => <option key={align} value={align}>{t(`labelDesign.alignment.${align}`)}</option>)}
              </select></label>
              <button type="button" disabled={saving} className="ml-4 rounded border px-2 py-1" onClick={() => {
                setLayout(previous => ({ ...previous, mode: 'free', fields: previous.fields.filter(field => field.id !== selectedField.id) }))
                setSelectedFieldId(null); setDirty(true); setMessage('')
              }}>{t('labelDesign.removeField')}</button>
            </div>
          )}
          {!validLayout(layout) && <p role="alert" className="text-red-700">{t('labelDesign.invalidLayout')}</p>}
        </div>
      )}
    </section>
  )
}
