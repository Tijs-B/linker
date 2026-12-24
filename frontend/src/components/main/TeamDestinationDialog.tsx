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

import { useUpdateTeamTrackerPageMutation } from '../../services/linker.ts';
import { selectSelectedTeam, useAppSelector } from '../../store';

interface TeamDestinationDialogProps {
  position: LngLat | null;
  onComplete: () => void;
}

export default function TeamDestinationDialog({
  position,
  onComplete,
}: TeamDestinationDialogProps) {
  const selectedTeam = useAppSelector(selectSelectedTeam);
  const [updateTeamTrackerPage] = useUpdateTeamTrackerPageMutation();
  const [message, setMessage] = useState('');
  const [prevPosition, setPrevPosition] = useState(position);

  if (position !== prevPosition) {
    setPrevPosition(position);
    setMessage(selectedTeam?.destination_message ?? '');
  }

  const onAccept = useCallback(() => {
    if (!position || !selectedTeam) {
      return;
    }
    onComplete();
    updateTeamTrackerPage({
      teamId: selectedTeam.id,
      destination: { type: 'Point', coordinates: [position.lng, position.lat] },
      destination_message: message.trim(),
    });
  }, [position, selectedTeam, onComplete, updateTeamTrackerPage, message]);

  if (!selectedTeam) {
    return null;
  }

  return (
    <Dialog
      open={position !== null}
      onClose={onComplete}
      maxWidth="xs"
      fullWidth
      disableRestoreFocus
    >
      <DialogTitle>
        {selectedTeam.destination ? 'Tracker-bestemming wijzigen' : 'Tracker-bestemming instellen'}
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          {selectedTeam.name} ziet op de tracker-pagina een kaart met de weg naar dit punt.
        </DialogContentText>
        <TextField
          autoFocus
          fullWidth
          label="Bericht voor het team (optioneel)"
          sx={{ mt: 2 }}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          slotProps={{ htmlInput: { maxLength: 200 } }}
        />
      </DialogContent>
      <DialogActions>
        <Button color="error" onClick={onComplete}>
          Annuleren
        </Button>
        <Button variant="contained" color="success" onClick={onAccept}>
          Instellen
        </Button>
      </DialogActions>
    </Dialog>
  );
}
