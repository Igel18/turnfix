import { useTranslation } from 'react-i18next';
import type { ApparatusMetadataLabels } from '@turnfix/shared';

export function useApparatusMetadataLabels(): ApparatusMetadataLabels {
  const { t } = useTranslation();
  return {
    open: t('apparatusMetadata.open'),
    title: t('apparatusMetadata.title'),
    status: t('apparatusMetadata.status'),
    noStatus: t('apparatusMetadata.noStatus'),
    exerciseLevel: t('apparatusMetadata.exerciseLevel'),
    notes: t('apparatusMetadata.notes'),
    save: t('apparatusMetadata.save'),
    saving: t('apparatusMetadata.saving'),
    close: t('apparatusMetadata.close'),
    loading: t('apparatusMetadata.loading'),
    loadError: t('apparatusMetadata.loadError'),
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
