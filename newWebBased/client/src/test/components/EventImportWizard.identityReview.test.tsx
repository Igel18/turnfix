import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EventImportWizard from '@/pages/Events/components/EventImportWizard';

const confirm = vi.fn();
const setStep = vi.fn();
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/WizardModal', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/pages/Events/components/EventImportWizard/useEventImportWizard', () => ({
  useEventImportWizard: () => ({
    step: 'review', importState: 'idle', resetAndClose: vi.fn(), title: 'Import', wizardSteps: [],
    identityChanges: [{ kind: 'participant', id: 8, label: 'Alex Test', field: 'lastName', before: 'Test', after: 'New' }],
    confirmIdentityChanges: confirm, setStep,
  }),
}));

describe('GymNet identity review', () => {
  it('displays the exact proposed changes and requires an explicit confirmation', () => {
    render(<EventImportWizard isOpen onClose={vi.fn()} onImportComplete={vi.fn()} venues={[]} />);
    expect(screen.getByText('Alex Test (#8)')).toBeInTheDocument();
    expect(screen.getByText('Test')).toBeInTheDocument();
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'events.import.identityReview.confirm' }));
    expect(confirm).toHaveBeenCalledOnce();
  });
});
