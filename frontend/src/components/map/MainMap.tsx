import { useCallback, useEffect, useRef, useState } from 'react';
import type { LngLat, MapLayerMouseEvent, MapRef } from 'react-map-gl/maplibre';
import Map, { GeolocateControl, NavigationControl, ScaleControl } from 'react-map-gl/maplibre';

import CallSplitIcon from '@mui/icons-material/CallSplit';
import DirectionsCarIcon from '@mui/icons-material/DirectionsCar';
import FlagIcon from '@mui/icons-material/Flag';
import SatelliteIcon from '@mui/icons-material/Satellite';
import StraightenIcon from '@mui/icons-material/Straighten';
import WhatshotIcon from '@mui/icons-material/Whatshot';
import ZoomOutMapIcon from '@mui/icons-material/ZoomOutMap';
import { IconButton, useMediaQuery, useTheme } from '@mui/material';

import bbox from '@turf/bbox';
import { feature, featureCollection } from '@turf/helpers';
import type { Position } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';

import {
  useGetOrganizationMembersQuery,
  useGetTeamsQuery,
  useGetTochtenQuery,
  useGetUserQuery,
} from '../../services/linker.ts';
import type { OrganizationMember, Team } from '../../services/types.ts';
import { trackersActions, useAppDispatch } from '../../store';
import { itemColor } from '../../theme/colors.ts';
import { generateAllIcons } from '../../utils/icons.ts';
import BackgroundLayers from './BackgroundLayers.tsx';
import CustomOverlay from './CustomOverlay.tsx';
import DestinationLayer from './DestinationLayer.tsx';
import MapNoteLayer from './MapNoteLayer.tsx';
import MapPadding from './MapPadding.tsx';
import MeasureLayer from './MeasureLayer.tsx';
import TrackerHistoryLayer from './TrackerHistoryLayer.tsx';
import TrackerLayer from './TrackerLayer.tsx';

const BOUNDS_OPTIONS = { padding: { top: 30, left: 30, right: 30, bottom: 30 } };
const DEFAULT_INITIAL_BOUNDS = {
  bounds: [5.549738, 50.269447, 5.666711, 50.35087] as [number, number, number, number],
  fitBoundsOptions: BOUNDS_OPTIONS,
};

interface MainMapProps {
  filteredTeams: Team[];
  filteredMembers: OrganizationMember[];
  creatingMarker: boolean;
  creatingMapNote: boolean;
  onCreateMarker: (position: LngLat) => void;
  onToggleMapNoteCreation: () => void;
}

