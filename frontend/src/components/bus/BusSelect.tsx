import { MenuItem, TextField } from '@mui/material';

import { useBuses } from '../../utils/bus.ts';

interface BusSelectProps {
  value: number | null;
  onChange: (bus: number | null) => void;
  label?: string;
  placeholder?: string;
}

export default function BusSelect({
  value,
  onChange,
  label,
  placeholder = 'Geen bus',
}: BusSelectProps) {
  const buses = useBuses();

  return (
    <TextField
      select
      fullWidth
      size="small"
      label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      slotProps={{
        inputLabel: { shrink: true },
        select: {
          displayEmpty: true,
          renderValue: (selected) =>
            buses.find((bus) => bus.id === selected)?.name ?? <em>{placeholder}</em>,
        },
      }}
    >
      <MenuItem value="">
        <em>Geen bus</em>
      </MenuItem>
      {buses.map((bus) => (
        <MenuItem key={bus.id} value={bus.id}>
          {bus.name}
        </MenuItem>
      ))}
    </TextField>
  );
}
