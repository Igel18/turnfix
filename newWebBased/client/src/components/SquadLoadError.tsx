import { useTranslation } from 'react-i18next';

export function SquadLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <p role="alert" className="my-2 text-sm text-red-700">
      {t('eventParticipants.editParticipant.squadsError')}{' '}
      <button type="button" className="underline" onClick={onRetry}>
        {t('eventParticipants.editParticipant.retrySquads')}
      </button>
    </p>
  );
}
