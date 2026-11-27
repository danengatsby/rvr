const invalidVinCharacters = /[IOQ]/;

export const isValidVin = (value: string) => /^[A-HJ-NPR-Z0-9]{17}$/i.test(value) && !invalidVinCharacters.test(value);
