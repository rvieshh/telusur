const EARTH_RADIUS_METERS = 6_371_008.8;
const DEGREES_TO_RADIANS = Math.PI / 180;
const METERS_PER_DEGREE_LATITUDE = 111_320;

export type Coordinates = {
  latitude: number;
  longitude: number;
};

/** A point a given number of meters north and east of an origin. */
export function offsetCoordinates(
  origin: Coordinates,
  northMeters: number,
  eastMeters: number,
): Coordinates {
  const metersPerDegreeLongitude =
    METERS_PER_DEGREE_LATITUDE * Math.cos(origin.latitude * DEGREES_TO_RADIANS);
  return {
    latitude: origin.latitude + northMeters / METERS_PER_DEGREE_LATITUDE,
    longitude: origin.longitude + eastMeters / metersPerDegreeLongitude,
  };
}

export function distanceMeters(from: Coordinates, to: Coordinates): number {
  const latitudeDelta = (to.latitude - from.latitude) * DEGREES_TO_RADIANS;
  const longitudeDelta = (to.longitude - from.longitude) * DEGREES_TO_RADIANS;
  const fromLatitudeRadians = from.latitude * DEGREES_TO_RADIANS;
  const toLatitudeRadians = to.latitude * DEGREES_TO_RADIANS;

  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitudeRadians) *
      Math.cos(toLatitudeRadians) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}
