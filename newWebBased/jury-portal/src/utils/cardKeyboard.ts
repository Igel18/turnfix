import type React from 'react';

export function activateCardWithKeyboard(event: React.KeyboardEvent<HTMLElement>) {
  if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    event.currentTarget.click();
  }
}
