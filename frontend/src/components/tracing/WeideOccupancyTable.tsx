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

import { type TeamEta, WEIDE_DEADLINE_HOUR } from '../../utils/eta.ts';
import type { WeideOccupancy } from '../../utils/weides.ts';

interface WeideOccupancyTableProps {
  occupancy: WeideOccupancy[];
  etas: Record<number, TeamEta> | undefined;
}

export default function WeideOccupancyTable({ occupancy, etas }: WeideOccupancyTableProps) {
  const incoming = useMemo(() => {
    const result = new Map<number, { total: number; late: number }>();
    for (const { weide, late } of Object.values(etas ?? {})) {
      const entry = result.get(weide.id) ?? { total: 0, late: 0 };
      entry.total += 1;
      entry.late += late ? 1 : 0;
      result.set(weide.id, entry);
    }
    return result;
  }, [etas]);

  return (
    <TableContainer component={Paper} sx={{ mb: 2 }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Weide</TableCell>
            <TableCell align="right">Teams</TableCell>
            <TableCell align="right">Personen</TableCell>
            {etas && <TableCell align="right">Onderweg</TableCell>}
            {etas && <TableCell align="right">Na {WEIDE_DEADLINE_HOUR}:00</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {occupancy.map(({ weide, teams, people }) => (
            <TableRow key={weide.id}>
              <TableCell>{weide.name}</TableCell>
              <TableCell align="right">{teams}</TableCell>
              <TableCell align="right">{people}</TableCell>
              {etas && <TableCell align="right">{incoming.get(weide.id)?.total ?? 0}</TableCell>}
              {etas && <TableCell align="right">{incoming.get(weide.id)?.late ?? 0}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
