Run the following commands to generate the needed tiles:

```bash
wget https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar
java -Xmx1g -jar planetiler.jar --only-download --area=belgium
java -Xmx1g -jar planetiler.jar --area=belgium --output=openmaptiles.mbtiles --transportation-z13-paths --tile-format=mlt
java -Xmx1g -jar planetiler.jar generate-custom --schema=outdoor.yml --area=belgium --output=outdoor.mbtiles --tile-format=mlt
```

The walking routes on the tracker page need routing tiles for the area around the event.
Install [osmium](https://osmcode.org/osmium-tool/) (`brew install osmium-tool`), then run the script with the area as `min_lon,min_lat,max_lon,max_lat`.
Routes stop at the edge of the area, so keep a margin of some kilometres around the event.

```bash
./map_data/build-routing.sh 5.55,50.2,6.0,50.45
```

The script cuts the area out of the Belgium download in `data/sources` and builds the tiles in `valhalla`.
Copy the `valhalla` folder to the server, next to the other map files.
To use newer map data, delete `data/sources/belgium.osm.pbf` before you run the script.
