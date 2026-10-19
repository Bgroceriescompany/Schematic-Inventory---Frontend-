// Default configuration for Invoice Format & Document Sequence Builder
export const INITIAL_INVOICE_FORMAT = {
  id: 1,
  separatorChar: '-',
  prefix: '[Prefix]',
  includeYear: false,
  yearFormat: 'YY',
  includeMonth: false,
  monthFormat: 'MM',
  includeDay: false,
  dayFormat: 'DD',
  includeOutlet: false,
  outletCode: 'OUTLET',
  digitCount: 6,
  samplePreview: '[Prefix]-000001',
}
