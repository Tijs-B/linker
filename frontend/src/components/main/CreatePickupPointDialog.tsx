import type { ChangeEvent } from 'react';
import { useCallback, useState } from 'react';
import type { LngLat } from 'react-map-gl/maplibre';

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from '@mui/material';

import { useCreatePickupPointMutation } from '../../services/linker.ts';

interface CreatePickupPointDialogProps {
  position: LngLat | null;
  onComplete: () => void;
}

export default function CreatePickupPointDialog({
  position,
  onComplete,
}: CreatePickupPointDialogProps) {
  const createPickupPoint = useCreatePickupPointMutation()[0];

  const [name, setName] = useState('');

  const onNameChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => setName(event.target.value),
    [],
  );
  const onCreate = useCallback(() => {
    if (!position || !name.trim()) {
      return;
    }
    createPickupPoint({
      name: name.trim(),
      point: { type: 'Point', coordinates: [position.lng, position.lat] },
    });
    setName('');
    onComplete();
  }, [createPickupPoint, name, position, onComplete]);

  return (
    <Dialog open={position !== null} onClose={onComplete} disableRestoreFocus>
      <DialogTitle>Nieuw ophaalpunt</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Een plaats waar de bus teams kan oppikken. Geef het ophaalpunt een naam.
        </DialogContentText>
        <TextField
          value={name}
          onChange={onNameChange}
          label="Naam"
          variant="standard"
          fullWidth
          margin="dense"
          autoFocus
          required
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCreate} variant="contained" disabled={!name.trim()}>
          Toevoegen
        </Button>
      </DialogActions>
    </Dialog>
  );
}
