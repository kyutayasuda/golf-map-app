/** [latitude, longitude] */
export type LatLon = [number, number];
export type Ring = LatLon[];

export interface Hole {
  number: number;
  par: number | null;
  handicap: number | null;
  tee: LatLon;
  greenCentre: LatLon;
  green: Ring | null;
  centreline: LatLon[];
  lengthM: number;
}

export interface Course {
  slug: string;
  name: string;
  suburb: string;
  source: string;
  boundary: Ring[];
  holes: Hole[];
  features: {
    fairway: Ring[];
    green: Ring[];
    tee: Ring[];
    bunker: Ring[];
    water: Ring[];
  };
}
