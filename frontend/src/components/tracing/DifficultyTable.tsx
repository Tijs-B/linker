import { useMemo } from 'react';

import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';

import type { EntityState } from '@reduxjs/toolkit';
import nearestPointOnLine from '@turf/nearest-point-on-line';

import { Direction } from '../../services/types.ts';
import type { Fiche, Stats, Tocht } from '../../services/types.ts';

interface DirectionStat {
  median: number | null;
  average: number | null;
  nbTeams: number;
  minutesPerKm: number | null;
}

interface Leg {
  from: Fiche;
  to: Fiche;
  km: number;
  directions: Record<Direction, DirectionStat>;
  minutesPerKm: number | null;
}

function formatMinutes(seconds: number | null) {
  return seconds === null ? '-' : `${Math.round(seconds / 60)} min`;
}

function formatMinutesPerKm(minutesPerKm: number | null) {
  return minutesPerKm === null ? '-' : minutesPerKm.toFixed(1);
}

interface DifficultyTableProps {
  fiches: EntityState<Fiche, number>;
  tochten: EntityState<Tocht, number>;
  stats: Stats;
}

export default function DifficultyTable({ fiches, tochten, stats }: DifficultyTableProps) {
  const legs = useMemo(() => {
    const ordered = Object.values(fiches.entities)
      .filter((fiche) => !tochten.entities[fiche.tocht].is_alternative)
      .sort(
        (a, b) =>
          (tochten.entities[a.tocht].order ?? 0) - (tochten.entities[b.tocht].order ?? 0) ||
          a.order - b.order,
      );

    // stats.fiches is keyed by the fiche where red teams start the leg, so red walks from → to and blue to → from.
    // Every route runs in the red direction and ends at the first fiche of the next tocht.
    const result: Leg[] = ordered.flatMap((from, index) => {
      const ficheStats = stats.fiches[from.id];
      if (!ficheStats) {
        return [];
      }
      const to = ordered[(index + 1) % ordered.length];
      const route = tochten.entities[from.tocht].route;
      const km = Math.abs(
        nearestPointOnLine(route, to.point).properties.totalDistance -
          nearestPointOnLine(route, from.point).properties.totalDistance,
      );

      const toDirectionStat = (direction: Direction): DirectionStat => {
        const { median, average, nb_teams } = ficheStats[direction];
        return {
          median,
          average,
          nbTeams: nb_teams,
          minutesPerKm: median === null || km === 0 ? null : median / 60 / km,
        };
      };
      const directions = {
        [Direction.RED]: toDirectionStat(Direction.RED),
        [Direction.BLUE]: toDirectionStat(Direction.BLUE),
      };

      const measured = Object.values(directions).filter((d) => d.minutesPerKm !== null);
      const nbTeams = measured.reduce((sum, d) => sum + d.nbTeams, 0);
      const minutesPerKm =
        nbTeams === 0
          ? null
          : measured.reduce((sum, d) => sum + d.minutesPerKm! * d.nbTeams, 0) / nbTeams;

      return [{ from, to, km, directions, minutesPerKm }];
    });

    return result.sort((a, b) => (b.minutesPerKm ?? -1) - (a.minutesPerKm ?? -1));
  }, [fiches, tochten, stats]);

  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell rowSpan={2}>Etappe</TableCell>
            <TableCell rowSpan={2}>Lengte</TableCell>
            <TableCell colSpan={4} sx={{ color: 'red' }}>
              Rood
            </TableCell>
            <TableCell colSpan={4} sx={{ color: 'blue' }}>
              Blauw
            </TableCell>
            <TableCell rowSpan={2}>Min/km</TableCell>
          </TableRow>
          <TableRow>
            {[Direction.RED, Direction.BLUE].flatMap((direction) => [
              <TableCell key={`${direction}-median`}>Mediaan</TableCell>,
              <TableCell key={`${direction}-average`}>Gemiddelde</TableCell>,
              <TableCell key={`${direction}-teams`}>Groepen</TableCell>,
              <TableCell key={`${direction}-pace`}>Min/km</TableCell>,
            ])}
          </TableRow>
        </TableHead>
        <TableBody>
          {legs.map(({ from, to, km, directions, minutesPerKm }) => (
            <TableRow key={from.id}>
              <TableCell>
                {from.display_name} &ndash; {to.display_name}
              </TableCell>
              <TableCell>{km.toFixed(2)} km</TableCell>
              {[Direction.RED, Direction.BLUE].flatMap((direction) => {
                const stat = directions[direction];
                return [
                  <TableCell key={`${direction}-median`}>{formatMinutes(stat.median)}</TableCell>,
                  <TableCell key={`${direction}-average`}>{formatMinutes(stat.average)}</TableCell>,
                  <TableCell key={`${direction}-teams`}>{stat.nbTeams}</TableCell>,
                  <TableCell key={`${direction}-pace`}>
                    {formatMinutesPerKm(stat.minutesPerKm)}
                  </TableCell>,
                ];
              })}
              <TableCell>
                <strong>{formatMinutesPerKm(minutesPerKm)}</strong>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
