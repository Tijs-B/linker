import { MenuItem, TextField } from '@mui/material';

import { useGetPickupPointsQuery } from '../../services/linker.ts';

interface PickupPointSelectProps {
  value: number | null;
  onChange: (pickupPoint: number | null) => void;
}

export default function PickupPointSelect({ value, onChange }: PickupPointSelectProps) {
  const { data: pickupPoints } = useGetPickupPointsQuery();
  const options = pickupPoints ? pickupPoints.ids.map((id) => pickupPoints.entities[id]) : [];

  return (
    <TextField
      select
      fullWidth
      size="small"
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
      slotProps={{ select: { displayEmpty: true } }}
    >
      <MenuItem value="">
        <em>Geen ophaalpunt</em>
      </MenuItem>
      {options.map((pickupPoint) => (
        <MenuItem key={pickupPoint.id} value={pickupPoint.id}>
          {pickupPoint.name}
        </MenuItem>
      ))}
    </TextField>
  );
}
