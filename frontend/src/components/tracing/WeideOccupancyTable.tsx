import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';

import type { WeideOccupancy } from '../../utils/weides.ts';

interface WeideOccupancyTableProps {
  occupancy: WeideOccupancy[];
}

export default function WeideOccupancyTable({ occupancy }: WeideOccupancyTableProps) {
  return (
    <TableContainer component={Paper} sx={{ mb: 2 }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Weide</TableCell>
            <TableCell align="right">Teams</TableCell>
            <TableCell align="right">Personen</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {occupancy.map(({ weide, teams, people }) => (
            <TableRow key={weide.id}>
              <TableCell>{weide.name}</TableCell>
              <TableCell align="right">{teams}</TableCell>
              <TableCell align="right">{people}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
