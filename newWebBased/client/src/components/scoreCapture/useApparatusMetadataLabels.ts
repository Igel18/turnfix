import { useTranslation } from 'react-i18next';
import type { ApparatusMetadataLabels, ExerciseElementTableLabels } from '@turnfix/shared';

export function useExerciseElementLabels(): ExerciseElementTableLabels {
  const { t } = useTranslation();
  return {
    elementNumber: t('exerciseElements.number'),
    elementContent: t('exerciseElements.content'),
    elementValue: t('exerciseElements.value'),
    elementFaults: t('exerciseElements.faults'),
    elementDeduction: t('exerciseElements.deduction'),
    elementSmall: t('exerciseElements.small'),
    elementMedium: t('exerciseElements.medium'),
    elementLarge: t('exerciseElements.large'),
    elementSum: t('exerciseElements.sum'),
  };
}

export function useApparatusMetadataLabels(): ApparatusMetadataLabels {
  const { t } = useTranslation();
  const elementLabels = useExerciseElementLabels();
  return {
    ...elementLabels,
    open: t('apparatusMetadata.open'),
    title: t('apparatusMetadata.title'),
    status: t('apparatusMetadata.status'),
    noStatus: t('apparatusMetadata.noStatus'),
    exerciseLevel: t('apparatusMetadata.exerciseLevel'),
    noExercise: t('apparatusMetadata.noExercise'),
    noExercises: t('apparatusMetadata.noExercises'),
    previousExercise: t('apparatusMetadata.previousExercise'),
    previousProgramWarning: t('apparatusMetadata.previousProgramWarning'),
    maxScore: t('apparatusMetadata.maxScore'),
    showExercise: t('apparatusMetadata.showExercise'),
    exerciseTitle: t('apparatusMetadata.exerciseTitle'),
    noExerciseImage: t('apparatusMetadata.noExerciseImage'),
    materialNotes: t('exerciseMaterial.notes'),
    materialErrors: t('exerciseMaterial.errors'),
    materialDescription: t('exerciseMaterial.description'),
    materialHeads: t('exerciseMaterial.heads'),
    materialDocuments: t('exerciseMaterial.documents'),
    materialEmpty: t('exerciseMaterial.empty'),
    materialLoading: t('exerciseMaterial.loading'),
    materialLoadError: t('exerciseMaterial.loadError'),
    materialFileError: t('exerciseMaterial.fileError'),
    notes: t('apparatusMetadata.notes'),
    save: t('apparatusMetadata.save'),
    saving: t('apparatusMetadata.saving'),
    close: t('apparatusMetadata.close'),
    loading: t('apparatusMetadata.loading'),
    loadError: t('apparatusMetadata.loadError'),
    retry: t('apparatusMetadata.retry'),
    saveError: t('apparatusMetadata.saveError'),
    conflict: t('apparatusMetadata.conflict'),
    discard: t('apparatusMetadata.discard'),
    attachments: t('apparatusMetadata.attachments'),
    upload: t('apparatusMetadata.upload'),
    deleteAttachment: t('apparatusMetadata.deleteAttachment'),
    deleteConfirm: t('apparatusMetadata.deleteConfirm'),
    attachmentError: t('apparatusMetadata.attachmentError'),
    uploadTooLarge: t('apparatusMetadata.uploadTooLarge'),
    saveFirst: t('apparatusMetadata.saveFirst'),
    deletionPending: t('apparatusMetadata.deletionPending'),
  };
}
