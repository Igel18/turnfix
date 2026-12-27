export type LabelFieldType = 'nameAndNumber' | 'name' | 'startNumber' | 'club' | 'competition' | 'squad' | 'text'

export interface LabelDesignField {
  id: string
  type: LabelFieldType
  x: number
  y: number
  width: number
  height: number
  fontSize: number
  bold: boolean
  align: 'left' | 'center' | 'right'
  text: string
}

export interface LabelDesignLayout {
  format: { width: number; height: number }
  mode: 'flow' | 'free'
  fields: LabelDesignField[]
}

export interface LabelDesign {
  id: number
  name: string
  layout: LabelDesignLayout
}

export const LABEL_FIELD_TYPES: LabelFieldType[] = [
  'nameAndNumber', 'name', 'startNumber', 'club', 'competition', 'squad', 'text',
]
