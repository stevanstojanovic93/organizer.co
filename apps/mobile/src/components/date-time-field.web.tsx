import { toLocalInput, parseLocalInput } from '@/lib/format';

/** Web: the browser's native date and time picker. */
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
  return (
    <input
      type="datetime-local"
      aria-label={label}
      aria-invalid={invalid}
      value={value ? toLocalInput(value).replace(' ', 'T') : ''}
      onChange={(e) => {
        const v = e.target.value;
        if (!v) onChange(null, true);
        else {
          const d = parseLocalInput(v);
          onChange(d, !!d);
        }
      }}
      className={
        'h-11 rounded-lg border bg-white px-3 text-base text-foreground dark:bg-muted ' +
        (invalid ? 'border-destructive' : 'border-input')
      }
      style={{ colorScheme: 'light dark', fontFamily: 'inherit' }}
    />
  );
}
