import path from 'path';
import { getBackupSources, readBackupSettings } from '../../src/utils/backupRuntime';
import { attachmentDirectories } from '../../src/utils/apparatusAttachments';

describe('backup runtime integration', () => {
  it('uses defaults for legacy settings and preserves configured values', () => {
    expect(readBackupSettings({})).toEqual({ enabled: false, interval_minutes: 30, destination: '', retention_count: 20 });
    expect(readBackupSettings({ backup: { enabled: true, interval_minutes: 5, destination: path.resolve('backup'), retention_count: 3 } })).toEqual({ enabled: true, interval_minutes: 5, destination: path.resolve('backup'), retention_count: 3 });
  });

  it('includes persistent configuration, environment, uploads, icons and exports', () => {
    const url = 'postgresql://test:test@localhost:5432/turnfix_test_a?schema=public';
    const sources = getBackupSources(url);
    expect(sources.map(source => source.name)).toEqual(expect.arrayContaining(['server-config', 'server-env', 'app-settings', 'uploads', 'apparatus-attachments', 'server-icons', 'root-config', 'exports']));
    expect(sources.every(source => path.isAbsolute(source.path))).toBe(true);
    expect(sources.find(source => source.name === 'apparatus-attachments')?.path).toBe(attachmentDirectories(url).files);
  });

  it('separates attachment paths by database but not by credentials', () => {
    const first = 'postgresql://user:one@localhost:5432/turnfix_test_a?schema=public';
    const otherDatabase = 'postgresql://user:one@localhost:5432/turnfix_test_b?schema=public';
    const otherCredentials = 'postgresql://other:two@localhost:5432/turnfix_test_a?schema=public';
    expect(attachmentDirectories(first).files).not.toBe(attachmentDirectories(otherDatabase).files);
    expect(attachmentDirectories(first).files).toBe(attachmentDirectories(otherCredentials).files);
  });
});