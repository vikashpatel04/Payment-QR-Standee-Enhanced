/** Waveshare panels the Raspberry Pi display knows: their driver's name and Counter Pay's panel profile. */
export const PI_PANELS = {
  epd2in13_V4: 'waveshare-2in13-v4',
  epd2in13b_V4: 'waveshare-2in13b-v4',
  epd4in2_V2: 'waveshare-4in2',
  epd7in5_V2: 'waveshare-7in5',
} as const;

export type PiPanel = keyof typeof PI_PANELS;

export const isPiPanel = (value: unknown): value is PiPanel => typeof value === 'string' && value in PI_PANELS;
