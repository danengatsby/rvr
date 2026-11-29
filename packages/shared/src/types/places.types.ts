/** One row of the address autocomplete list. */
export type PlaceSuggestion = {
  placeId: string;
  /** Street and number, or the name of the place (e.g. "Aeroportul Internațional Iași"). */
  mainText: string;
  /** Locality and county, shown under the main text. */
  secondaryText?: string;
};

/** A chosen address with coordinates, ready to be used for a ride. */
export type ResolvedPlace = {
  placeId?: string;
  address: string;
  lat: number;
  lng: number;
};