export default function MainMap({
  filteredTeams,
  filteredMembers,
  creatingMarker,
  creatingMapNote,
  onCreateMarker,
  onToggleMapNoteCreation,
}: MainMapProps) {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const dispatch = useAppDispatch();

  const [cursor, setCursor] = useState('inherit');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showSatellite, setShowSatellite] = useState(false);
  const [showZijwegen, setShowZijwegen] = useState(false);
  const [showAutowegen, setShowAutowegen] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<Position[] | null>(null);
  const measuring = measurePoints !== null;

  const mapRef = useRef<MapRef>(null);
  const mapLoadedRef = useRef(false);
  const iconsSignatureRef = useRef<string | null>(null);
  const { data: tochten } = useGetTochtenQuery();
  const { data: teams } = useGetTeamsQuery();
  const { data: members } = useGetOrganizationMembersQuery();
  const { data: user } = useGetUserQuery();

  const canAddMapNote = user ? user.permissions.includes('add_mapnote') : false;
  const canViewHeatmap = user ? user.permissions.includes('view_heatmap') : false;

  const mapStyle = showHeatmap
    ? '/tiles/style/dark-v8'
    : showSatellite
      ? '/tiles/style/satellite-v8'
      : '/tiles/style/outdoor-v8';

  const addIcons = useCallback(() => {
    if (!teams || !members || !mapLoadedRef.current) return;
    const allItems = [...Object.values(teams.entities), ...Object.values(members.entities)];
    // Only regenerate when the set of code/color combos actually changed, so newly
    // added or updated teams/members get their icons instead of an invisible marker.
    const signature = allItems
      .map((item) => `${itemColor(item)}-${item.code}`)
      .sort()
      .join('|');
    if (signature === iconsSignatureRef.current) return;
    iconsSignatureRef.current = signature;
    generateAllIcons(allItems, (name, image) => {
      if (mapRef.current && !mapRef.current.hasImage(name)) {
        mapRef.current.addImage(name, image);
      }
    });
  }, [teams, members]);

  const onMapLoad = useCallback(() => {
    mapLoadedRef.current = true;
    iconsSignatureRef.current = null;
    addIcons();
  }, [addIcons]);

  useEffect(() => {
    addIcons();
  }, [addIcons]);

  const onMouseEnter = useCallback(() => {
    if (!creatingMarker && !measuring) {
      setCursor('pointer');
    }
  }, [creatingMarker, measuring]);
  const onMouseLeave = useCallback(() => {
    if (!creatingMarker && !measuring) {
      setCursor('inherit');
    }
  }, [creatingMarker, measuring]);

  const onToggleHeatmap = useCallback(() => {
    if (showHeatmap) {
      setShowHeatmap(false);
    } else {
      setShowHeatmap(true);
      setShowSatellite(false);
    }
  }, [showHeatmap]);

  const onToggleSatellite = useCallback(() => {
    if (showSatellite) {
      setShowSatellite(false);
    } else {
      setShowSatellite(true);
      setShowHeatmap(false);
    }
  }, [showSatellite]);

  const onResetBounds = useCallback(() => {
    if (mapRef.current && tochten) {
      const features = Object.values(tochten.entities).map((tocht) => feature(tocht.route));
      if (features.length === 0) {
        return;
      }
      const bounds = bbox(featureCollection(features)) as [number, number, number, number];
      mapRef.current.fitBounds(bounds, BOUNDS_OPTIONS);
    }
  }, [mapRef, tochten]);

  const onMapClick = useCallback(
    (event: MapLayerMouseEvent) => {
      if (creatingMarker) {
        onCreateMarker(event.lngLat);
      } else if (measuring) {
        setMeasurePoints((points) => points && [...points, event.lngLat.toArray()]);
      } else {
        dispatch(trackersActions.setShowHistory(false));
        dispatch(trackersActions.deselect());
      }
    },
    [creatingMarker, measuring, dispatch, onCreateMarker],
  );

  const onToggleMeasure = useCallback(
    () => setMeasurePoints((points) => (points === null ? [] : null)),
    [],
  );
  const onStopMeasure = useCallback(() => setMeasurePoints(null), []);
  const onToggleZijwegen = useCallback(() => setShowZijwegen((s) => !s), []);
  const onToggleAutowegen = useCallback(() => setShowAutowegen((s) => !s), []);

  return (
    <>
      <Map
        id="mainMap"
        initialViewState={DEFAULT_INITIAL_BOUNDS}
        style={{ width: '100%', height: '100%' }}
        mapStyle={mapStyle}
        onClick={onMapClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        cursor={creatingMarker || measuring ? 'crosshair' : cursor}
        ref={mapRef}
        interactiveLayerIds={['trackers', 'map-notes']}
        styleDiffing={false}
        // maxPitch={85}
        // terrain={{source: 'relief', exaggeration: 2}}
        // fog={{range: [2,12], color: 'white', 'horizon-blend': 0.1}}
        onLoad={onMapLoad}
        attributionControl={false}
        reuseMaps
      >
        <BackgroundLayers
          showHeatmap={showHeatmap}
          showZijwegen={showZijwegen}
          showAutowegen={showAutowegen}
          showSatellite={showSatellite}
        />

        <MapNoteLayer visible={!showHeatmap} />
        <TrackerLayer
          visible={!showHeatmap}
          filteredTeams={filteredTeams}
          filteredMembers={filteredMembers}
          trackersClickable={!creatingMarker && !measuring}
        />
        <TrackerHistoryLayer visible={!showHeatmap} />
        <DestinationLayer visible={!showHeatmap} />
        {measurePoints && <MeasureLayer points={measurePoints} onStop={onStopMeasure} />}

        <NavigationControl />
        <GeolocateControl trackUserLocation positionOptions={{ enableHighAccuracy: true }} />
        <ScaleControl position="bottom-right" />

        {canViewHeatmap && (
          <CustomOverlay>
            <IconButton onClick={onToggleHeatmap}>
              <WhatshotIcon
                color="primary"
                sx={{ color: showHeatmap ? undefined : '#000', marginTop: '2px' }}
              />
            </IconButton>
          </CustomOverlay>
        )}

        <CustomOverlay>
          <IconButton onClick={onToggleSatellite}>
            <SatelliteIcon
              color="primary"
              sx={{ color: showSatellite ? undefined : '#000', marginTop: '2px' }}
            />
          </IconButton>
        </CustomOverlay>

        <CustomOverlay>
          <IconButton onClick={onResetBounds}>
            <ZoomOutMapIcon sx={{ color: '#000', marginTop: '2px' }} />
          </IconButton>
        </CustomOverlay>

        {canAddMapNote && (
          <CustomOverlay>
            <IconButton onClick={onToggleMapNoteCreation}>
              <FlagIcon
                color={'primary'}
                sx={{ color: creatingMapNote ? undefined : '#000', marginTop: '2px' }}
              />
            </IconButton>
          </CustomOverlay>
        )}

        <CustomOverlay>
          <IconButton onClick={onToggleMeasure}>
            <StraightenIcon
              color="primary"
              sx={{ color: measuring ? undefined : '#000', marginTop: '2px' }}
            />
          </IconButton>
        </CustomOverlay>

        <CustomOverlay>
          <IconButton onClick={onToggleZijwegen}>
            <CallSplitIcon
              color={'primary'}
              sx={{ color: showZijwegen ? undefined : '#000', marginTop: '2px' }}
            />
          </IconButton>
        </CustomOverlay>

        <CustomOverlay>
          <IconButton onClick={onToggleAutowegen}>
            <DirectionsCarIcon
              color={'primary'}
              sx={{ color: showAutowegen ? undefined : '#000', marginTop: '2px' }}
            />
          </IconButton>
        </CustomOverlay>

        {desktop && user && user.permissions.includes('view_team_details') && (
          <MapPadding left={parseInt(theme.dimensions.drawerWidthDesktop, 10)} />
        )}
      </Map>
    </>
  );
}
