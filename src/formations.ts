export interface SlotCoord {
  position: string
  x: number
  y: number
}

// x/y are percentages on the pitch (0,0 = top-left, y=0 is the attacking end)
export const FORMATION_COORDS: Record<string, SlotCoord[]> = {
  '4-3-3': [
    { position: 'GK', x: 50, y: 92 },
    { position: 'LB', x: 15, y: 75 },
    { position: 'CB', x: 35, y: 80 },
    { position: 'CB', x: 65, y: 80 },
    { position: 'RB', x: 85, y: 75 },
    { position: 'CDM', x: 50, y: 58 },
    { position: 'CM', x: 30, y: 45 },
    { position: 'CM', x: 70, y: 45 },
    { position: 'LW', x: 15, y: 18 },
    { position: 'ST', x: 50, y: 10 },
    { position: 'RW', x: 85, y: 18 },
  ],
  '4-2-3-1': [
    { position: 'GK', x: 50, y: 92 },
    { position: 'LB', x: 15, y: 75 },
    { position: 'CB', x: 35, y: 80 },
    { position: 'CB', x: 65, y: 80 },
    { position: 'RB', x: 85, y: 75 },
    { position: 'CDM', x: 35, y: 55 },
    { position: 'CDM', x: 65, y: 55 },
    { position: 'CAM', x: 50, y: 35 },
    { position: 'LW', x: 15, y: 18 },
    { position: 'RW', x: 85, y: 18 },
    { position: 'ST', x: 50, y: 8 },
  ],
  '4-4-2': [
    { position: 'GK', x: 50, y: 92 },
    { position: 'LB', x: 15, y: 75 },
    { position: 'CB', x: 35, y: 80 },
    { position: 'CB', x: 65, y: 80 },
    { position: 'RB', x: 85, y: 75 },
    { position: 'LM', x: 12, y: 45 },
    { position: 'CM', x: 38, y: 48 },
    { position: 'CM', x: 62, y: 48 },
    { position: 'RM', x: 88, y: 45 },
    { position: 'ST', x: 38, y: 12 },
    { position: 'ST', x: 62, y: 12 },
  ],
  '3-5-2': [
    { position: 'GK', x: 50, y: 92 },
    { position: 'CB', x: 30, y: 80 },
    { position: 'CB', x: 50, y: 84 },
    { position: 'CB', x: 70, y: 80 },
    { position: 'LWB', x: 10, y: 55 },
    { position: 'CDM', x: 50, y: 58 },
    { position: 'CM', x: 35, y: 42 },
    { position: 'CM', x: 65, y: 42 },
    { position: 'RWB', x: 90, y: 55 },
    { position: 'ST', x: 38, y: 12 },
    { position: 'ST', x: 62, y: 12 },
  ],
  '3-4-3': [
    { position: 'GK', x: 50, y: 92 },
    { position: 'CB', x: 30, y: 80 },
    { position: 'CB', x: 50, y: 84 },
    { position: 'CB', x: 70, y: 80 },
    { position: 'LM', x: 12, y: 50 },
    { position: 'CM', x: 38, y: 45 },
    { position: 'CM', x: 62, y: 45 },
    { position: 'RM', x: 88, y: 50 },
    { position: 'LW', x: 15, y: 15 },
    { position: 'ST', x: 50, y: 8 },
    { position: 'RW', x: 85, y: 15 },
  ],
}

export const AVAILABLE_FORMATIONS = Object.keys(FORMATION_COORDS)
