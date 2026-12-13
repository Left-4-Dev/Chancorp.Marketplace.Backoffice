/** Items of the anonymous `/api/reference/*` lookups of the Users API. */

export interface CountryDto {
  id: number;
  iso2: string;
  iso3: string;
  name: string;
  currencyCode: string;
  /** Fraction (`0.1800` = 18%). */
  defaultTaxRate: number;
  phonePrefix: string | null;
  isOperating: boolean;
}

export interface DocumentTypeDto {
  id: number;
  countryId: number;
  code: string;
  name: string;
  /** `person`, `company` or `any`. */
  appliesTo: string;
  /** Regular expression the document number must match, when the type has one. */
  pattern: string | null;
}
