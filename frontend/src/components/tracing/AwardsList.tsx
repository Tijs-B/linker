import {
  Box,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Paper,
  Typography,
} from '@mui/material';

import type { EntityState } from '@reduxjs/toolkit';
import dayjs from 'dayjs';

import type { Award, Team, Tocht } from '../../services/types.ts';
import { secondsToHoursMinutes, toHoursMinutes } from '../../utils/time.ts';
import PersonAvatar from '../PersonAvatar.tsx';

const AWARD_TEXTS: Record<Award['award'], { title: string; description: string }> = {
  most_km: {
    title: 'Meeste kilometers',
    description: 'Gestapt volgens de GPS, enkel terwijl de groep niet veilig was.',
  },
  fewest_km: {
    title: 'Minste kilometers',
    description: 'Gestapt volgens de GPS, enkel terwijl de groep niet veilig was.',
  },
  most_fiches: {
    title: 'Meeste fiches',
    description: 'Aantal verschillende fiches waar de groep langskwam.',
  },
  fastest_tocht: {
    title: 'Snelste tocht',
    description:
      'Volledige tocht met alle fiches, vergeleken met de mediaan van de groepen in dezelfde richting.',
  },
  longest_day: {
    title: 'Langste stapdag',
    description: 'Tijd tussen de eerste en de laatste stap van een dag.',
  },
  first_on_slotweide: {
    title: 'Eerst op de slotweide',
    description: 'Zondag, volgens de veiligheidsstatus.',
  },
  last_on_slotweide: {
    title: 'Laatst op de slotweide',
    description: 'Zondag, volgens de veiligheidsstatus.',
  },
};

function describeNominees(award: Award, tochten: EntityState<Tocht, number>): string[] {
  switch (award.award) {
    case 'most_km':
    case 'fewest_km':
      return award.nominees.map(({ value }) => `${value.toFixed(1)} km`);
    case 'most_fiches':
      return award.nominees.map(({ value }) => `${value} fiches`);
    case 'fastest_tocht':
      return award.nominees.map(
        ({ value, tocht, duration }) =>
          `Tocht ${tochten.entities[tocht]?.identifier} in ${secondsToHoursMinutes(duration, false)}` +
          ` (${Math.round((1 - value) * 100)}% sneller dan de mediaan)`,
      );
    case 'longest_day':
      return award.nominees.map(
        ({ value, date }) =>
          `${secondsToHoursMinutes(value, false)} op ${dayjs(date).format('dddd')}`,
      );
    case 'first_on_slotweide':
    case 'last_on_slotweide':
      return award.nominees.map(({ value }) => `Om ${toHoursMinutes(value)}`);
  }
}

interface AwardsListProps {
  awards: Award[];
  teams: EntityState<Team, number>;
  tochten: EntityState<Tocht, number>;
}

export default function AwardsList({ awards, teams, tochten }: AwardsListProps) {
  return (
    <Box
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 2 }}
    >
      {awards.map((award) => {
        const descriptions = describeNominees(award, tochten);
        return (
          <Paper key={award.award} sx={{ p: 2 }}>
            <Typography variant="h6">{AWARD_TEXTS[award.award].title}</Typography>
            <Typography variant="body2" color="text.secondary">
              {AWARD_TEXTS[award.award].description}
            </Typography>
            <List dense>
              {award.nominees.map(({ team }, index) => (
                <ListItem key={team} disableGutters>
                  <ListItemAvatar>
                    <PersonAvatar item={teams.entities[team]} />
                  </ListItemAvatar>
                  <ListItemText
                    primary={teams.entities[team]?.name}
                    secondary={descriptions[index]}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        );
      })}
    </Box>
  );
}
