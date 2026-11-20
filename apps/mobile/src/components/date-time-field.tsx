import { useState } from 'react';

import { Input } from '@organizer/ui';
import { parseLocalInput, toLocalInput } from '@/lib/format';

/** Date and time as text ("2026-11-21 16:00"). The web build uses the browser's picker instead. */
export function DateTimeField({
  value,
  onChange,
  invalid,
  label,
}: {
  value: Date | null;
  onChange: (d: Date | null, valid: boolean) => void;
  invalid?: boolean;
  label: string;
}) {
  // The text is the source of truth while typing; `value` only seeds it.
  const [text, setText] = useState(value ? toLocalInput(value) : '');

  return (
    <Input
      aria-label={label}
      value={text}
      placeholder="2026-11-21 16:00"
      invalid={invalid}
      autoCapitalize="none"
      onChangeText={(t) => {
        setText(t);
        if (t.trim() === '') onChange(null, true);
        else {
          const d = parseLocalInput(t);
          onChange(d, !!d);
        }
      }}
    />
  );
}
